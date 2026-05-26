import { getSiteContent } from "./data/portfolio.js";
import { createEventTracker } from "./components/analytics.js";
import { initHeroRotator } from "./components/hero.js";
import { createLightbox } from "./components/lightbox.js";
import { initPortfolio } from "./components/portfolio.js?v=2026.03.30.7";
import {
  initHeader,
  initHeroDrift,
  initInquiryForm,
  initInteractiveTilt,
  initMagneticHover,
  initMobileNav,
  initPointerAura,
  initRevealObserver,
} from "./components/interactions.js";

const HOME_RECENT_WORK_LIMIT = 6;
const FILE_DATE_PREFIX = "file date:";
const IMAGE_PLACEHOLDER_PARENT_SELECTOR =
  ".hero-slide, .home-gallery-card, .portfolio-card, .portfolio-folder-card, .media-card, .instagram-card, .lightbox-figure";

const markImagePlaceholder = (image) => {
  if (!(image instanceof HTMLImageElement)) {
    return;
  }

  image.classList.add("is-placeholder-image");
  image.closest(IMAGE_PLACEHOLDER_PARENT_SELECTOR)?.classList.add("is-image-placeholder");
};

const clearImagePlaceholder = (image) => {
  if (!(image instanceof HTMLImageElement)) {
    return;
  }

  image.classList.remove("is-placeholder-image");
  image.closest(IMAGE_PLACEHOLDER_PARENT_SELECTOR)?.classList.remove("is-image-placeholder");
};

const syncImagePlaceholder = (image) => {
  if (!(image instanceof HTMLImageElement) || !image.complete) {
    return;
  }

  if (image.naturalWidth > 0) {
    clearImagePlaceholder(image);
    return;
  }

  markImagePlaceholder(image);
};

const watchImagePlaceholder = (image) => {
  if (!(image instanceof HTMLImageElement) || image.dataset.placeholderWatched === "true") {
    return;
  }

  image.dataset.placeholderWatched = "true";
  image.addEventListener("error", () => markImagePlaceholder(image), { once: true });
  image.addEventListener("load", () => clearImagePlaceholder(image), { once: true });
  window.requestAnimationFrame(() => syncImagePlaceholder(image));
};

const initImagePlaceholders = () => {
  document.addEventListener(
    "error",
    (event) => {
      markImagePlaceholder(event.target);
    },
    true,
  );

  document.addEventListener(
    "load",
    (event) => {
      clearImagePlaceholder(event.target);
    },
    true,
  );

  document.querySelectorAll("img").forEach(watchImagePlaceholder);

  const observer = new MutationObserver((mutations) => {
    mutations.forEach((mutation) => {
      mutation.addedNodes.forEach((node) => {
        if (node instanceof HTMLImageElement) {
          watchImagePlaceholder(node);
          return;
        }

        if (node instanceof HTMLElement) {
          node.querySelectorAll("img").forEach(watchImagePlaceholder);
        }
      });
    });
  });
  observer.observe(document.documentElement, { childList: true, subtree: true });
};

const resolveAnalyticsSource = () => {
  const path = window.location.pathname.replace(/\/+$/, "");
  if (!path || path === "/" || path === "/index.html") {
    return "strideshots-home";
  }

  return `strideshots-${path
    .replace(/^\//, "")
    .replace(/\.html$/, "")
    .replace(/\//g, "-")}`;
};

const parseDateMs = (value) => {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }

  const raw = String(value || "").trim();
  if (!raw) {
    return Number.NaN;
  }

  const parsed = Date.parse(raw);
  return Number.isFinite(parsed) ? parsed : Number.NaN;
};

const readItemDateMs = (item) => {
  const candidates = [
    item?.fileDateMs,
    item?.metadata?.fileDateMs,
    item?.fileDate,
    item?.metadata?.fileDate,
    item?.location,
  ];

  for (const candidate of candidates) {
    const parsed = parseDateMs(candidate);
    if (Number.isFinite(parsed)) {
      return parsed;
    }
  }

  const description = String(item?.description || "").trim();
  if (description.toLowerCase().startsWith(FILE_DATE_PREFIX)) {
    const parsed = parseDateMs(description.slice(FILE_DATE_PREFIX.length).trim());
    if (Number.isFinite(parsed)) {
      return parsed;
    }
  }

  return Number.NaN;
};

const isGraphicItem = (item) => {
  const category = String(item?.category || "").trim();
  if (category && /graphic/i.test(category)) {
    return true;
  }

  const tags = Array.isArray(item?.tags) ? item.tags : [];
  return tags.some((tag) => /graphic/i.test(String(tag)));
};

const selectHomeRecentItems = (items, limit = HOME_RECENT_WORK_LIMIT) =>
  (items || [])
    .filter((item) => item && item.image && (item.image.cardSrc || item.image.src))
    .filter((item) => !isGraphicItem(item))
    .map((item, index) => ({
      item,
      index,
      dateMs: readItemDateMs(item),
    }))
    .sort((a, b) => {
      const aHasDate = Number.isFinite(a.dateMs);
      const bHasDate = Number.isFinite(b.dateMs);
      if (aHasDate && bHasDate && a.dateMs !== b.dateMs) {
        return b.dateMs - a.dateMs;
      }
      if (aHasDate !== bHasDate) {
        return bHasDate ? 1 : -1;
      }
      return a.index - b.index;
    })
    .slice(0, limit)
    .map((entry) => entry.item);

const initPage = async () => {
  initImagePlaceholders();
  const revealController = initRevealObserver();
  const siteContent = await getSiteContent();
  const {
    heroSlides,
    portfolioItems,
    instagramItems,
    inquiryEmail,
    inquiryApiEndpoint,
    analyticsEndpoint,
    analyticsEnabled,
    instagramUrl,
    instagramHandle,
    galleriesUrl,
    turnstileSiteKey,
    portfolioCategoryOrder,
    portfolioDataSource,
    portfolioFetchState,
  } = siteContent;

  const header = document.querySelector("#site-header");
  const heroSection = document.querySelector(".hero");
  const navToggle = document.querySelector("#nav-toggle");
  const navLinks = document.querySelector("#nav-links");
  const heroMedia = document.querySelector("#hero-media");
  const heroIndicators = document.querySelector("#hero-indicators");
  const portfolioGrid = document.querySelector("#portfolio-grid");
  const portfolioFilters = document.querySelector("#portfolio-filters");
  const portfolioStatus = document.querySelector("#portfolio-status");
  const portfolioCountElement = document.querySelector("[data-portfolio-count]");
  const portfolioTotalElement = document.querySelector("[data-portfolio-total]");
  const homeGalleryGrid = document.querySelector("#home-gallery-grid");
  const instagramGrid = document.querySelector("#instagram-grid");
  const inquiryForm = document.querySelector("#inquiry-form");
  const lightboxElement = document.querySelector("#lightbox");
  const footerYear = document.querySelector("#copyright-year");
  const instagramHandleLinks = document.querySelectorAll("[data-instagram-handle]");
  const instagramLinks = document.querySelectorAll("[data-instagram-link]");
  const galleryLinks = document.querySelectorAll("[data-gallery-link]");
  const contactEmailLinks = document.querySelectorAll("[data-contact-email-link]");
  const trackableElements = document.querySelectorAll("[data-track-event]");

  const tracker = createEventTracker({
    enabled: analyticsEnabled,
    endpoint: analyticsEndpoint,
    source: resolveAnalyticsSource(),
  });

  const lightbox = createLightbox({
    items: portfolioItems,
    element: lightboxElement,
  });

  const openLightboxTracked = (itemIndex, source) => {
    if (!Number.isInteger(itemIndex) || itemIndex < 0 || itemIndex >= portfolioItems.length) {
      return;
    }

    const item = portfolioItems[itemIndex];
    tracker.track("lightbox_open", {
      source,
      itemId: item?.id || "",
      category: item?.category || "",
    });
    lightbox.open(itemIndex);
  };

  const renderInstagramPreview = () => {
    if (!instagramGrid) {
      return [];
    }

    instagramGrid.innerHTML = "";

    const cards = instagramItems.map((item, index) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "instagram-card";
      button.dataset.label = item.category;
      button.dataset.reveal = "up";
      button.style.transitionDelay = `${index * 50}ms`;
      button.setAttribute("aria-label", `Open ${item.title} from the social preview`);

      const image = document.createElement("img");
      image.src = item.image.cardSrc || item.image.src;
      image.srcset = item.image.cardSrcSet || item.image.srcSet;
      image.sizes = item.image.cardSizes || "(max-width: 640px) 100vw, (max-width: 1080px) 50vw, 25vw";
      image.alt = item.alt;
      image.loading = "lazy";
      image.decoding = "async";
      image.style.objectPosition = item.image.position;
      image.style.objectFit = item.image.fit || "cover";

      button.append(image);
      button.addEventListener("click", () => {
        const itemIndex = portfolioItems.findIndex((entry) => entry.id === item.id);
        openLightboxTracked(itemIndex, "instagram-preview");
      });

      instagramGrid.append(button);
      return button;
    });

    return cards;
  };

  const renderHomeRecentWork = () => {
    if (!homeGalleryGrid) {
      return;
    }

    homeGalleryGrid.innerHTML = "";

    const recentItems = selectHomeRecentItems(portfolioItems, HOME_RECENT_WORK_LIMIT);
    recentItems.forEach((item) => {
      const card = document.createElement("a");
      card.className = "home-gallery-card";
      card.setAttribute("href", "/portfolio.html");
      card.dataset.reveal = "up";
      card.setAttribute("aria-label", `Open ${item.title || "portfolio photo"} on the portfolio page`);

      const image = document.createElement("img");
      image.src = item.image.cardSrc || item.image.src;
      if (item.image.cardSrcSet || item.image.srcSet) {
        image.srcset = item.image.cardSrcSet || item.image.srcSet;
      }
      image.sizes = item.image.cardSizes || "(max-width: 640px) 100vw, (max-width: 1080px) 50vw, 33vw";
      image.alt = item.alt || item.title || "Recent race-day work photo";
      image.loading = "lazy";
      image.decoding = "async";
      image.style.objectPosition = item.image.position || "50% 50%";
      image.style.objectFit = item.image.fit || "cover";

      card.append(image);
      homeGalleryGrid.append(card);
    });
  };

  const applyBrandLinks = () => {
    instagramLinks.forEach((link) => {
      link.setAttribute("href", instagramUrl);
    });

    galleryLinks.forEach((link) => {
      link.setAttribute("href", galleriesUrl);
    });

    instagramHandleLinks.forEach((link) => {
      link.textContent = instagramHandle;
    });

    contactEmailLinks.forEach((link) => {
      link.setAttribute("href", `mailto:${inquiryEmail}`);
      link.textContent = inquiryEmail;
    });
  };

  initHeader(header);
  initMobileNav({ toggle: navToggle, menu: navLinks });
  initPointerAura();
  initHeroDrift(heroSection);
  initMagneticHover(document.querySelectorAll(".button, .text-link"));
  initInteractiveTilt(document.querySelectorAll(".service-card, .about-card, .testimonial-card, .proof-card"));
  tracker.bindClickTracking(trackableElements);
  applyBrandLinks();
  renderHomeRecentWork();

  initHeroRotator({
    container: heroMedia,
    indicatorContainer: heroIndicators,
    slides: heroSlides,
  });

  initPortfolio({
    items: portfolioItems,
    filterOrder: portfolioCategoryOrder,
    gridElement: portfolioGrid,
    filtersElement: portfolioFilters,
    statusElement: portfolioStatus,
    openLightbox: (index) => openLightboxTracked(index, "portfolio-grid"),
    onFilterChange: ({ filter, itemCount, visibleItemCount }) => {
      tracker.track("portfolio_filter_changed", { filter, itemCount, visibleItemCount });
    },
    onLoadMore: ({ filter, addedCount, visibleItemCount, itemCount }) => {
      tracker.track("portfolio_load_more", {
        filter,
        addedCount,
        visibleItemCount,
        itemCount,
      });
    },
    onViewChange: ({ view }) => {
      tracker.track("portfolio_view_changed", {
        view,
      });
    },
    onVisibleCountChange: ({ visibleItemCount, itemCount }) => {
      if (portfolioCountElement) {
        portfolioCountElement.textContent = String(visibleItemCount);
      }
      if (portfolioTotalElement) {
        portfolioTotalElement.textContent = String(itemCount);
      }
    },
    portfolioDataSource,
    portfolioFetchState,
    initialVisibleItems: window.matchMedia("(max-width: 640px)").matches ? 8 : 12,
    loadMoreStep: window.matchMedia("(max-width: 640px)").matches ? 8 : 12,
    onRendered: (cards) => {
      revealController.observe(cards);
    },
  });

  const instagramCards = renderInstagramPreview();
  initInteractiveTilt(instagramCards);
  revealController.observe([...document.querySelectorAll("[data-reveal]"), ...instagramCards]);

  initInquiryForm(inquiryForm, {
    endpoint: inquiryApiEndpoint,
    turnstileSiteKey,
    tracker,
  });

  if (footerYear) {
    footerYear.textContent = String(new Date().getFullYear());
  }

};

void initPage();
