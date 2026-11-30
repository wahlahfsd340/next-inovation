// Neutral starter content so a fresh database is not empty: home/about pages, six services, process FAQs, menus and settings.
// Safe to re-run: existing slugs are skipped unless force is set. It contains no client names, statistics, testimonials or team members.
import type { Model } from "mongoose";
import type { ZodTypeAny } from "zod";
import { Faq, Navigation, Page, Service, Settings } from "./models";
import { faqZ, pageZ, serviceZ } from "./schemas";

let n = 0;
const id = () => `b${++n}`;
const h = (text: string, level: 1 | 2 | 3 = 2) => ({ id: id(), type: "heading" as const, data: { text, level } });
const p = (html: string) => ({ id: id(), type: "richText" as const, data: { html } });
const btn = (label: string, href: string) => ({ id: id(), type: "button" as const, data: { label, href } });
const grid = (items: [string, string][]) => ({ id: id(), type: "featureGrid" as const, data: { items: items.map(([title, description]) => ({ title, description })) } });

const PAGES = [
  { title: "Home", slug: "home", sections: [
    h("Software, automation and AI built around how your business actually works", 1),
    p("<p>We design, build and run custom software: web platforms, mobile apps, automation and AI features. Every engagement starts with understanding the problem, not the technology.</p>"),
    btn("Start a project", "/contact"), btn("See our services", "/services"),
    h("How we deliver"),
    grid([["Discovery", "We learn your goals, users and constraints before proposing anything."], ["Proposal", "A clear scope, plan and estimate you can approve or challenge."], ["Build", "Short iterations with working software you can review along the way."], ["QA", "Testing on real devices and real data before anything ships."], ["Launch", "Careful release, monitoring and a handover your team can run."]]),
  ] },
  { title: "About", slug: "about", sections: [
    h("About us", 1),
    p("<p>Replace this text from the admin panel (Pages, About) with your company story: who you are, what you believe in and how you work.</p>"),
    h("How we work"),
    grid([["Plain communication", "No jargon. You always know what is happening and what it costs."], ["Quality by default", "Reviewed code, automated checks and tested releases."], ["Long-term thinking", "We build things your team can maintain and extend."]]),
  ] },
];
const S = (cat: string, title: string, slug: string, excerpt: string, features: string[], technologies: string[], order: number) => ({
  title, slug, category: { id: cat.toLowerCase().replace(/[^a-z0-9]+/g, "-"), title: cat, slug: cat.toLowerCase().replace(/[^a-z0-9]+/g, "-") }, excerpt, features, technologies, order,
  description: [p(`<p>${excerpt}</p>`)], ctaLabel: "Discuss this service", ctaHref: "/contact",
});
const SERVICES = [
  S("AI and Automation", "AI and Intelligent Automation", "ai-automation", "Assistants, document processing and workflow automation that remove repetitive work from your team.", ["Process review and opportunity mapping", "AI assistants and agents with human approval steps", "Integration with your existing tools and data", "Monitoring, evaluation and cost control"], ["Python", "TypeScript", "LLM APIs"], 1),
  S("Software", "SaaS and Custom Software", "custom-software", "Web platforms and internal tools designed for your workflows, built to be maintained for years.", ["Product scoping and architecture", "Secure authentication and role-based access", "Admin dashboards and reporting", "APIs and third-party integrations"], ["Next.js", "Node.js", "MongoDB", "PostgreSQL"], 2),
  S("Software", "Mobile App Engineering", "mobile-apps", "Mobile apps for iOS and Android with a focus on performance, offline use and clean user experience.", ["Native-feeling cross-platform apps", "Offline support and background sync", "Push notifications and analytics", "App store release management"], ["React Native", "Flutter", "TypeScript"], 3),
  S("Infrastructure", "Cloud and DevOps", "cloud-devops", "Reliable hosting, deployment pipelines and monitoring so releases are routine, not risky.", ["Infrastructure as code", "CI/CD pipelines with automated tests", "Observability and alerting", "Backups, security and cost review"], ["Docker", "AWS", "GitHub Actions"], 4),
  S("Digital Platforms", "E-Commerce and Digital Platforms", "digital-platforms", "Stores, marketplaces and portals that are fast, accessible and easy for your team to manage.", ["Catalogue, checkout and payments", "Content management your team controls", "Performance and accessibility work", "Search and conversion tracking"], ["Next.js", "Stripe", "Headless CMS"], 5),
  S("Design and Growth", "Digital Growth and Product Design", "product-design", "Research-led product design, and the technical SEO and analytics foundations that help the right people find you.", ["User research and prototyping", "Design systems and UI kits", "Technical SEO and Core Web Vitals", "Analytics and experiment setup"], ["Figma", "Analytics", "A/B testing"], 6),
];
const FAQS = [
  ["How does a project start?", "We begin with a discovery conversation about your goals, users and constraints, then send a written proposal with scope, timeline and estimate."],
  ["Can you work with our existing systems?", "Yes. We regularly integrate with existing databases, CRMs, payment providers and internal tools, and we review what you have before recommending changes."],
  ["Who owns the code and the data?", "This is agreed in the contract before work begins. Our default approach is that you own what we build for you."],
  ["Do you provide support after launch?", "Yes. We can provide monitoring, maintenance and further development, or hand over fully to your own team with documentation."],
] as const;

type Item = { id: string; label: string; href: string; type: "internal"; target: "_self"; visible: boolean; order: number; children: Item[] };
const nav = (label: string, href: string, order: number, visible = true, children: Item[] = []): Item => ({ id: `n-${label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${order}`, label, href, type: "internal", target: "_self", visible, order, children });

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function upsertContent(model: Model<any>, rows: { slug: string }[], schema: ZodTypeAny, force: boolean) {
  for (const row of rows) {
    const data = schema.parse(row) as Record<string, unknown>;
    const exists = await model.findOne({ slug: row.slug });
    if (exists && !force) { console.log(`skip ${row.slug}`); continue; }
    const doc = exists ?? new model({});
    doc.set({ ...data, live: data, status: "published", publishedAt: new Date(), version: (exists?.version ?? 0) + 1 });
    doc.markModified("live"); await doc.save(); console.log(`ok   ${row.slug}`);
  }
}

export async function seedIfEmpty(options?: { force?: boolean }) {
  const force = options?.force ?? false;
  await upsertContent(Page, PAGES, pageZ, force);
  await upsertContent(Service, SERVICES, serviceZ, force);
  if (force) await Faq.deleteMany({});
  if (!(await Faq.countDocuments())) for (const [i, [question, answer]] of FAQS.entries()) { const d = faqZ.parse({ question, answer, order: i }); await Faq.create({ ...d, live: d, status: "published", publishedAt: new Date(), version: 1 }); }
  if (!(await Settings.exists({ key: "site" }))) await Settings.create({ key: "site", data: { siteName: "Next Innovations", phoneNumbers: [], offices: [], socialLinks: [], headerCta: { label: "Start a project", href: "/contact" }, footerDescription: "Custom software, automation and AI for growing businesses." } });

  const cats = new Map<string, Item>();
  for (const s of SERVICES) { const c = cats.get(s.category.slug) ?? nav(s.category.title, "/services", cats.size, true); c.children.push(nav(s.title, `/services/${s.slug}`, c.children.length)); cats.set(s.category.slug, c); }
  const header = [nav("Home", "/", 0), nav("About", "/about", 1), nav("Services", "/services", 2, true, [...cats.values()]), nav("Projects", "/projects", 3, false), nav("Blog", "/blog", 4, false), nav("Contact", "/contact", 5)];
  const footer = [nav("Company", "/about", 0, true, [nav("About", "/about", 0), nav("Contact", "/contact", 1)]), nav("Services", "/services", 1, true, SERVICES.slice(0, 4).map((s, i) => nav(s.title, `/services/${s.slug}`, i)))];
  for (const [placement, items] of [["header", header], ["footer", footer]] as const) {
    if (!(await Navigation.exists({ placement }))) await Navigation.create({ placement, draftItems: items, items, version: 1, publishedAt: new Date() });
  }
  console.log("Seed finished. Projects and Blog menu items are hidden until you add content: turn them on in Admin, Navigation.");
}
