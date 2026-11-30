
import bcrypt from "bcryptjs";
import { randomBytes, timingSafeEqual } from "crypto";
import { Router, type RequestHandler, type Response } from "express";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { asyncH, HttpError, limiter, ok, parse } from "./http";
import { env } from "./env";
import { audit, User } from "./models";
import { passwordPolicy } from "./schemas";

const COOKIE = {
  secure: env.NODE_ENV === "production",
  sameSite: "lax" as const,
  domain: env.COOKIE_DOMAIN,
  path: "/",
  maxAge: 8 * 3600 * 1000,
};

const DUMMY_HASH = bcrypt.hashSync("not-a-real-password", 12);

// FIX: Use MongoDB _id instead of Mongoose's optional id property.
type U = {
  _id: unknown;
  name: string;
  email: string;
  role: string;
  permissions: string[];
  passwordChangedAt?: Date | null;
};

function startSession(
  res: Response,
  u: Pick<U, "_id" | "passwordChangedAt">
) {
  const token = jwt.sign(
    {
      sub: String(u._id),
      pv: u.passwordChangedAt?.getTime() ?? 0,
    },
    env.JWT_SECRET,
    { expiresIn: "8h" }
  );

  const csrf = randomBytes(24).toString("hex");

  res.cookie("session", token, {
    ...COOKIE,
    httpOnly: true,
  });

  res.cookie("csrf", csrf, {
    ...COOKIE,
    httpOnly: false,
  });

  return csrf;
}

const publicUser = (
  u: Pick<U, "_id" | "name" | "email" | "role" | "permissions">
) => ({
  id: String(u._id),
  name: u.name,
  email: u.email,
  role: u.role,
  permissions: u.permissions,
});

export const authenticate: RequestHandler = asyncH(
  async (req, _res, next) => {
    const token = req.cookies?.session;

    if (typeof token !== "string") {
      throw new HttpError(401, "UNAUTHENTICATED", "Please sign in.");
    }

    let payload: jwt.JwtPayload;

    try {
      payload = jwt.verify(token, env.JWT_SECRET) as jwt.JwtPayload;
    } catch {
      throw new HttpError(
        401,
        "SESSION_EXPIRED",
        "Your session expired. Sign in again."
      );
    }

    const u = await User.findById(payload.sub);

    if (
      !u ||
      u.status !== "active" ||
      (u.passwordChangedAt?.getTime() ?? 0) !== payload.pv
    ) {
      throw new HttpError(
        401,
        "SESSION_EXPIRED",
        "Your session expired. Sign in again."
      );
    }

    req.user = {
      id: String(u._id),
      name: u.name,
      email: u.email,
      role: u.role as never,
      permissions: u.permissions,
    };

    next();
  }
);

// Double-submit CSRF protection.
export const csrf: RequestHandler = (req, _res, next) => {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) {
    return next();
  }

  const cookie = String(req.cookies?.csrf ?? "");
  const header = String(req.headers["x-csrf-token"] ?? "");

  const a = Buffer.from(cookie);
  const b = Buffer.from(header);

  if (
    !cookie ||
    a.length !== b.length ||
    !timingSafeEqual(a, b)
  ) {
    return next(
      new HttpError(
        403,
        "CSRF_INVALID",
        "Security token missing or invalid. Refresh and try again."
      )
    );
  }

  next();
};

export const authRouter = Router();

authRouter.post(
  "/login",
  limiter(15 * 60 * 1000, 10),
  asyncH(async (req, res) => {
    const { email, password } = parse(
      z.object({
        email: z.string().email().max(200),
        password: z.string().min(1).max(128),
      }).strict(),
      req.body
    );

    const u = await User.findOne({
      email: email.toLowerCase(),
    }).select("+passwordHash");

    const good = await bcrypt.compare(
      password,
      u?.passwordHash ?? DUMMY_HASH
    );

    if (!u || !good || u.status !== "active") {
      throw new HttpError(
        401,
        "INVALID_CREDENTIALS",
        "Email or password is incorrect."
      );
    }

    u.lastLoginAt = new Date();
    await u.save();

    const csrfToken = startSession(res, u);

    audit(
      { user: { id: String(u._id) }, ip: req.ip },
      "auth.login",
      "user",
      String(u._id)
    );

    ok(res, {
      user: publicUser(u),
      csrfToken,
    });
  })
);

authRouter.post(
  "/logout",
  csrf,
  (_req, res) => {
    res.clearCookie("session", {
      path: "/",
      domain: env.COOKIE_DOMAIN,
    });

    res.clearCookie("csrf", {
      path: "/",
      domain: env.COOKIE_DOMAIN,
    });

    ok(res, { loggedOut: true });
  }
);

authRouter.get(
  "/me",
  authenticate,
  (req, res) => ok(res, { user: req.user })
);

authRouter.get(
  "/csrf",
  authenticate,
  (req, res) =>
    ok(res, {
      csrfToken: String(req.cookies?.csrf ?? ""),
    })
);

authRouter.post(
  "/change-password",
  authenticate,
  csrf,
  limiter(15 * 60 * 1000, 10),
  asyncH(async (req, res) => {
    const { currentPassword, newPassword } = parse(
      z.object({
        currentPassword: z.string().max(128),
        newPassword: passwordPolicy,
      }).strict(),
      req.body
    );

    const u = await User.findById(req.user!.id)
      .select("+passwordHash");

    if (
      !u ||
      !(await bcrypt.compare(currentPassword, u.passwordHash))
    ) {
      throw new HttpError(
        400,
        "VALIDATION_ERROR",
        "Please correct the highlighted fields.",
        [
          {
            field: "currentPassword",
            message: "Current password is incorrect.",
          },
        ]
      );
    }

    u.passwordHash = await bcrypt.hash(newPassword, 12);
    u.passwordChangedAt = new Date();

    await u.save();

    const csrfToken = startSession(res, u);

    audit(
      req,
      "auth.password_changed",
      "user",
      String(u._id)
    );

    ok(res, { csrfToken });
  })
);
