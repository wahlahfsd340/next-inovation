import compression from "compression";
import cookieParser from "cookie-parser";
import cors from "cors";
import express, { type RequestHandler } from "express";
import helmet from "helmet";
import { adminRouter } from "./admin";
import { authenticate, authRouter, csrf } from "./auth";
import { dbProblem, ensureDb } from "./db";
import { env } from "./env";
import { errorHandler, notFound, requestId } from "./http";
import { publicRouter } from "./public";
import { uploadRoot } from "./storage";

const requireDb: RequestHandler = (req, res, next) => {
  ensureDb().then(() => next(), next);
};

export const app = express();
app.set("trust proxy", 1); // one reverse proxy in front (set to match your deployment)
app.disable("x-powered-by");
app.use(requestId);
app.use((req, res, next) => { const t = Date.now(); res.on("finish", () => console.log(JSON.stringify({ requestId: res.locals.requestId, method: req.method, path: req.path, status: res.statusCode, ms: Date.now() - t }))); next(); });
app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } })); // images are loaded by the frontend origin
app.use(cors({ origin: env.FRONTEND_ORIGIN, credentials: true }));
app.use(compression());
app.use(express.json({ limit: "200kb" }));
app.use(cookieParser());
app.use("/uploads", express.static(uploadRoot, { index: false, dotfiles: "deny", maxAge: "7d", immutable: true }));

// The API host is not the website. Send visitors to the frontend instead of hanging on an unmatched route.
app.get("/", (_req, res) => { res.redirect(302, env.FRONTEND_ORIGIN); });
app.get("/api/v1/health", (_req, res) => { res.json({ success: true, data: { status: "ok" } }); });
app.get("/api/v1/ready", (_req, res, next) => {
  ensureDb().then(
    () => res.json({ success: true, data: { status: "ready" } }),
    (error: unknown) => res.status(503).json({ success: false, data: { status: "unavailable", problem: dbProblem(error) } }),
  ).catch(next);
});
app.use("/api/v1/public", requireDb, publicRouter);
app.use("/api/v1/auth", requireDb, authRouter);
app.use("/api/v1/admin", requireDb, authenticate, csrf, adminRouter);
app.use(notFound);
app.use(errorHandler);

export default app;
