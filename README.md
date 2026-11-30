# Next Innovations: complete website + CMS

One project, three parts:

| Folder | What it is |
|---|---|
| `frontend/` | Next.js website and the `/admin` panel |
| `backend/` | Express + MongoDB API (content, auth, uploads, enquiries) |
| `docker-compose.yml` | MongoDB + API + website on one machine |

## Quick start with Docker
```
cp .env.example .env        # fill JWT_SECRET and REVALIDATE_SECRET (see the command inside the file)
docker compose up -d --build

# create the first admin (once)
docker compose exec -e ADMIN_EMAIL=you@example.com -e ADMIN_NAME="Your Name" -e ADMIN_PASSWORD='Strong-Pass-123' backend node dist/scripts/create-admin.js
# optional: neutral starter content (home, about, 6 services, FAQs, menus)
docker compose exec backend node dist/scripts/seed.js
```
Website: http://localhost:3000   Admin: http://localhost:3000/admin   API: http://localhost:5000/api/v1/health

## Run without Docker (development)
1. MongoDB running locally (or `docker compose up -d mongo`).
2. `cd backend && npm install && cp .env.example .env` (edit secrets) `&& npm run create-admin && npm run seed && npm run dev`
3. `cd frontend && npm install && cp .env.example .env.local && npm run dev`
4. The two secrets must match: backend `NEXT_REVALIDATE_SECRET` = frontend `REVALIDATE_SECRET`.

## After the first start
1. Sign in at `/admin`, open Settings: company name, logo, email, phones, offices, social links.
2. Edit Pages (Home, About), Services, FAQs. Add Projects, Team, Testimonials and Blog posts when you have real ones.
3. Navigation: Projects and Blog are hidden in the seeded menu until they have content; switch them on there.
4. Create `privacy-policy` / `terms` pages in Pages; they are served automatically at `/privacy-policy`, `/terms`. Have the legal text reviewed by a professional.
5. Enquiries from the Contact page appear under Enquiries.

## Going live
- Vercel runs the API as a serverless Express app. It does not run `server.ts`, so the API connects to MongoDB on the first real request. `MONGODB_URI` must be a cloud database (MongoDB Atlas), not `localhost`.
- Website: https://next-inovation-5rz8.vercel.app — API: https://next-inovation-six.vercel.app . Opening the API address redirects to the website. Health check: `/api/v1/health`.
- Backend environment: `MONGODB_URI`, `JWT_SECRET` (32+ characters), `FRONTEND_ORIGIN` (the website URL), `PUBLIC_API_ORIGIN`, `NEXT_REVALIDATE_URL`, `NEXT_REVALIDATE_SECRET`.
- Frontend environment: `NEXT_PUBLIC_API_BASE_URL` (`https://next-inovation-six.vercel.app/api/v1`), `NEXT_PUBLIC_SITE_URL`, `REVALIDATE_SECRET` (same value as the backend secret).
- Put the site and API on the same parent domain (e.g. `example.com` and `api.example.com`) and set `COOKIE_DOMAIN=.example.com`; serve both over HTTPS and set `NODE_ENV=production`. The admin login cookie only works across both hosts when that domain is set.
- Set `SITE_URL` and `API_PUBLIC_ORIGIN` in `.env` to the real addresses before building (they are baked into the frontend build).
- Uploads live on a Docker volume (`uploads`); back it up together with MongoDB. For several servers use S3-compatible storage (not implemented yet).

## Known gaps
No email password reset (needs SMTP), no S3 storage, content is single-language, admin UI is English only. See `backend/README.md` and `frontend/README.md`.
