import compression from "compression";
import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import mongoose from "mongoose";
import { adminRouter } from "./admin";
import { authenticate, authRouter, csrf } from "./auth";
import { env } from "./env";
import { errorHandler, notFound, requestId } from "./http";
import { publicRouter } from "./public";
import { uploadRoot } from "./storage";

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

let mongoConnection: Promise<typeof mongoose> | undefined;
function ensureMongoConnection(): Promise<typeof mongoose> {
  if (mongoose.connection.readyState === 1) return Promise.resolve(mongoose);
  if (!mongoConnection) {
    mongoConnection = mongoose.connect(env.MONGODB_URI).catch((error) => {
      mongoConnection = undefined;
      const message = error instanceof Error ? error.message : "Unknown database error";
      console.error("[api] MongoDB connection failed", {
        name: error instanceof Error ? error.name : "UnknownError",
        message: message.replace(/mongodb(?:\+srv)?:\/\/\S+/gi, "[redacted]").slice(0, 300),
      });
      throw error;
    });
  }
  return mongoConnection;
}

app.get("/api/v1/health", (_req, res) => { res.json({ success: true, data: { status: "ok" } }); });
app.get("/api/v1/ready", async (_req, res) => {
  try {
    await ensureMongoConnection();
    res.json({ success: true, data: { status: "ready" } });
  } catch {
    res.status(503).json({ success: false, data: { status: "unavailable" } });
  }
});
app.use(async (_req, _res, next) => {
  try {
    await ensureMongoConnection();
    next();
  } catch (error) {
    next(error);
  }
});
app.use("/api/v1/public", publicRouter);
app.use("/api/v1/auth", authRouter);
app.use("/api/v1/admin", authenticate, csrf, adminRouter);
app.use(notFound);
app.use(errorHandler);

export default app;
