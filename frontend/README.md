# Next Innovations: website and admin panel
Next.js 15 (App Router) + React 19 + Tailwind. Public site and `/admin` panel in one app; all content comes from the backend API.

## Run locally
```
npm install
cp .env.example .env.local
npm run dev        # http://localhost:3000
```
Checks: `npm run typecheck` and `npm run build`.

## Public site
`/` home, `/about`, `/services` and `/services/[slug]`, `/projects` and `/projects/[slug]`, `/industries` (derived from project industries), `/blog` and `/blog/[slug]`, `/contact` (lead form), and `/[slug]` for any page created in the admin (privacy policy, terms, landing pages). Also `sitemap.xml`, `robots.txt`, Open Graph / JSON-LD metadata, light/dark theme, four languages (en, ur, ar, fr; Urdu and Arabic switch to RTL).

- All content comes from `lib/api.ts` (typed, cached 5 min, tagged). If the API is unreachable or returns a server error, the site renders starter content instead of a 500. Set `DEMO_FALLBACK=false` to require the API. A real 404 still shows the not-found page.
- Theme: `data-theme` on `<html>`, tokens in `app/globals.css`. Language: cookie `ni-lang`, list in `lib/i18n.ts`.
- Sections such as projects, testimonials, team, blog and technologies appear only when there is published content for them.
- Publish cache refresh: the backend POSTs a signed body to `/api/revalidate` (HMAC-SHA256 in `x-signature`).

## Admin panel (`/admin`)
Login, dashboard, editors with draft + publish for pages, services, projects, blog posts, team, testimonials and FAQs; navigation builder; media library; site settings (offices, phones, social links); enquiries inbox with status and notes; user management (super admin); activity log; change password. Cookie session + CSRF header via `lib/admin-api.ts`; the backend authorizes every call.

## Not built yet
Translated admin UI (English only), per-language content (content is single-language), rich-text editor (blocks use sanitized HTML in a textarea).
