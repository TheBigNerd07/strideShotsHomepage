const FILTER_QUERY_PARAM = "category";
const VIEW_QUERY_PARAM = "view";
const VIEW_MODE_CARDS = "cards";
const VIEW_MODE_SHEET = "sheet";

const getOrderedFilters = (items, filterOrder = []) => {
  const itemTags = [...new Set(items.flatMap((item) => item.tags))];
  const ordered = filterOrder.filter((tag) => itemTags.includes(tag));
  const extras = itemTags.filter((tag) => !ordered.includes(tag));
  return ["All", ...ordered, ...extras];
};

const DEFAULT_INITIAL_VISIBLE_ITEMS = 12;
const DEFAULT_LOAD_MORE_STEP = 12;

const getInitialFilterFromUrl = (filters) => {
  if (typeof window === "undefined") {
    return "All";
  }

  const raw = new URLSearchParams(window.location.search).get(FILTER_QUERY_PARAM);
  if (!raw) {
    return "All";
  }

  const exact = filters.find((entry) => entry === raw);
  if (exact) {
    return exact;
  }

  const normalized = raw.trim().toLowerCase();
  const fuzzy = filters.find((entry) => entry.toLowerCase() === normalized);
  return fuzzy || "All";
};

const getInitialViewFromUrl = () => {
  if (typeof window === "undefined") {
    return VIEW_MODE_CARDS;
  }

  const raw = new URLSearchParams(window.location.search).get(VIEW_QUERY_PARAM);
  if (!raw) {
    return VIEW_MODE_CARDS;
  }

  const normalized = raw.trim().toLowerCase();
  return normalized === VIEW_MODE_SHEET ? VIEW_MODE_SHEET : VIEW_MODE_CARDS;
};

const syncStateToUrl = ({ filter, view }) => {
  if (typeof window === "undefined") {
    return;
  }

  const url = new URL(window.location.href);
  if (filter === "All") {
    url.searchParams.delete(FILTER_QUERY_PARAM);
  } else {
    url.searchParams.set(FILTER_QUERY_PARAM, filter);
  }

  if (view === VIEW_MODE_SHEET) {
    url.searchParams.set(VIEW_QUERY_PARAM, VIEW_MODE_SHEET);
  } else {
    url.searchParams.delete(VIEW_QUERY_PARAM);
  }

  const nextLocation = `${url.pathname}${url.search}${url.hash}`;
  window.history.replaceState(window.history.state, "", nextLocation);
};

const createCard = (item, lightboxIndex, revealIndex, openLightbox) => {
  const card = document.createElement("button");
  card.type = "button";
  card.className = `portfolio-card ${item.layout}`;
  if (item.image?.fit === "contain") {
    card.classList.add("portfolio-card-contain");
  }
  card.setAttribute("aria-label", `Open ${item.title} in gallery view`);
  card.dataset.reveal = "up";
  card.style.transitionDelay = `${Math.min(revealIndex * 40, 220)}ms`;

  const media = document.createElement("div");
  media.className = "portfolio-card-media";

  const image = document.createElement("img");
  image.className = "portfolio-card-image";
  image.src = item.image.cardSrc || item.image.src;

  if (item.image.cardSrcSet || item.image.srcSet) {
    image.srcset = item.image.cardSrcSet || item.image.srcSet;
  }

  if (item.image.cardSizes || item.image.sizes) {
    image.sizes = item.image.cardSizes || item.image.sizes;
  }

  image.alt = item.alt;
  image.loading = "lazy";
  image.decoding = "async";
  image.fetchPriority = revealIndex < 4 ? "high" : "low";
  image.style.objectPosition = item.image.position;
  image.style.objectFit = "contain";

  let hasLoaded = false;
  const markLoaded = () => {
    if (hasLoaded) {
      return;
    }
    hasLoaded = true;
    card.classList.add("is-loaded");
    image.classList.add("is-loaded");
  };

  image.addEventListener("load", markLoaded, { once: true });
  image.addEventListener("error", markLoaded, { once: true });
  if (image.complete) {
    if (typeof window !== "undefined" && typeof window.requestAnimationFrame === "function") {
      window.requestAnimationFrame(markLoaded);
    } else {
      setTimeout(markLoaded, 0);
    }
  }

  const contactIndex = document.createElement("span");
  contactIndex.className = "portfolio-contact-index";
  contactIndex.textContent = String(lightboxIndex + 1).padStart(3, "0");

  media.append(image, contactIndex);

  const content = document.createElement("div");
  content.className = "portfolio-card-content";
  const detailText = item.location || item.description || "";
  const detailMarkup = detailText ? `<p>${detailText}</p>` : "";
  content.innerHTML = `
    <span class="portfolio-card-kicker">${item.category}</span>
    <h3>${item.title}</h3>
    ${detailMarkup}
  `;

  card.append(media, content);
  card.addEventListener("click", () => openLightbox(lightboxIndex));
  return card;
};

export const initPortfolio = ({
  items,
  filterOrder = [],
  gridElement,
  filtersElement,
  statusElement = null,
  openLightbox,
  onRendered,
  onFilterChange,
  onVisibleCountChange,
  onLoadMore,
  onViewChange,
  portfolioDataSource = "fallback",
  portfolioFetchState = "success",
  initialVisibleItems = DEFAULT_INITIAL_VISIBLE_ITEMS,
  loadMoreStep = DEFAULT_LOAD_MORE_STEP,
}) => {
  if (!gridElement || !filtersElement) {
    return;
  }

  const safeInitialVisibleItems = Math.max(1, Number(initialVisibleItems) || DEFAULT_INITIAL_VISIBLE_ITEMS);
  const safeLoadMoreStep = Math.max(1, Number(loadMoreStep) || DEFAULT_LOAD_MORE_STEP);
  const filters = getOrderedFilters(items, filterOrder);
  const itemIndexById = new Map(items.map((item, index) => [item.id, index]));
  let currentFilter = getInitialFilterFromUrl(filters);
  let currentView = getInitialViewFromUrl();
  let filteredItems = items;
  let visibleItemCount = 0;

  const viewControls = document.createElement("div");
  viewControls.className = "portfolio-view-controls";

  const cardViewButton = document.createElement("button");
  cardViewButton.type = "button";
  cardViewButton.className = "portfolio-view-button";
  cardViewButton.textContent = "Cards";
  cardViewButton.dataset.viewMode = VIEW_MODE_CARDS;

  const sheetViewButton = document.createElement("button");
  sheetViewButton.type = "button";
  sheetViewButton.className = "portfolio-view-button";
  sheetViewButton.textContent = "Contact Sheet";
  sheetViewButton.dataset.viewMode = VIEW_MODE_SHEET;

  viewControls.append(cardViewButton, sheetViewButton);
  filtersElement.insertAdjacentElement("afterend", viewControls);

  const loadMoreControls = document.createElement("div");
  loadMoreControls.className = "portfolio-grid-controls";
  loadMoreControls.hidden = true;

  const loadMoreButton = document.createElement("button");
  loadMoreButton.type = "button";
  loadMoreButton.className = "button button-outline portfolio-load-more";
  loadMoreButton.textContent = "Load more photos";

  loadMoreControls.append(loadMoreButton);
  gridElement.insertAdjacentElement("afterend", loadMoreControls);

  const applyViewMode = () => {
    gridElement.classList.toggle("is-contact-sheet", currentView === VIEW_MODE_SHEET);
  };

  const renderViewControls = () => {
    [cardViewButton, sheetViewButton].forEach((button) => {
      const isActive = button.dataset.viewMode === currentView;
      button.classList.toggle("is-active", isActive);
      button.setAttribute("aria-pressed", isActive ? "true" : "false");
    });
  };

  const setStatus = (variant, message) => {
    if (!statusElement) {
      return;
    }

    if (!message) {
      statusElement.hidden = true;
      statusElement.textContent = "";
      statusElement.classList.remove("is-empty", "is-error", "is-info");
      return;
    }

    statusElement.hidden = false;
    statusElement.textContent = message;
    statusElement.classList.remove("is-empty", "is-error", "is-info");
    statusElement.classList.add(variant);
  };

  const resolveItemIndex = (item) => {
    if (item.id !== undefined && item.id !== null && itemIndexById.has(item.id)) {
      return itemIndexById.get(item.id);
    }

    return items.indexOf(item);
  };

  const emitVisibleCountChange = () => {
    onVisibleCountChange?.({
      filter: currentFilter,
      itemCount: filteredItems.length,
      visibleItemCount,
    });
  };

  const appendCards = (start, end) => {
    const fragment = document.createDocumentFragment();
    const cards = filteredItems.slice(start, end).map((item, offset) => {
      const itemIndex = resolveItemIndex(item);
      return createCard(item, itemIndex >= 0 ? itemIndex : 0, start + offset, openLightbox);
    });

    cards.forEach((card) => fragment.append(card));
    gridElement.append(fragment);
    onRendered?.(cards);
  };

  const updateLoadMoreVisibility = () => {
    const remainingCount = filteredItems.length - visibleItemCount;
    const shouldShow = remainingCount > 0;
    loadMoreControls.hidden = !shouldShow;
    loadMoreButton.hidden = !shouldShow;

    if (!shouldShow) {
      return;
    }

    const nextBatchCount = Math.min(safeLoadMoreStep, remainingCount);
    loadMoreButton.textContent =
      remainingCount <= safeLoadMoreStep ? "Show remaining photos" : `Load ${nextBatchCount} more photos`;
    loadMoreButton.setAttribute("aria-label", `Load ${nextBatchCount} additional portfolio photos`);
  };

  const updateStatus = () => {
    if (filteredItems.length === 0) {
      const message =
        currentFilter === "All"
          ? "No portfolio items are available yet. Add photos in admin or try again shortly."
          : `No photos match "${currentFilter}" right now. Try another filter.`;
      setStatus("is-empty", message);
      return;
    }

    const shouldShowFallbackState =
      portfolioFetchState === "empty" ||
      portfolioFetchState === "network-error" ||
      portfolioFetchState === "http-error" ||
      portfolioFetchState === "invalid-payload";

    if (currentFilter === "All" && portfolioDataSource === "fallback" && shouldShowFallbackState) {
      const isErrorState = portfolioFetchState === "network-error" || portfolioFetchState === "http-error";
      const fallbackMessage =
        portfolioFetchState === "empty"
          ? "Live portfolio feed is currently empty. Showing backup gallery items."
          : "Live portfolio feed is temporarily unavailable. Showing backup gallery items.";
      setStatus(isErrorState ? "is-error" : "is-info", fallbackMessage);
      return;
    }

    setStatus("", "");
  };

  const renderFilters = () => {
    filtersElement.innerHTML = "";

    filters.forEach((filter) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "filter-pill";
      button.textContent = filter;
      button.setAttribute("aria-pressed", filter === currentFilter ? "true" : "false");
      button.classList.toggle("is-active", filter === currentFilter);
      button.addEventListener("click", () => {
        currentFilter = filter;
        syncStateToUrl({ filter: currentFilter, view: currentView });
        renderFilters();
        renderGrid();
      });
      filtersElement.append(button);
    });
  };

  const renderGrid = (emitFilterChange = true) => {
    gridElement.innerHTML = "";

    filteredItems =
      currentFilter === "All"
        ? items
        : items.filter((item) => item.tags.includes(currentFilter) || item.category === currentFilter);

    visibleItemCount = Math.min(filteredItems.length, safeInitialVisibleItems);
    appendCards(0, visibleItemCount);
    updateLoadMoreVisibility();
    updateStatus();
    emitVisibleCountChange();

    if (emitFilterChange) {
      onFilterChange?.({
        filter: currentFilter,
        itemCount: filteredItems.length,
        visibleItemCount,
      });
    }
  };

  loadMoreButton.addEventListener("click", () => {
    const previousVisibleCount = visibleItemCount;
    const nextVisibleItemCount = Math.min(filteredItems.length, visibleItemCount + safeLoadMoreStep);
    appendCards(visibleItemCount, nextVisibleItemCount);
    visibleItemCount = nextVisibleItemCount;
    updateLoadMoreVisibility();
    emitVisibleCountChange();
    onLoadMore?.({
      filter: currentFilter,
      addedCount: visibleItemCount - previousVisibleCount,
      visibleItemCount,
      itemCount: filteredItems.length,
    });
  });

  [cardViewButton, sheetViewButton].forEach((button) => {
    button.addEventListener("click", () => {
      const nextView = button.dataset.viewMode === VIEW_MODE_SHEET ? VIEW_MODE_SHEET : VIEW_MODE_CARDS;
      if (nextView === currentView) {
        return;
      }

      currentView = nextView;
      renderViewControls();
      applyViewMode();
      syncStateToUrl({ filter: currentFilter, view: currentView });
      onViewChange?.({
        view: currentView,
      });
    });
  });

  renderViewControls();
  applyViewMode();
  syncStateToUrl({ filter: currentFilter, view: currentView });
  renderFilters();
  renderGrid(false);
};
