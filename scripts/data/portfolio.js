import { siteContent as rawSiteContent } from "../../content/site-content.js";

const DEFAULT_IMAGE_POSITION = "50% 50%";
const DEFAULT_PORTFOLIO_SIZES = "(max-width: 640px) 100vw, (max-width: 900px) 50vw, 33vw";
const DEFAULT_HERO_SIZES = "100vw";
const DEFAULT_PORTFOLIO_API_ENDPOINT = "/api/portfolio";
const ABSOLUTE_URL_PATTERN = /^(?:[a-z]+:)?\/\//i;

const buildUnsplashUrl = (id, width, quality = 82) =>
  `https://images.unsplash.com/${id}?auto=format&fit=crop&fm=webp&q=${quality}&w=${width}`;

const parseSrcSetCandidates = (srcSet) =>
  String(srcSet || "")
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const segments = part.split(/\s+/);
      if (segments.length < 2) {
        return {
          url: segments[0] || "",
          width: Number.NaN,
        };
      }

      const descriptor = segments[segments.length - 1];
      const widthMatch = descriptor.match(/^(\d+)w$/);
      return {
        url: segments.slice(0, -1).join(" "),
        width: widthMatch ? Number.parseInt(widthMatch[1], 10) : Number.NaN,
      };
    })
    .filter((entry) => Boolean(entry.url));

const pickSrcSetUrl = (srcSet, mode = "smallest") => {
  const candidates = parseSrcSetCandidates(srcSet);
  if (candidates.length === 0) {
    return "";
  }

  const withWidths = candidates.filter((entry) => Number.isFinite(entry.width));
  if (withWidths.length > 0) {
    const selected = withWidths.reduce((current, entry) => {
      if (!Number.isFinite(current.width)) {
        return entry;
      }
      if (mode === "largest") {
        return entry.width > current.width ? entry : current;
      }
      return entry.width < current.width ? entry : current;
    });
    return selected.url;
  }

  return mode === "largest" ? candidates[candidates.length - 1].url : candidates[0].url;
};

const resolveUnsplashImage = ({ id, position }, sizes) => {
  const cardSrcSet = [360, 540, 720, 900].map((width) => `${buildUnsplashUrl(id, width, 78)} ${width}w`).join(", ");
  const fullSrcSet = [1200, 1600, 2200].map((width) => `${buildUnsplashUrl(id, width, 90)} ${width}w`).join(", ");

  return {
    src: buildUnsplashUrl(id, 1200),
    srcSet: fullSrcSet,
    cardSrc: buildUnsplashUrl(id, 720, 78),
    cardSrcSet,
    cardSizes: sizes,
    full: buildUnsplashUrl(id, 2200, 90),
    fullSrcSet,
    position: position || DEFAULT_IMAGE_POSITION,
    fit: "cover",
    sizes,
  };
};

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

const resolveLocalImage = (
  {
    src,
    srcSet,
    full,
    fullSrcSet,
    thumb,
    thumbSrc,
    thumbSrcSet,
    thumbSizes,
    cardSizes,
    position,
    sizes,
    fit,
  },
  fallbackSizes,
  baseUrl,
) => {
  const resolvedSrc = withBaseUrl(src, baseUrl);
  const resolvedSrcSet = withBaseUrlForSrcSet(srcSet || "", baseUrl);
  const resolvedFull = withBaseUrl(full || src, baseUrl);
  const resolvedFullSrcSet = withBaseUrlForSrcSet(fullSrcSet || "", baseUrl);
  const resolvedThumbSrc = withBaseUrl(thumbSrc || thumb, baseUrl);
  const resolvedThumbSrcSet = withBaseUrlForSrcSet(thumbSrcSet || "", baseUrl);
  const resolvedCardSrcSet = resolvedThumbSrcSet || resolvedSrcSet;
  const resolvedCardSrc =
    resolvedThumbSrc ||
    pickSrcSetUrl(resolvedCardSrcSet, "smallest") ||
    resolvedSrc ||
    resolvedFull ||
    pickSrcSetUrl(resolvedFullSrcSet, "smallest");
  const resolvedLightboxSrcSet = resolvedFullSrcSet || resolvedSrcSet;
  const resolvedLightboxSrc =
    resolvedFull || pickSrcSetUrl(resolvedLightboxSrcSet, "largest") || resolvedCardSrc || resolvedSrc;

  return {
    src: resolvedSrc || resolvedCardSrc,
    srcSet: resolvedSrcSet,
    cardSrc: resolvedCardSrc,
    cardSrcSet: resolvedCardSrcSet,
    cardSizes: thumbSizes || cardSizes || sizes || fallbackSizes,
    full: resolvedLightboxSrc,
    fullSrcSet: resolvedLightboxSrcSet,
    position: position || DEFAULT_IMAGE_POSITION,
    fit: fit || "cover",
    sizes: sizes || fallbackSizes,
  };
};

const resolveImageAsset = (imageConfig, fallbackSizes, baseUrl) => {
  if (!imageConfig || typeof imageConfig !== "object") {
    return {
      src: "",
      srcSet: "",
      cardSrc: "",
      cardSrcSet: "",
      cardSizes: fallbackSizes,
      full: "",
      fullSrcSet: "",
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
  if (!endpoint) {
    return {
      ok: false,
      state: "disabled",
      payload: null,
    };
  }

  if (typeof fetch !== "function") {
    return {
      ok: false,
      state: "unsupported",
      payload: null,
    };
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
      return {
        ok: false,
        state: response.status === 404 || response.status === 405 ? "not-found" : "http-error",
        payload: null,
      };
    }

    const payload = await response.json().catch(() => null);
    if (!payload || payload.ok !== true || !Array.isArray(payload.items)) {
      return {
        ok: false,
        state: "invalid-payload",
        payload: null,
      };
    }

    if (payload.items.length === 0) {
      return {
        ok: false,
        state: "empty",
        payload,
      };
    }

    return {
      ok: true,
      state: "success",
      payload,
    };
  } catch {
    return {
      ok: false,
      state: "network-error",
      payload: null,
    };
  }
};

export const getSiteContent = async () => {
  const imageCdnBaseUrl = String(rawSiteContent.imageCdnBaseUrl || "").trim();
  const fallbackPortfolioItems = normalizePortfolioItems(rawSiteContent.portfolioItems, imageCdnBaseUrl);
  const instagramUrl = rawSiteContent.instagramUrl || "https://ig.strideshots.com";
  const galleriesUrl = rawSiteContent.galleriesUrl || "https://gallery.strideshots.com";
  const portfolioApiEndpoint = rawSiteContent.portfolioApiEndpoint || DEFAULT_PORTFOLIO_API_ENDPOINT;

  const autoPortfolioResponse = await fetchAutoPortfolio(portfolioApiEndpoint);
  const autoPortfolioPayload = autoPortfolioResponse.payload;
  const hasAutoPortfolio = Boolean(autoPortfolioResponse.ok && autoPortfolioPayload?.items?.length);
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
    portfolioDataSource: hasAutoPortfolio ? "auto" : "fallback",
    portfolioFetchState: hasAutoPortfolio ? "success" : autoPortfolioResponse.state,
    heroSlides: normalizeHeroSlides(rawSiteContent.heroSlides, imageCdnBaseUrl),
    portfolioItems,
    instagramItems: buildInstagramItems(portfolioItems, rawSiteContent.instagramItemIds),
  };
};
