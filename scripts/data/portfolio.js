import { siteContent as rawSiteContent } from "../../content/site-content.js";

const DEFAULT_IMAGE_POSITION = "50% 50%";
const DEFAULT_PORTFOLIO_SIZES = "(max-width: 640px) 100vw, (max-width: 900px) 50vw, 33vw";
const DEFAULT_HERO_SIZES = "100vw";
const DEFAULT_PORTFOLIO_API_ENDPOINT = "/api/portfolio";
const ABSOLUTE_URL_PATTERN = /^(?:[a-z]+:)?\/\//i;

const buildUnsplashUrl = (id, width, quality = 82) =>
  `https://images.unsplash.com/${id}?auto=format&fit=crop&fm=webp&q=${quality}&w=${width}`;

const resolveUnsplashImage = ({ id, position }, sizes) => ({
  src: buildUnsplashUrl(id, 1200),
  srcSet: [480, 900, 1400, 1800].map((width) => `${buildUnsplashUrl(id, width)} ${width}w`).join(", "),
  full: buildUnsplashUrl(id, 2200, 90),
  position: position || DEFAULT_IMAGE_POSITION,
  fit: "cover",
  sizes,
});

const withBaseUrl = (url, baseUrl) => {
  if (!url) {
    return "";
  }

  if (!baseUrl || ABSOLUTE_URL_PATTERN.test(url) || url.startsWith("data:")) {
    return url;
  }

  const normalizedBase = baseUrl.endsWith("/") ? baseUrl.slice(0, -1) : baseUrl;
  const normalizedPath = url.startsWith("/") ? url.slice(1) : url;
  return `${normalizedBase}/${normalizedPath}`;
};

const withBaseUrlForSrcSet = (srcSet, baseUrl) => {
  if (!srcSet) {
    return "";
  }

  return srcSet
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const segments = part.split(/\s+/);
      if (segments.length === 1) {
        return withBaseUrl(part, baseUrl);
      }

      const descriptor = segments[segments.length - 1];
      const candidateUrl = segments.slice(0, -1).join(" ");
      if (/^\d+(?:w|x)$/.test(descriptor)) {
        return `${withBaseUrl(candidateUrl, baseUrl)} ${descriptor}`;
      }

      return withBaseUrl(part, baseUrl);
    })
    .join(", ");
};

const resolveLocalImage = ({ src, srcSet, full, position, sizes, fit }, fallbackSizes, baseUrl) => ({
  src: withBaseUrl(src, baseUrl),
  srcSet: withBaseUrlForSrcSet(srcSet || "", baseUrl),
  full: withBaseUrl(full || src, baseUrl),
  position: position || DEFAULT_IMAGE_POSITION,
  fit: fit || "cover",
  sizes: sizes || fallbackSizes,
});

const resolveImageAsset = (imageConfig, fallbackSizes, baseUrl) => {
  if (!imageConfig || typeof imageConfig !== "object") {
    return {
      src: "",
      srcSet: "",
      full: "",
      position: DEFAULT_IMAGE_POSITION,
      fit: "cover",
      sizes: fallbackSizes,
    };
  }

  if (imageConfig.type === "local") {
    return resolveLocalImage(imageConfig, fallbackSizes, baseUrl);
  }

  if (imageConfig.type === "unsplash" && imageConfig.id) {
    return resolveUnsplashImage(imageConfig, fallbackSizes);
  }

  return resolveLocalImage(imageConfig, fallbackSizes, baseUrl);
};

const normalizeHeroSlides = (slides, baseUrl) =>
  (slides || []).map((slide) => ({
    ...slide,
    image: resolveImageAsset(slide.image, DEFAULT_HERO_SIZES, baseUrl),
  }));

const normalizePortfolioItems = (items, baseUrl) =>
  (items || []).map((item) => ({
    ...item,
    tags: item.tags || [item.category].filter(Boolean),
    image: resolveImageAsset(item.image, DEFAULT_PORTFOLIO_SIZES, baseUrl),
  }));

const normalizeCategoryOrder = (categoryOrder, portfolioItems) => {
  const available = [...new Set(portfolioItems.flatMap((item) => item.tags || []))];
  const baseOrder = (categoryOrder || []).filter((tag) => available.includes(tag));
  const extras = available.filter((tag) => !baseOrder.includes(tag));
  return [...baseOrder, ...extras];
};

const buildInstagramItems = (portfolioItems, instagramItemIds) => {
  if (!instagramItemIds || instagramItemIds.length === 0) {
    return portfolioItems.slice(0, 4);
  }

  const byId = new Map(portfolioItems.map((item) => [item.id, item]));
  return instagramItemIds.map((id) => byId.get(id)).filter(Boolean);
};

const deriveInstagramHandle = (instagramUrl) => {
  try {
    const parsed = new URL(instagramUrl);
    const handle = parsed.pathname.replace(/\//g, "").trim();
    return handle ? `@${handle}` : "@stride.shots";
  } catch {
    return "@stride.shots";
  }
};

const fetchAutoPortfolio = async (endpoint) => {
  if (typeof fetch !== "function") {
    return null;
  }

  try {
    const response = await fetch(endpoint, {
      method: "GET",
      headers: {
        Accept: "application/json",
      },
      cache: "no-store",
    });

    if (!response.ok) {
      return null;
    }

    const payload = await response.json().catch(() => null);
    if (!payload || payload.ok !== true || !Array.isArray(payload.items)) {
      return null;
    }

    return payload;
  } catch {
    return null;
  }
};

export const getSiteContent = async () => {
  const imageCdnBaseUrl = String(rawSiteContent.imageCdnBaseUrl || "").trim();
  const fallbackPortfolioItems = normalizePortfolioItems(rawSiteContent.portfolioItems, imageCdnBaseUrl);
  const instagramUrl = rawSiteContent.instagramUrl || "https://ig.strideshots.com";
  const galleriesUrl = rawSiteContent.galleriesUrl || "https://gallery.strideshots.com";
  const portfolioApiEndpoint = rawSiteContent.portfolioApiEndpoint || DEFAULT_PORTFOLIO_API_ENDPOINT;

  const autoPortfolioPayload = await fetchAutoPortfolio(portfolioApiEndpoint);
  const hasAutoPortfolio = Boolean(autoPortfolioPayload?.items?.length);
  const portfolioItems = hasAutoPortfolio
    ? normalizePortfolioItems(autoPortfolioPayload.items, imageCdnBaseUrl)
    : fallbackPortfolioItems;
  const categorySeed = hasAutoPortfolio
    ? autoPortfolioPayload.categoryOrder || rawSiteContent.portfolioCategoryOrder
    : rawSiteContent.portfolioCategoryOrder;
  const portfolioCategoryOrder = normalizeCategoryOrder(categorySeed, portfolioItems);

  return {
    inquiryEmail: rawSiteContent.inquiryEmail || "logan@strideshots.com",
    inquiryApiEndpoint: rawSiteContent.inquiryApiEndpoint || "/api/inquiries",
    analyticsEndpoint: rawSiteContent.analyticsEndpoint || "/api/events",
    analyticsEnabled: rawSiteContent.analyticsEnabled !== false,
    imageCdnBaseUrl,
    instagramUrl,
    instagramHandle: rawSiteContent.instagramHandle || deriveInstagramHandle(instagramUrl),
    galleriesUrl,
    turnstileSiteKey: String(rawSiteContent.turnstileSiteKey || "").trim(),
    portfolioCategoryOrder,
    heroSlides: normalizeHeroSlides(rawSiteContent.heroSlides, imageCdnBaseUrl),
    portfolioItems,
    instagramItems: buildInstagramItems(portfolioItems, rawSiteContent.instagramItemIds),
  };
};
