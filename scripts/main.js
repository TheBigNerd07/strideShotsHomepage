import { getSiteContent } from "./data/portfolio.js";
import { createEventTracker } from "./components/analytics.js";
import { initHeroRotator } from "./components/hero.js";
import { createLightbox } from "./components/lightbox.js";
import { initPortfolio } from "./components/portfolio.js";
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

const initPage = async () => {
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
  } = siteContent;

  const header = document.querySelector("#site-header");
  const heroSection = document.querySelector(".hero");
  const navToggle = document.querySelector("#nav-toggle");
  const navLinks = document.querySelector("#nav-links");
  const heroMedia = document.querySelector("#hero-media");
  const heroIndicators = document.querySelector("#hero-indicators");
  const portfolioGrid = document.querySelector("#portfolio-grid");
  const portfolioFilters = document.querySelector("#portfolio-filters");
  const portfolioCountElement = document.querySelector("[data-portfolio-count]");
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
      image.src = item.image.src;
      image.srcset = item.image.srcSet;
      image.sizes = "(max-width: 640px) 100vw, (max-width: 1080px) 50vw, 25vw";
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
    openLightbox: (index) => openLightboxTracked(index, "portfolio-grid"),
    onFilterChange: ({ filter, itemCount }) => {
      tracker.track("portfolio_filter_changed", { filter, itemCount });
    },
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

  if (portfolioCountElement) {
    portfolioCountElement.textContent = String(portfolioItems.length);
  }
};

void initPage();
