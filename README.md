# Stride Shots Homepage

Production-ready landing page for the Stride Shots sports photography brand, with:
- static frontend served by nginx
- backend API for inquiries + analytics events
- Docker Compose runtime

## Structure

```text
.
├── .env.example
├── admin.html
├── about.html
├── backend/
│   ├── Dockerfile
│   └── server.mjs
├── contact.html
├── assets/
│   ├── logos/
│   │   ├── stride-lockup.png
│   │   ├── stride-lockup.svg
│   │   ├── stride-mark.png
│   │   ├── stride-mark.svg
│   │   ├── stride-wordmark.png
│   │   └── stride-wordmark.svg
│   ├── graphics/
│   │   ├── meetDay15April.png
│   │   └── ...
│   ├── graphics-thumbs/
│   │   ├── meetDay15April.jpg
│   │   └── ...
│   ├── photos/
│   │   └── README.md
│   └── photo-thumbs/
│       ├── Track/
│       └── XC/
├── content/
│   └── site-content.js
├── docker/
│   └── nginx.conf
├── Dockerfile
├── docker-compose.yml
├── portfolio.html
├── robots.txt
├── scripts/
│   ├── components/
│   │   ├── analytics.js
│   │   ├── hero.js
│   │   ├── interactions.js
│   │   ├── lightbox.js
│   │   └── portfolio.js
│   ├── data/
│   │   └── portfolio.js
│   ├── generate-thumbnails.sh
│   └── main.js
├── styles/
│   ├── admin.css
│   └── main.css
├── sitemap.xml
├── services.html
└── index.html
```

## Local Preview

Serve the folder with any static file server. Example:

```bash
python3 -m http.server 4173
```

Then open `http://localhost:4173`.

Note: automatic portfolio discovery (`/api/portfolio`) requires the backend API running. For full behavior, use Docker Compose.

## Docker

Run with Docker Compose:

```bash
docker compose up --build
```

Then open `http://localhost:8080`.

To stop:

```bash
docker compose down
```

Compose runs:
- `strideshots-homepage` (nginx on `:8080`)
- `strideshots-api` (internal API on `:3000`)

API routes:
- `GET /api/portfolio` auto-discovers photos/graphics from `assets` and returns portfolio items
- `POST /api/inquiries` stores inquiry submissions
- `POST /api/events` stores lightweight analytics events
- `GET /api/admin/inquiries` admin inquiry feed (token required)
- `GET /api/admin/events` admin event feed (token required)
- `GET /healthz` backend health

Data storage:
- Docker volume `strideshots_data` persists backend logs
- Files: `inquiries.ndjson` and `events.ndjson` inside `/app/data` in the API container

## Admin Dashboard

1. Copy env template:

```bash
cp .env.example .env
```

2. Set a strong `ADMIN_TOKEN` in `.env`.
3. Start stack with `docker compose up --build`.
4. Open `http://localhost:8080/admin` and enter the same token.

Admin endpoints expect one of:
- `X-Admin-Token: <token>`
- `Authorization: Bearer <token>`

If `ADMIN_TOKEN` is empty, admin endpoints are disabled.

## Inquiry Notifications

To get notifications on every new inquiry:
1. Set `INQUIRY_WEBHOOK_URL` in `.env` (preferred).
2. You can still use `NOTIFY_WEBHOOK_URL` as a backward-compatible alias.
3. Optionally set `NOTIFY_WEBHOOK_BEARER` if the webhook requires a bearer token.
4. Restart with `docker compose up --build`.

Notification payload includes:
- short `text` summary
- `content` string (Discord-friendly message body)
- `embeds` payload (Discord-friendly rich fields)
- full `inquiry` object (name, email, coverage, details, timestamp, id)

Inquiry submissions are logged to admin storage and forwarded to webhook only; there is no backend email-sending path.

## Customize

- Main content source of truth: `content/site-content.js`
- Layout + copy structure:
  - `index.html` (home)
  - `portfolio.html`
  - `about.html`
  - `services.html`
  - `contact.html`
- Visual design system: `styles/main.css`

## Portfolio Rotation Workflow

1. Drop any image files into `assets/photos/...` (any subfolder) or `assets/graphics/...`.
2. Regenerate card thumbnails:

```bash
./scripts/generate-thumbnails.sh
```

3. Refresh the portfolio page.
4. New files appear automatically with category filters generated from folder structure.
5. Card metadata displays each file's date (from filesystem modified time), not the raw filename.

Automatic discovery uses the backend `/api/portfolio` endpoint. `content/site-content.js` remains as a fallback source and for curated hero/brand content.

Thumbnail behavior:
- portfolio cards prefer `assets/photo-thumbs/...` and `assets/graphics-thumbs/...` when available
- lightbox view always uses full-size originals from `assets/photos/...` and `assets/graphics/...`

## CDN-Ready Images

When you move local photo assets to a CDN:
1. Keep local-style paths in each `type: "local"` entry (for example `assets/photos/running/frame-1400.webp`).
2. Set `imageCdnBaseUrl` in `content/site-content.js` (for example `https://cdn.strideshots.com`).
3. Frontend resolves local `src`, `srcSet`, and `full` paths against that base automatically.

## Runtime Endpoint Settings

You can control runtime endpoints from `content/site-content.js`:
- `inquiryApiEndpoint` (default: `/api/inquiries`)
- `portfolioApiEndpoint` (default: `/api/portfolio`)
- `analyticsEndpoint` (default: `/api/events`)
- `analyticsEnabled` (default: `true`)
- `turnstileSiteKey` (set this to enable the Cloudflare Turnstile widget on the form)

## Brand Links

Set social and gallery links in `content/site-content.js`:
- `instagramHandle` (example: `@stride.shots`)
- `instagramUrl` (example: `https://ig.strideshots.com`)
- `galleriesUrl` (example: `https://gallery.strideshots.com`)

## Anti-Spam + Rate Limit

Set backend security controls in `.env`:
- `TURNSTILE_SECRET_KEY` to enforce server-side Turnstile validation
- `RATE_LIMIT_WINDOW_MS` to tune the shared window duration
- `MAX_INQUIRY_PER_WINDOW` for inquiry POST limit per IP per window
- `MAX_EVENT_PER_WINDOW` for analytics POST limit per IP per window

When `turnstileSiteKey` (frontend) and `TURNSTILE_SECRET_KEY` (backend) are both configured, inquiry submissions require a valid Turnstile token.

## SEO Files

- `robots.txt` allows crawl and blocks `/admin` and `/api/admin`
- `sitemap.xml` includes home, portfolio, about, services, and contact pages

## Security Notes

- Keep `.env` out of source control.
- Rotate `ADMIN_TOKEN` if it is exposed.
- Treat `inquiries.ndjson` as sensitive data.
- If you expose this publicly, run behind TLS and consider IP allowlisting for `/admin`.
