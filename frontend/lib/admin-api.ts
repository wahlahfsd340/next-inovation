// Browser-side admin API client: cookies + CSRF header, typed errors, upload progress.
import { apiBase } from "./api-base";
const BASE = apiBase;

export type Pagination = { page: number; limit: number; total: number; totalPages: number; hasNextPage: boolean; hasPreviousPage: boolean };
export type AdminMedia = { id: string; url: string; alt: string; title?: string; caption?: string; folder?: string; mimeType: string; size: number; width?: number; height?: number };
export type SessionUser = { id: string; name: string; email: string; role: "super_admin" | "admin" | "editor" | "viewer"; permissions: string[] };
export class AdminApiError extends Error {
  constructor(public status: number, public code: string, message: string, public details: { field: string; message: string }[] = [], public requestId?: string) { super(message); }
}
type Env<T> = { data: T; pagination?: Pagination };

let csrf: string | null = null;
export const setCsrf = (t: string | null) => { csrf = t; };
async function csrfToken(): Promise<string> {
  if (!csrf) csrf = (await send<{ csrfToken: string }>("GET", "/auth/csrf")).data.csrfToken;
  return csrf;
}
async function send<T>(method: string, path: string, body?: unknown, token?: string): Promise<Env<T>> {
  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, {
      method, credentials: "include", signal: AbortSignal.timeout(15000),
      headers: { ...(body !== undefined ? { "content-type": "application/json" } : {}), ...(token ? { "x-csrf-token": token } : {}) },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch { throw new AdminApiError(0, "NETWORK", "Cannot reach the server. Check your connection and try again."); }
  if (res.status === 204) return { data: null as T };
  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.success) throw new AdminApiError(res.status, json?.error?.code ?? "UNKNOWN", json?.error?.message ?? "Request failed.", json?.error?.details, json?.meta?.requestId);
  return { data: json.data as T, pagination: json.pagination };
}
async function request<T>(method: string, path: string, body?: unknown): Promise<Env<T>> {
  if (method === "GET") return send<T>(method, path);
  try { return await send<T>(method, path, body, await csrfToken()); }
  catch (e) {
    if (e instanceof AdminApiError && e.code === "CSRF_INVALID") { csrf = null; return send<T>(method, path, body, await csrfToken()); } // one retry with a fresh token
    throw e;
  }
}
export const api = {
  get: <T,>(p: string) => request<T>("GET", p),
  post: <T,>(p: string, b?: unknown) => request<T>("POST", p, b ?? {}),
  patch: <T,>(p: string, b: unknown) => request<T>("PATCH", p, b),
  put: <T,>(p: string, b: unknown) => request<T>("PUT", p, b),
  del: (p: string) => request<null>("DELETE", p),
};
export const errMessage = (e: unknown) => (e instanceof AdminApiError ? e.message : "Something went wrong. Try again.");

// Multipart upload with progress. Never retried automatically.
export async function uploadFile(path: string, file: File, fields: Record<string, string>, onProgress: (pct: number) => void): Promise<AdminMedia> {
  const token = await csrfToken();
  return new Promise((resolve, reject) => {
    const fd = new FormData();
    fd.append("file", file);
    for (const [k, v] of Object.entries(fields)) if (v) fd.append(k, v);
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `${BASE}${path}`);
    xhr.withCredentials = true;
    xhr.setRequestHeader("x-csrf-token", token);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(Math.round((e.loaded / e.total) * 100));
    xhr.onerror = () => reject(new AdminApiError(0, "NETWORK", "Upload failed. Check your connection and retry."));
    xhr.onload = () => {
      let json: { success?: boolean; data?: AdminMedia; error?: { code: string; message: string; details?: { field: string; message: string }[] } } | null = null;
      try { json = JSON.parse(xhr.responseText); } catch { /* handled below */ }
      if (xhr.status >= 200 && xhr.status < 300 && json?.success && json.data) resolve(json.data);
      else reject(new AdminApiError(xhr.status, json?.error?.code ?? "UNKNOWN", json?.error?.message ?? "Upload failed.", json?.error?.details));
    };
    xhr.send(fd);
  });
}
