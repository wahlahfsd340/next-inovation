import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { cache } from "react";
import { isLang, type Lang } from "./i18n";
import type { Faq, NavItem, Page, Post, Project, Service, Settings, TeamMember, Testimonial } from "@/types";

// Server-side calls may use a private network address (API_INTERNAL_URL, e.g. inside Docker); the browser uses NEXT_PUBLIC_API_BASE_URL.
const BASE = process.env.API_INTERNAL_URL ?? process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:5000/api/v1";

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string, public requestId?: string) { super(message); }
}
export async function getLang(): Promise<Lang> {
  const v = (await cookies()).get("ni-lang")?.value;
  return isLang(v) ? v : "en";
}
type PublicPagination = { page: number; limit: number; total: number; totalPages: number; hasNextPage: boolean; hasPreviousPage: boolean };
export type PublicPage<T> = { items: T[]; pagination?: PublicPagination };
type PublicResponse<T> = { data: T; pagination?: PublicPagination };

// React cache deduplicates identical reads during one server render; Next's data cache persists them for five minutes.
const readPublicResponse = cache(async (path: string, tagKey: string, lang: Lang): Promise<PublicResponse<unknown>> => {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  try {
    const tags = tagKey.split("\u001f").filter(Boolean);
    const res = await fetch(`${BASE}${path}${path.includes("?") ? "&" : "?"}lang=${lang}`, { signal: ctrl.signal, next: { tags, revalidate: 300 } });
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.success) throw new ApiError(res.status, json?.error?.code ?? "UNKNOWN", json?.error?.message ?? "Request failed", json?.meta?.requestId);
    return { data: json.data, pagination: json.pagination };
  } finally { clearTimeout(timer); }
});
async function getResponse<T>(path: string, tags: string[]): Promise<PublicResponse<T>> {
  const lang = await getLang();
  return readPublicResponse(path, tags.join("\u001f"), lang) as Promise<PublicResponse<T>>;
}
async function get<T>(path: string, tags: string[]): Promise<T> {
  return (await getResponse<T>(path, tags)).data;
}
async function getList<T>(path: string, tags: string[]): Promise<PublicPage<T>> {
  const response = await getResponse<T[]>(path, tags);
  return { items: response.data, pagination: response.pagination };
}
// Demo fallback handles unreachable or failing APIs (never a genuine 404). It defaults on in development and is disabled in production; `demo` undefined = rethrow.
async function withDemo<T>(run: () => Promise<T>, demo?: T): Promise<T> {
  try { return await run(); } catch (e) {
    const down = !(e instanceof ApiError) || e.status >= 500;
    const demoEnabled = process.env.NODE_ENV !== "production" && process.env.DEMO_FALLBACK !== "false";
    if (down && demo !== undefined && demoEnabled) return demo;
    throw e;
  }
}
// Turns an API 404 into the Next.js not-found page.
export async function orNotFound<T>(p: Promise<T>): Promise<T> {
  try { return await p; } catch (e) { if (e instanceof ApiError && e.status === 404) notFound(); throw e; }
}

export const getSettings = () => withDemo(() => get<Settings>("/public/settings", ["site-settings"]), DEMO.settings);
export const getNavigation = (p: "header" | "footer") =>
  withDemo(() => get<{ items: NavItem[] }>(`/public/navigation?placement=${p}`, [`navigation:${p}`]).then((r) => r.items), p === "header" ? DEMO.nav : DEMO.footerNav);
export const getPage = (slug: string) => withDemo(() => get<Page>(`/public/pages/${slug}`, ["pages", `page:${slug}`]), slug === "home" ? DEMO.home : undefined);
export const getPages = (limit = 20) => withDemo(() => get<Page[]>(`/public/pages?limit=${limit}`, ["pages"]), []);
export const getServices = (limit = 12) => withDemo(() => get<Service[]>(`/public/services?limit=${limit}&sort=order&order=asc`, ["services"]), DEMO.services);
export const getService = (slug: string) => withDemo<Service>(() => get<Service>(`/public/services/${slug}`, ["services", `service:${slug}`]), DEMO.services.find((s) => s.slug === slug));
export const getFaqs = (limit = 10) => withDemo(() => get<Faq[]>(`/public/faqs?limit=${limit}`, ["faqs"]), DEMO.faqs);
export const getProjects = (featured?: boolean, limit = featured ? 3 : 12) => withDemo(() => get<Project[]>(`/public/projects?limit=${limit}&sort=publishedAt&order=desc${featured ? "&featured=true" : ""}`, ["projects"]), []);
export const getProjectsPage = (page = 1, limit = 12) => withDemo(
  () => getList<Project>(`/public/projects?page=${page}&limit=${limit}&sort=publishedAt&order=desc`, ["projects"]),
  { items: [], pagination: { page, limit, total: 0, totalPages: 0, hasNextPage: false, hasPreviousPage: false } },
);
export const getProject = (slug: string) => withDemo(() => get<Project>(`/public/projects/${slug}`, ["projects", `project:${slug}`]));
export const getTeam = (limit = 12) => withDemo(() => get<TeamMember[]>(`/public/team?limit=${limit}&sort=order&order=asc`, ["team"]), []);
export const getPosts = (limit = 12) => withDemo(() => get<Post[]>(`/public/posts?limit=${limit}&sort=publishedAt&order=desc`, ["posts"]), []);
export const getPostsPage = (page = 1, limit = 12, category?: string) => {
  const params = new URLSearchParams({ page: String(page), limit: String(limit), sort: "publishedAt", order: "desc" });
  if (category) params.set("category", category);
  return withDemo(
    () => getList<Post>(`/public/posts?${params}`, ["posts"]),
    { items: [], pagination: { page, limit, total: 0, totalPages: 0, hasNextPage: false, hasPreviousPage: false } },
  );
};
export const getPost = (slug: string) => withDemo(() => get<Post>(`/public/posts/${slug}`, ["posts", `post:${slug}`]));
export const getTestimonials = (limit = 8) => withDemo(() => get<Testimonial[]>(`/public/testimonials?limit=${limit}&sort=order&order=asc`, ["testimonials"]), []);

// DEMO CONTENT: dev fallback only (DEMO_FALLBACK=true). Placeholder text, not company facts.
const item = (id: string, label: string, href: string, children: NavItem[] = []): NavItem => ({ id, label, href, type: "internal", target: "_self", visible: true, order: 0, children });
const cat = (id: string, title: string) => ({ id, title, slug: id });
const DEMO = {
  settings: { siteName: "Next Innovations (demo)", contactEmail: "hello@example.com", offices: [{ label: "HQ", city: "City", country: "Country" }], socialLinks: [], headerCta: { label: "Start a project", href: "/contact" }, footerDescription: "Demo content. Replace it from the admin panel." } satisfies Settings,
  nav: [item("n1", "Home", "/"), item("n2", "About", "/about"),
    item("n3", "Services", "/services", [item("c1", "AI & Automation", "/services", [item("s1", "AI Agents", "/services/ai-agents"), item("s2", "Workflow Automation", "/services/automation")]), item("c2", "Software", "/services", [item("s3", "SaaS Platforms", "/services/saas"), item("s4", "Mobile Apps", "/services/mobile")])]),
    item("n4", "Projects", "/projects"), item("n5", "Blog", "/blog"), item("n6", "Contact", "/contact")],
  footerNav: [item("f1", "Company", "/about", [item("f2", "About", "/about"), item("f3", "Contact", "/contact")])],
  home: { id: "h", title: "Home", slug: "home", sections: [
    { id: "b1", type: "heading", data: { text: "Software that moves your business forward", level: 1 } },
    { id: "b2", type: "richText", data: { html: "<p>Demo copy. Edit every word and image from the admin panel.</p>" } },
    { id: "b3", type: "button", data: { label: "Start a project", href: "/contact" } },
    { id: "b4", type: "metrics", data: { items: [{ label: "Metric one", value: "00" }, { label: "Metric two", value: "00" }, { label: "Metric three", value: "00" }] } },
    { id: "b5", type: "heading", data: { text: "How we deliver", level: 2 } },
    { id: "b6", type: "featureGrid", data: { items: ["Discovery", "Proposal", "Build", "QA", "Launch"].map((t) => ({ title: t, description: "Demo description." })) } },
  ] } satisfies Page,
  services: ["AI & Intelligent Automation", "SaaS & Custom Software", "Mobile App Engineering", "Cloud & DevOps", "E-Commerce & Digital Platforms", "Digital Growth & Product Design"].map((t, i) => ({ id: `sv${i}`, title: t, slug: `demo-${i}`, category: cat(`c${i}`, t), excerpt: "Demo description." })) satisfies Service[],
  faqs: [{ id: "q1", question: "Demo question?", answer: "Demo answer." }] satisfies Faq[],
};
