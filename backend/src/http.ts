import { randomUUID } from "crypto";
import type { NextFunction, Request, RequestHandler, Response } from "express";
import rateLimit from "express-rate-limit";
import { z, type ZodTypeAny } from "zod";
import { dbProblem } from "./db";
import { env } from "./env";
import { can, type Role } from "./rbac";

export type AuthUser = { id: string; name: string; email: string; role: Role; permissions: string[] };
declare global { namespace Express { interface Request { user?: AuthUser } } }

export class HttpError extends Error {
  constructor(public status: number, public code: string, message: string, public details?: { field: string; message: string }[]) { super(message); }
}
export const asyncH = (fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>): RequestHandler => (req, res, next) => { fn(req, res, next).catch(next); };
export const requestId: RequestHandler = (_req, res, next) => { const id = `req_${randomUUID()}`; res.locals.requestId = id; res.setHeader("x-request-id", id); next(); };
const meta = (res: Response) => ({ requestId: res.locals.requestId, version: 1 });
export const ok = (res: Response, data: unknown, status = 200) => res.status(status).json({ success: true, data, meta: meta(res) });
export const list = (res: Response, data: unknown[], p: { page: number; limit: number; total: number }) => {
  const totalPages = Math.ceil(p.total / p.limit);
  res.json({ success: true, data, pagination: { ...p, totalPages, hasNextPage: p.page < totalPages, hasPreviousPage: p.page > 1 }, meta: meta(res) });
};
export function parse<S extends ZodTypeAny>(schema: S, input: unknown): z.infer<S> {
  const r = schema.safeParse(input);
  if (!r.success) throw new HttpError(400, "VALIDATION_ERROR", "Please correct the highlighted fields.", r.error.issues.map((i) => ({ field: i.path.join("."), message: i.message })));
  return r.data;
}
export const need = (perm: string): RequestHandler => (req, _res, next) => {
  if (!req.user) return next(new HttpError(401, "UNAUTHENTICATED", "Please sign in."));
  if (!can(req.user.role, req.user.permissions, perm)) return next(new HttpError(403, "FORBIDDEN", "You do not have permission to do this."));
  next();
};
export const limiter = (windowMs: number, limit: number) => rateLimit({ windowMs, limit, standardHeaders: true, legacyHeaders: false, handler: (_q, _s, next) => next(new HttpError(429, "RATE_LIMITED", "Too many requests. Try again later.")) });
export const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
export const listQuery = z.object({
  page: z.coerce.number().int().min(1).default(1), limit: z.coerce.number().int().min(1).max(100).default(20),
  q: z.string().max(100).optional(), sort: z.enum(["createdAt", "updatedAt", "publishedAt", "order"]).default("order"), order: z.enum(["asc", "desc"]).default("asc"),
  status: z.enum(["draft", "published", "archived"]).optional(), category: z.string().max(80).optional(), featured: z.enum(["true", "false"]).optional(),
});
export const notFound: RequestHandler = (_q, _s, next) => next(new HttpError(404, "NOT_FOUND", "Resource not found."));
export const errorHandler = (err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  let status = 500, code = "INTERNAL_ERROR", message = "Something went wrong.";
  let details: { field: string; message: string }[] | undefined;
  const e = err as { name?: string; code?: unknown; type?: string; message?: string; stack?: string };
  if (err instanceof HttpError) { status = err.status; code = err.code; message = err.message; details = err.details; }
  else if (e.name === "MulterError") { status = e.code === "LIMIT_FILE_SIZE" ? 413 : 400; code = status === 413 ? "FILE_TOO_LARGE" : "UPLOAD_ERROR"; message = status === 413 ? "File is too large (max 5 MB)." : "Upload failed."; }
  else if (e.type === "entity.parse.failed") { status = 400; code = "INVALID_JSON"; message = "Request body is not valid JSON."; }
  else if (e.type === "entity.too.large") { status = 413; code = "PAYLOAD_TOO_LARGE"; message = "Request body is too large."; }
  else if (e.name === "CastError") { status = 404; code = "NOT_FOUND"; message = "Resource not found."; }
  else if (typeof e.name === "string" && (e.name.startsWith("Mongo") || e.name.startsWith("Mongoose"))) { status = 503; code = "DATABASE_UNAVAILABLE"; message = "The database is unavailable."; details = [{ field: "database", message: dbProblem(err) }]; }
  else if (e.code === 11000) { status = 409; code = "CONFLICT"; message = "That value is already in use."; }
  // Log only the request id and error text: never bodies, cookies, headers or connection strings.
  if (status >= 500) console.error(JSON.stringify({ requestId: res.locals.requestId, error: String(e.message ?? "").replace(/mongodb(?:\+srv)?:\/\/\S+/gi, "[redacted]"), stack: env.NODE_ENV === "production" ? undefined : e.stack }));
  res.status(status).json({ success: false, error: { code, message, ...(details ? { details } : {}) }, meta: { requestId: res.locals.requestId } });
};
