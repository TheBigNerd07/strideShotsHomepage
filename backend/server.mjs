import { createServer } from "node:http";
import { mkdir, appendFile, readFile, readdir, stat, writeFile } from "node:fs/promises";
import { dirname, resolve, relative, sep, extname } from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = process.env.DATA_DIR || resolve(__dirname, "data");
const INQUIRY_LOG_FILE = resolve(DATA_DIR, "inquiries.ndjson");
const EVENT_LOG_FILE = resolve(DATA_DIR, "events.ndjson");
const NOTIFICATION_QUEUE_FILE = resolve(DATA_DIR, "notification-queue.json");
const NOTIFICATION_DEAD_LETTER_FILE = resolve(DATA_DIR, "notification-dead-letter.ndjson");
const APP_NAME = "Stride Shots";
const ADMIN_TOKEN = String(process.env.ADMIN_TOKEN || "").trim();
const INQUIRY_WEBHOOK_URL = String(process.env.INQUIRY_WEBHOOK_URL || "").trim();
const NOTIFY_WEBHOOK_URL = INQUIRY_WEBHOOK_URL || String(process.env.NOTIFY_WEBHOOK_URL || "").trim();
const NOTIFY_WEBHOOK_BEARER = String(process.env.NOTIFY_WEBHOOK_BEARER || "").trim();
const RESEND_API_KEY = String(process.env.RESEND_API_KEY || "").trim();
const RESEND_API_URL = String(process.env.RESEND_API_URL || "https://api.resend.com/emails").trim();
const INQUIRY_EMAIL_TO = String(process.env.INQUIRY_EMAIL_TO || "").trim();
const INQUIRY_EMAIL_FROM = String(process.env.INQUIRY_EMAIL_FROM || "").trim();
const TURNSTILE_SECRET_KEY = String(process.env.TURNSTILE_SECRET_KEY || "").trim();

const asPositiveInteger = (value, fallback, min = 1) => {
  const parsed = Number.parseInt(String(value || ""), 10);
  if (!Number.isFinite(parsed) || parsed < min) {
    return fallback;
  }
  return parsed;
};

const MAX_BODY_SIZE = 32 * 1024;
const RATE_LIMIT_WINDOW_MS = asPositiveInteger(process.env.RATE_LIMIT_WINDOW_MS, 15 * 60 * 1000, 60 * 1000);
const MAX_INQUIRY_PER_WINDOW = asPositiveInteger(process.env.MAX_INQUIRY_PER_WINDOW, 12, 1);
const MAX_EVENT_PER_WINDOW = asPositiveInteger(process.env.MAX_EVENT_PER_WINDOW, 450, 10);
const MAX_ADMIN_LIMIT = 500;
const NOTIFY_RETRY_INTERVAL_MS = asPositiveInteger(process.env.NOTIFY_RETRY_INTERVAL_MS, 30 * 1000, 5000);
const NOTIFY_RETRY_BASE_DELAY_MS = asPositiveInteger(process.env.NOTIFY_RETRY_BASE_DELAY_MS, 15 * 1000, 1000);
const NOTIFY_RETRY_MAX_DELAY_MS = asPositiveInteger(process.env.NOTIFY_RETRY_MAX_DELAY_MS, 30 * 60 * 1000, 5000);
const NOTIFY_MAX_ATTEMPTS = asPositiveInteger(process.env.NOTIFY_MAX_ATTEMPTS, 8, 1);
const PORTFOLIO_CACHE_MS = asPositiveInteger(process.env.PORTFOLIO_CACHE_MS, 3 * 1000, 1000);
const ASSETS_DIR = resolve(process.env.PORTFOLIO_ASSETS_DIR || resolve(process.cwd(), "assets"));
const PHOTOS_DIR = resolve(process.env.PORTFOLIO_PHOTOS_DIR || resolve(ASSETS_DIR, "photos"));
const GRAPHICS_DIR = resolve(process.env.PORTFOLIO_GRAPHICS_DIR || resolve(ASSETS_DIR, "graphics"));
const PHOTO_THUMBS_DIR = resolve(process.env.PORTFOLIO_PHOTO_THUMBS_DIR || resolve(ASSETS_DIR, "photo-thumbs"));
const GRAPHICS_THUMBS_DIR = resolve(process.env.PORTFOLIO_GRAPHICS_THUMBS_DIR || resolve(ASSETS_DIR, "graphics-thumbs"));

const IMAGE_EXTENSIONS = new Set([".jpg", ".jpeg", ".png", ".webp", ".avif"]);

const rateBuckets = new Map();
const portfolioCache = {
  expiresAt: 0,
  payload: null,
};
const notificationQueue = [];
let notificationQueueReadyPromise = null;
let notificationProcessorRunning = false;
let notificationRetryTimer = null;

const normalizeWhitespace = (value) => value.replace(/\s+/g, " ").trim();

const toPosixPath = (value) => value.split(sep).join("/");

const toTitle = (value) =>
  value
    .split(" ")
    .filter(Boolean)
    .map((word) => {
      if (/^\d+$/.test(word)) {
        return word;
      }
      if (word.length <= 3 && word === word.toUpperCase()) {
        return word;
      }
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    })
    .join(" ");

const formatAssetDate = (value) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "Undated";
  }

  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(date);
};

const formatAssetIsoDate = (value) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  return date.toISOString();
};

const makePortfolioId = (prefix, sourcePath) =>
  `${prefix}-${sourcePath.replace(/\.[^.]+$/, "").toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;

const inferPhotoCategory = (segment) => {
  const normalized = String(segment || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "");

  if (normalized === "track" || normalized === "trackfield" || normalized === "trackandfield") {
    return "Track & Field";
  }

  if (normalized === "xc" || normalized === "crosscountry") {
    return "Cross Country";
  }

  if (normalized === "road" || normalized === "roadracing" || normalized === "roadrace" || normalized === "roads") {
    return "Road Racing";
  }

  if (!segment) {
    return "Photos";
  }

  return toTitle(normalizeWhitespace(segment.replace(/[_-]+/g, " ")));
};

const layoutForPhotoIndex = (index) => {
  const mod = index % 11;
  if (mod === 0 || mod === 7) {
    return "card-wide";
  }
  if (mod === 3 || mod === 9) {
    return "card-tall";
  }
  if (mod === 5) {
    return "card-landscape";
  }
  return "card-standard";
};

const toPublicAssetPath = (absolutePath) => {
  const relativePath = toPosixPath(relative(ASSETS_DIR, absolutePath));
  if (!relativePath || relativePath.startsWith("..")) {
    return "";
  }
  return `assets/${relativePath}`;
};

const walkImageFiles = async (rootDir) => {
  let entries;
  try {
    entries = await readdir(rootDir, { withFileTypes: true });
  } catch {
    return [];
  }

  const results = [];
  for (const entry of entries) {
    const absolutePath = resolve(rootDir, entry.name);

    if (entry.isDirectory()) {
      const nested = await walkImageFiles(absolutePath);
      results.push(...nested);
      continue;
    }

    if (!entry.isFile()) {
      continue;
    }

    const extension = extname(entry.name).toLowerCase();
    if (!IMAGE_EXTENSIONS.has(extension)) {
      continue;
    }

    const fileStats = await stat(absolutePath).catch(() => null);
    if (!fileStats) {
      continue;
    }

    results.push({
      absolutePath,
      fileName: entry.name,
      mtimeMs: fileStats.mtimeMs,
    });
  }

  return results;
};

const sortByNewest = (a, b) => {
  const mtimeDiff = b.mtimeMs - a.mtimeMs;
  if (mtimeDiff !== 0) {
    return mtimeDiff;
  }
  return a.absolutePath.localeCompare(b.absolutePath);
};

const deriveCategoryOrder = (items) => {
  const available = [...new Set(items.map((item) => item.category))];
  const preferred = ["Track & Field", "Cross Country", "Road Racing", "Graphics"];
  const ordered = preferred.filter((entry) => available.includes(entry));
  const extras = available.filter((entry) => !ordered.includes(entry)).sort((a, b) => a.localeCompare(b));
  return [...ordered, ...extras];
};

const buildPortfolioPayload = async () => {
  const [photoFiles, graphicFiles, photoThumbFiles, graphicThumbFiles] = await Promise.all([
    walkImageFiles(PHOTOS_DIR),
    walkImageFiles(GRAPHICS_DIR),
    walkImageFiles(PHOTO_THUMBS_DIR),
    walkImageFiles(GRAPHICS_THUMBS_DIR),
  ]);
  photoFiles.sort(sortByNewest);
  graphicFiles.sort(sortByNewest);

  const photoThumbByRelativePath = new Map(
    photoThumbFiles
      .map((file) => {
        const relFromThumbs = toPosixPath(relative(PHOTO_THUMBS_DIR, file.absolutePath));
        const src = toPublicAssetPath(file.absolutePath);
        if (!relFromThumbs || relFromThumbs.startsWith("..") || !src) {
          return null;
        }
        return [relFromThumbs, src];
      })
      .filter(Boolean),
  );

  const graphicThumbByStem = new Map(
    graphicThumbFiles
      .map((file) => {
        const relFromThumbs = toPosixPath(relative(GRAPHICS_THUMBS_DIR, file.absolutePath));
        const src = toPublicAssetPath(file.absolutePath);
        if (!relFromThumbs || relFromThumbs.startsWith("..") || !src) {
          return null;
        }
        const stem = relFromThumbs.replace(/\.[^.]+$/, "");
        return [stem, src];
      })
      .filter(Boolean),
  );

  const photoItems = photoFiles
    .map((file, index) => {
      const relFromPhotos = toPosixPath(relative(PHOTOS_DIR, file.absolutePath));
      if (!relFromPhotos || relFromPhotos.startsWith("..")) {
        return null;
      }

      const segments = relFromPhotos.split("/").filter(Boolean);
      const categorySegment = segments.length > 1 ? segments[0] : "";
      const category = inferPhotoCategory(categorySegment);
      const src = toPublicAssetPath(file.absolutePath);
      const thumb = photoThumbByRelativePath.get(relFromPhotos) || "";
      const dateLabel = formatAssetDate(file.mtimeMs);
      const fileDate = formatAssetIsoDate(file.mtimeMs);
      if (!src) {
        return null;
      }

      return {
        id: makePortfolioId("auto-photo", relFromPhotos),
        title: `${category} Frame`,
        category,
        tags: [category],
        location: dateLabel,
        description: `File date: ${dateLabel}`,
        fileDate,
        fileDateMs: file.mtimeMs,
        alt: `${category} sports photo`,
        layout: layoutForPhotoIndex(index),
        image: {
          type: "local",
          src,
          full: src,
          ...(thumb ? { thumb } : {}),
          position: "50% 50%",
          fit: "cover",
        },
      };
    })
    .filter(Boolean);

  const graphicsItems = graphicFiles
    .map((file, index) => {
      const relFromGraphics = toPosixPath(relative(GRAPHICS_DIR, file.absolutePath));
      if (!relFromGraphics || relFromGraphics.startsWith("..")) {
        return null;
      }

      const src = toPublicAssetPath(file.absolutePath);
      const relStem = relFromGraphics.replace(/\.[^.]+$/, "");
      const thumb = graphicThumbByStem.get(relStem) || "";
      const dateLabel = formatAssetDate(file.mtimeMs);
      const fileDate = formatAssetIsoDate(file.mtimeMs);
      if (!src) {
        return null;
      }

      return {
        id: makePortfolioId("auto-graphic", relFromGraphics),
        title: "Graphic Post",
        category: "Graphics",
        tags: ["Graphics"],
        location: dateLabel,
        description: `File date: ${dateLabel}`,
        fileDate,
        fileDateMs: file.mtimeMs,
        alt: "Stride Shots sports graphic",
        layout: index % 3 === 0 ? "card-tall" : "card-standard",
        image: {
          type: "local",
          src,
          full: src,
          ...(thumb ? { thumb } : {}),
          position: "50% 50%",
          fit: "contain",
        },
      };
    })
    .filter(Boolean);

  const items = [...photoItems, ...graphicsItems];

  return {
    items,
    categoryOrder: deriveCategoryOrder(items),
    generatedAt: new Date().toISOString(),
  };
};

const getPortfolioPayload = async () => {
  const now = Date.now();
  if (portfolioCache.payload && portfolioCache.expiresAt > now) {
    return portfolioCache.payload;
  }

  const payload = await buildPortfolioPayload();
  portfolioCache.payload = payload;
  portfolioCache.expiresAt = now + PORTFOLIO_CACHE_MS;
  return payload;
};

const json = (statusCode, payload) => ({
  statusCode,
  body: JSON.stringify(payload),
  headers: {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  },
});

const validateEmail = (value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);

const clamp = (value, max) => value.slice(0, max);

const parseEmailList = (value) =>
  String(value || "")
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);

const extractEmailAddress = (value) => {
  const trimmed = String(value || "").trim();
  const bracketMatch = trimmed.match(/<([^<>]+)>/);
  if (bracketMatch) {
    return bracketMatch[1].trim();
  }
  return trimmed;
};

const getClientIp = (request) => {
  const forwardedFor = request.headers["x-forwarded-for"];
  if (typeof forwardedFor === "string" && forwardedFor.length > 0) {
    return forwardedFor.split(",")[0].trim();
  }

  return request.socket.remoteAddress || "unknown";
};

const cleanRateBucket = (bucket, now) => bucket.filter((entry) => now - entry <= RATE_LIMIT_WINDOW_MS);

const checkRateLimit = (request, route, maxRequests) => {
  const now = Date.now();
  const key = `${route}:${getClientIp(request)}`;
  const existing = rateBuckets.get(key) || [];
  const active = cleanRateBucket(existing, now);

  if (active.length >= maxRequests) {
    const retryAfterMs = Math.max(1000, RATE_LIMIT_WINDOW_MS - (now - active[0]));
    return {
      ok: false,
      retryAfterSec: Math.ceil(retryAfterMs / 1000),
    };
  }

  if (active.length === 0) {
    rateBuckets.delete(key);
  }
  active.push(now);
  rateBuckets.set(key, active);

  return {
    ok: true,
    retryAfterSec: 0,
  };
};

const parseBody = (request) =>
  new Promise((resolveBody, rejectBody) => {
    let total = 0;
    const chunks = [];

    request.on("data", (chunk) => {
      total += chunk.length;
      if (total > MAX_BODY_SIZE) {
        rejectBody(Object.assign(new Error("Payload too large"), { statusCode: 413 }));
        request.destroy();
        return;
      }
      chunks.push(chunk);
    });

    request.on("end", () => {
      try {
        const raw = Buffer.concat(chunks).toString("utf8") || "{}";
        const parsed = JSON.parse(raw);
        resolveBody(parsed);
      } catch {
        rejectBody(Object.assign(new Error("Invalid JSON body"), { statusCode: 400 }));
      }
    });

    request.on("error", rejectBody);
  });

const parseRequestUrl = (request) => new URL(request.url || "/", "http://localhost");

const readNdjsonTail = async (path, limit = 100) => {
  try {
    const raw = await readFile(path, "utf8");
    const lines = raw
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean);
    const selected = lines.slice(-Math.max(1, Math.min(limit, MAX_ADMIN_LIMIT)));
    return selected
      .map((line) => {
        try {
          return JSON.parse(line);
        } catch {
          return null;
        }
      })
      .filter(Boolean)
      .reverse();
  } catch {
    return [];
  }
};

const appendLog = async (path, data) => {
  await mkdir(DATA_DIR, { recursive: true });
  await appendFile(path, `${JSON.stringify(data)}\n`, "utf8");
};

const parseNotificationQueueFromFile = (raw) => {
  try {
    const parsed = JSON.parse(raw || "[]");
    if (!Array.isArray(parsed)) {
      return [];
    }

    return parsed
      .filter((entry) => entry && typeof entry === "object" && entry.inquiry && typeof entry.inquiry === "object")
      .map((entry) => ({
        id: String(entry.id || `nfy_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`),
        inquiry: entry.inquiry,
        createdAt: String(entry.createdAt || new Date().toISOString()),
        updatedAt: String(entry.updatedAt || new Date().toISOString()),
        nextAttemptAt: String(entry.nextAttemptAt || new Date().toISOString()),
        lastAttemptAt: String(entry.lastAttemptAt || ""),
        attemptCount: Math.max(0, Number.parseInt(String(entry.attemptCount || 0), 10) || 0),
        lastError: clamp(String(entry.lastError || ""), 1000),
      }));
  } catch {
    return [];
  }
};

const loadNotificationQueue = async () => {
  await mkdir(DATA_DIR, { recursive: true });

  try {
    const raw = await readFile(NOTIFICATION_QUEUE_FILE, "utf8");
    const entries = parseNotificationQueueFromFile(raw);
    notificationQueue.splice(0, notificationQueue.length, ...entries);
    return;
  } catch (error) {
    if (error?.code !== "ENOENT") {
      console.error("Unable to read notification queue file", error?.message || "unknown");
    }
  }

  notificationQueue.splice(0, notificationQueue.length);
};

const ensureNotificationQueueReady = async () => {
  if (!notificationQueueReadyPromise) {
    notificationQueueReadyPromise = loadNotificationQueue().catch((error) => {
      console.error("Unable to initialize notification queue", error?.message || "unknown");
      notificationQueue.splice(0, notificationQueue.length);
    });
  }

  await notificationQueueReadyPromise;
};

const persistNotificationQueue = async () => {
  await mkdir(DATA_DIR, { recursive: true });
  await writeFile(NOTIFICATION_QUEUE_FILE, JSON.stringify(notificationQueue, null, 2), "utf8");
};

const getNotificationRetryDelayMs = (attemptCount) => {
  const exponent = Math.max(0, attemptCount - 1);
  const delay = NOTIFY_RETRY_BASE_DELAY_MS * 2 ** exponent;
  return Math.min(delay, NOTIFY_RETRY_MAX_DELAY_MS);
};

const createNotificationQueueEntry = (inquiry) => {
  const nowIso = new Date().toISOString();
  return {
    id: `nfy_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
    inquiry,
    createdAt: nowIso,
    updatedAt: nowIso,
    nextAttemptAt: nowIso,
    lastAttemptAt: "",
    attemptCount: 0,
    lastError: "",
  };
};

const normalizeInquiry = (input) => {
  const name = clamp(String(input.name || "").trim(), 120);
  const email = clamp(String(input.email || "").trim(), 160);
  const coverage = clamp(String(input.coverage || "").trim(), 120);
  const details = clamp(String(input.details || "").trim(), 4000);
  const website = clamp(String(input.website || "").trim(), 200);
  const turnstileToken = clamp(String(input.turnstileToken || "").trim(), 2048);

  if (!name || !email || !coverage || !details) {
    return { error: "Missing required inquiry fields." };
  }

  if (!validateEmail(email)) {
    return { error: "Email format is invalid." };
  }

  if (website) {
    return { error: "Spam check failed." };
  }

  return {
    value: {
      id: `inq_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
      submittedAt: new Date().toISOString(),
      name,
      email,
      coverage,
      details,
    },
    turnstileToken,
  };
};

const normalizeEvent = (input) => {
  const event = clamp(String(input.event || "").trim(), 80);
  const source = clamp(String(input.source || "").trim(), 120);
  const metadata = typeof input.metadata === "object" && input.metadata !== null ? input.metadata : {};

  if (!event) {
    return { error: "Missing analytics event name." };
  }

  return {
    value: {
      id: `evt_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
      timestamp: new Date().toISOString(),
      event,
      source: source || "homepage",
      metadata,
    },
  };
};

const respond = (response, { statusCode, body, headers = {} }) => {
  response.writeHead(statusCode, {
    ...headers,
    "X-App-Name": APP_NAME,
  });
  response.end(body);
};

const notFound = () => json(404, { ok: false, error: "Not found" });

const parseLimit = (value, fallback) => {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return fallback;
  }
  return Math.min(parsed, MAX_ADMIN_LIMIT);
};

const getAdminTokenFromRequest = (request) => {
  const headerToken = request.headers["x-admin-token"];
  if (typeof headerToken === "string" && headerToken.trim()) {
    return headerToken.trim();
  }

  const authHeader = request.headers.authorization;
  if (typeof authHeader === "string") {
    const [scheme, value] = authHeader.split(" ");
    if (scheme?.toLowerCase() === "bearer" && value) {
      return value.trim();
    }
  }

  return "";
};

const isAdminAuthorized = (request) => {
  if (!ADMIN_TOKEN) {
    return {
      ok: false,
      reason: "Admin endpoints are disabled. Set ADMIN_TOKEN to enable.",
      statusCode: 503,
    };
  }

  const submittedToken = getAdminTokenFromRequest(request);
  if (!submittedToken || submittedToken !== ADMIN_TOKEN) {
    return {
      ok: false,
      reason: "Unauthorized admin token.",
      statusCode: 401,
    };
  }

  return { ok: true };
};

const sendInquiryWebhookNotification = async (inquiry) => {
  if (!NOTIFY_WEBHOOK_URL) {
    return { ok: true, channel: "webhook", skipped: true };
  }

  if (typeof fetch !== "function") {
    return { ok: false, channel: "webhook", error: "Fetch is unavailable for webhook delivery." };
  }

  const summary = `New Stride Shots inquiry from ${inquiry.name} (${inquiry.coverage})`;
  const content = clamp(
    [
      summary,
      `Email: ${inquiry.email}`,
      `Submitted: ${inquiry.submittedAt}`,
      "",
      "Details:",
      inquiry.details,
    ].join("\n"),
    1900,
  );

  const payload = {
    text: summary,
    content,
    embeds: [
      {
        title: "New Stride Shots Inquiry",
        color: 4458495,
        timestamp: inquiry.submittedAt,
        fields: [
          { name: "Name", value: clamp(inquiry.name, 256), inline: true },
          { name: "Coverage", value: clamp(inquiry.coverage, 256), inline: true },
          { name: "Email", value: clamp(inquiry.email, 256), inline: true },
          { name: "Details", value: clamp(inquiry.details, 1024), inline: false },
        ],
      },
    ],
    inquiry,
  };

  const headers = {
    "Content-Type": "application/json",
  };

  if (NOTIFY_WEBHOOK_BEARER) {
    headers.Authorization = `Bearer ${NOTIFY_WEBHOOK_BEARER}`;
  }

  try {
    const response = await fetch(NOTIFY_WEBHOOK_URL, {
      method: "POST",
      headers,
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(5000),
    });

    if (response.ok) {
      return { ok: true, channel: "webhook", skipped: false };
    }

    const text = await response.text().catch(() => "");
    return {
      ok: false,
      channel: "webhook",
      error: `HTTP ${response.status}${text ? ` (${clamp(text, 180)})` : ""}`,
    };
  } catch (error) {
    return {
      ok: false,
      channel: "webhook",
      error: `Request error: ${error?.message || "unknown"}`,
    };
  }
};

const sendInquiryEmailNotification = async (inquiry) => {
  const hasAnyEmailConfig = Boolean(RESEND_API_KEY || INQUIRY_EMAIL_TO || INQUIRY_EMAIL_FROM);
  if (!hasAnyEmailConfig) {
    return { ok: true, channel: "email", skipped: true };
  }

  if (!RESEND_API_KEY || !INQUIRY_EMAIL_TO || !INQUIRY_EMAIL_FROM) {
    return {
      ok: false,
      channel: "email",
      error: "Email channel is partially configured. Set RESEND_API_KEY, INQUIRY_EMAIL_FROM, and INQUIRY_EMAIL_TO.",
    };
  }

  if (typeof fetch !== "function") {
    return { ok: false, channel: "email", error: "Fetch is unavailable for email delivery." };
  }

  if (!validateEmail(extractEmailAddress(INQUIRY_EMAIL_FROM))) {
    return { ok: false, channel: "email", error: "INQUIRY_EMAIL_FROM is not a valid sender address." };
  }

  const recipients = parseEmailList(INQUIRY_EMAIL_TO)
    .map((entry) => extractEmailAddress(entry))
    .filter((entry) => validateEmail(entry));

  if (recipients.length === 0) {
    return { ok: false, channel: "email", error: "INQUIRY_EMAIL_TO has no valid recipient addresses." };
  }

  const subject = clamp(`New Stride Shots inquiry from ${inquiry.name} (${inquiry.coverage})`, 220);
  const text = clamp(
    [
      `Name: ${inquiry.name}`,
      `Email: ${inquiry.email}`,
      `Coverage: ${inquiry.coverage}`,
      `Submitted: ${inquiry.submittedAt}`,
      `Inquiry ID: ${inquiry.id}`,
      "",
      "Details:",
      inquiry.details,
    ].join("\n"),
    6000,
  );

  try {
    const response = await fetch(RESEND_API_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: INQUIRY_EMAIL_FROM,
        to: recipients,
        reply_to: inquiry.email,
        subject,
        text,
      }),
      signal: AbortSignal.timeout(5000),
    });

    if (response.ok) {
      return { ok: true, channel: "email", skipped: false };
    }

    const body = await response.text().catch(() => "");
    return {
      ok: false,
      channel: "email",
      error: `HTTP ${response.status}${body ? ` (${clamp(body, 180)})` : ""}`,
    };
  } catch (error) {
    return {
      ok: false,
      channel: "email",
      error: `Request error: ${error?.message || "unknown"}`,
    };
  }
};

const deliverInquiryNotificationChannels = async (inquiry) => {
  const results = await Promise.all([sendInquiryWebhookNotification(inquiry), sendInquiryEmailNotification(inquiry)]);
  const attemptedResults = results.filter((result) => !result.skipped);
  if (attemptedResults.length === 0) {
    return { ok: true, skipped: true, error: "" };
  }

  const failures = attemptedResults.filter((result) => !result.ok);
  if (failures.length === 0) {
    return { ok: true, skipped: false, error: "" };
  }

  const errorSummary = failures.map((failure) => `${failure.channel}: ${failure.error}`).join(" | ");
  return {
    ok: false,
    skipped: false,
    error: clamp(errorSummary, 1400),
  };
};

const enqueueInquiryNotification = async (inquiry) => {
  await ensureNotificationQueueReady();
  const entry = createNotificationQueueEntry(inquiry);
  notificationQueue.push(entry);
  await persistNotificationQueue();
  return entry;
};

const processNotificationQueue = async () => {
  if (notificationProcessorRunning) {
    return;
  }

  notificationProcessorRunning = true;

  try {
    await ensureNotificationQueueReady();
    if (notificationQueue.length === 0) {
      return;
    }

    let queueChanged = false;
    const now = Date.now();

    for (let index = 0; index < notificationQueue.length; index += 1) {
      const entry = notificationQueue[index];
      const dueAt = Date.parse(entry.nextAttemptAt || "");
      if (!Number.isFinite(dueAt) || dueAt > now) {
        continue;
      }

      entry.attemptCount = Math.max(0, Number.parseInt(String(entry.attemptCount || 0), 10) || 0) + 1;
      entry.lastAttemptAt = new Date().toISOString();
      entry.updatedAt = entry.lastAttemptAt;

      const delivery = await deliverInquiryNotificationChannels(entry.inquiry);
      if (delivery.ok) {
        notificationQueue.splice(index, 1);
        index -= 1;
        queueChanged = true;
        continue;
      }

      entry.lastError = clamp(delivery.error || "Unknown notification error.", 1000);

      if (entry.attemptCount >= NOTIFY_MAX_ATTEMPTS) {
        await appendLog(NOTIFICATION_DEAD_LETTER_FILE, {
          archivedAt: new Date().toISOString(),
          reason: "max-attempts-exceeded",
          ...entry,
        });
        notificationQueue.splice(index, 1);
        index -= 1;
        queueChanged = true;
        console.error(`Inquiry notification dropped after ${NOTIFY_MAX_ATTEMPTS} attempts: ${entry.lastError}`);
        continue;
      }

      const delayMs = getNotificationRetryDelayMs(entry.attemptCount);
      entry.nextAttemptAt = new Date(Date.now() + delayMs).toISOString();
      entry.updatedAt = new Date().toISOString();
      queueChanged = true;
      console.error(
        `Inquiry notification attempt ${entry.attemptCount}/${NOTIFY_MAX_ATTEMPTS} failed: ${entry.lastError}. Retrying in ${Math.ceil(
          delayMs / 1000,
        )}s.`,
      );
    }

    if (queueChanged) {
      await persistNotificationQueue();
    }
  } catch (error) {
    console.error("Notification queue processing error", error?.message || "unknown");
  } finally {
    notificationProcessorRunning = false;
  }
};

const startNotificationRetryWorker = async () => {
  await ensureNotificationQueueReady();

  if (notificationRetryTimer) {
    return;
  }

  notificationRetryTimer = setInterval(() => {
    void processNotificationQueue();
  }, NOTIFY_RETRY_INTERVAL_MS);

  if (typeof notificationRetryTimer.unref === "function") {
    notificationRetryTimer.unref();
  }

  if (notificationQueue.length > 0) {
    console.log(`Loaded ${notificationQueue.length} pending notification(s) from disk.`);
  }

  void processNotificationQueue();
};

const verifyTurnstileToken = async (token, remoteIp) => {
  if (!TURNSTILE_SECRET_KEY) {
    return { ok: true };
  }

  if (!token) {
    return { ok: false, error: "Spam check is required." };
  }

  if (typeof fetch !== "function") {
    return { ok: false, error: "Spam check is unavailable right now." };
  }

  try {
    const body = new URLSearchParams();
    body.set("secret", TURNSTILE_SECRET_KEY);
    body.set("response", token);
    if (remoteIp && remoteIp !== "unknown") {
      body.set("remoteip", remoteIp);
    }

    const response = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: body.toString(),
      signal: AbortSignal.timeout(5000),
    });

    if (!response.ok) {
      return { ok: false, error: "Spam check failed." };
    }

    const payload = await response.json().catch(() => ({}));
    if (payload.success !== true) {
      return { ok: false, error: "Spam check failed." };
    }

    return { ok: true };
  } catch {
    return { ok: false, error: "Spam check failed." };
  }
};

const handleRequest = async (request, response) => {
  if (!request.method) {
    respond(response, json(400, { ok: false, error: "Invalid request" }));
    return;
  }

  const url = parseRequestUrl(request);
  const pathname = url.pathname;

  if (request.method === "GET" && pathname === "/healthz") {
    respond(response, json(200, { ok: true, service: "strideshots-api" }));
    return;
  }

  if (request.method === "GET" && pathname === "/api/portfolio") {
    const payload = await getPortfolioPayload();
    respond(response, json(200, { ok: true, ...payload }));
    return;
  }

  if (request.method === "GET" && pathname === "/api/admin/inquiries") {
    const authCheck = isAdminAuthorized(request);
    if (!authCheck.ok) {
      respond(response, json(authCheck.statusCode, { ok: false, error: authCheck.reason }));
      return;
    }

    const limit = parseLimit(url.searchParams.get("limit"), 150);
    const items = await readNdjsonTail(INQUIRY_LOG_FILE, limit);
    respond(response, json(200, { ok: true, items, limit }));
    return;
  }

  if (request.method === "GET" && pathname === "/api/admin/events") {
    const authCheck = isAdminAuthorized(request);
    if (!authCheck.ok) {
      respond(response, json(authCheck.statusCode, { ok: false, error: authCheck.reason }));
      return;
    }

    const limit = parseLimit(url.searchParams.get("limit"), 200);
    const items = await readNdjsonTail(EVENT_LOG_FILE, limit);
    respond(response, json(200, { ok: true, items, limit }));
    return;
  }

  if (request.method === "POST" && pathname === "/api/inquiries") {
    const rateLimit = checkRateLimit(request, "inquiry", MAX_INQUIRY_PER_WINDOW);
    if (!rateLimit.ok) {
      const payload = json(429, { ok: false, error: "Too many requests. Please try again shortly." });
      payload.headers["Retry-After"] = String(rateLimit.retryAfterSec);
      respond(response, payload);
      return;
    }

    try {
      const payload = await parseBody(request);
      const normalized = normalizeInquiry(payload);

      if (normalized.error) {
        respond(response, json(422, { ok: false, error: normalized.error }));
        return;
      }

      const turnstileCheck = await verifyTurnstileToken(normalized.turnstileToken, getClientIp(request));
      if (!turnstileCheck.ok) {
        respond(response, json(422, { ok: false, error: turnstileCheck.error }));
        return;
      }

      await appendLog(INQUIRY_LOG_FILE, normalized.value);
      await enqueueInquiryNotification(normalized.value).catch((error) => {
        console.error("Unable to enqueue inquiry notification", error?.message || "unknown");
      });
      void processNotificationQueue();
      respond(response, json(201, { ok: true, inquiryId: normalized.value.id }));
      return;
    } catch (error) {
      const statusCode = error.statusCode || 500;
      respond(response, json(statusCode, { ok: false, error: "Unable to process inquiry." }));
      return;
    }
  }

  if (request.method === "POST" && pathname === "/api/events") {
    const rateLimit = checkRateLimit(request, "event", MAX_EVENT_PER_WINDOW);
    if (!rateLimit.ok) {
      const payload = json(429, { ok: false, error: "Too many events." });
      payload.headers["Retry-After"] = String(rateLimit.retryAfterSec);
      respond(response, payload);
      return;
    }

    try {
      const payload = await parseBody(request);
      const normalized = normalizeEvent(payload);

      if (normalized.error) {
        respond(response, json(422, { ok: false, error: normalized.error }));
        return;
      }

      await appendLog(EVENT_LOG_FILE, normalized.value);
      respond(response, json(202, { ok: true }));
      return;
    } catch (error) {
      const statusCode = error.statusCode || 500;
      respond(response, json(statusCode, { ok: false, error: "Unable to record event." }));
      return;
    }
  }

  respond(response, notFound());
};

const server = createServer((request, response) => {
  handleRequest(request, response).catch(() => {
    respond(response, json(500, { ok: false, error: "Unexpected server error." }));
  });
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`Stride Shots API listening on ${PORT}`);
  void startNotificationRetryWorker().catch((error) => {
    console.error("Unable to start notification retry worker", error?.message || "unknown");
  });
});
