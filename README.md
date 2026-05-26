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

Note: the current photo portfolio is driven by `content/site-content.js` and loads photo files from `https://assets.strideshots.com`. Backend automatic discovery is still available for local asset workflows, but it is disabled by default through `portfolioApiEndpoint: ""`.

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
- Files inside `/app/data` in the API container:
  - `inquiries.ndjson`
  - `events.ndjson`
  - `notification-queue.json` (pending inquiry notification retries)
  - `notification-dead-letter.ndjson` (notifications that exceeded max retry attempts)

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
1. Choose one or both delivery methods:
   - Webhook: set `INQUIRY_WEBHOOK_URL` (or `NOTIFY_WEBHOOK_URL` alias) and optionally `NOTIFY_WEBHOOK_BEARER`.
   - Email (Resend): set `RESEND_API_KEY`, `INQUIRY_EMAIL_FROM`, and `INQUIRY_EMAIL_TO` (comma-separated allowed).
2. Restart with `docker compose up --build`.

Webhook payload includes:
- short `text` summary
- `content` string (Discord-friendly message body)
- `embeds` payload (Discord-friendly rich fields)
- full `inquiry` object (name, email, coverage, details, timestamp, id)

Email behavior:
- each inquiry sends an email through Resend (`POST /emails`)
- `reply_to` is set to the submitter's inquiry email
- optional `RESEND_API_URL` can override the default `https://api.resend.com/emails`

Reliability behavior:
- each inquiry is written to a persistent notification queue before delivery attempts
- failed deliveries retry with exponential backoff
- after `NOTIFY_MAX_ATTEMPTS`, failures are archived to `notification-dead-letter.ndjson`
- queue processing resumes automatically when the API restarts

Retry tuning env vars:
- `NOTIFY_RETRY_INTERVAL_MS` (worker interval)
- `NOTIFY_RETRY_BASE_DELAY_MS` (base backoff delay)
- `NOTIFY_RETRY_MAX_DELAY_MS` (delay cap)
- `NOTIFY_MAX_ATTEMPTS` (max retries before dead-letter)

Inquiry submissions are always logged to admin storage, then forwarded to configured notification targets (with retries if needed).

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

1. Upload the photo file to `https://assets.strideshots.com`.
2. Add or replace the matching filename in `content/site-content.js`.
3. Refresh the portfolio page.

Graphics are still stored locally. To rotate graphics, drop files into `assets/graphics/...` and regenerate thumbnails:

```bash
./scripts/generate-thumbnails.sh
```

Automatic discovery uses the backend `/api/portfolio` endpoint when `portfolioApiEndpoint` is set. Keep it disabled while photos live only on the external asset server, otherwise the backend will only discover files present in the local `assets` directory.

Thumbnail behavior:
- photo portfolio cards and lightbox images use `https://assets.strideshots.com/<filename>`
- graphics cards prefer `assets/graphics-thumbs/...` when available
- graphics lightbox images use full-size originals from `assets/graphics/...`

## CDN-Ready Images

Photos are already CDN-ready. `trackPhoto(...)` and `xcPhoto(...)` build URLs with `PHOTO_ASSET_BASE_URL` in `content/site-content.js`, currently `https://assets.strideshots.com`.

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
