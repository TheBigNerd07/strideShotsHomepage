const FILTER_QUERY_PARAM = "category";
const VIEW_QUERY_PARAM = "view";

const VIEW_MODE_CARDS = "cards";
const VIEW_MODE_SHEET = "sheet";
const VIEW_MODE_MASONRY = "masonry";
const VIEW_MODE_EVENT = "event";
const VIEW_MODE_FILMSTRIP = "filmstrip";

const VIEW_MODE_SET = new Set([
  VIEW_MODE_CARDS,
  VIEW_MODE_SHEET,
  VIEW_MODE_MASONRY,
  VIEW_MODE_EVENT,
  VIEW_MODE_FILMSTRIP,
]);

const VIEW_OPTIONS = [
  { mode: VIEW_MODE_CARDS, label: "Cards" },
  { mode: VIEW_MODE_SHEET, label: "Contact Sheet" },
  { mode: VIEW_MODE_MASONRY, label: "Masonry" },
  { mode: VIEW_MODE_EVENT, label: "By Event" },
  { mode: VIEW_MODE_FILMSTRIP, label: "Filmstrip" },
];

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
  return VIEW_MODE_SET.has(normalized) ? normalized : VIEW_MODE_CARDS;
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

  if (view === VIEW_MODE_CARDS) {
    url.searchParams.delete(VIEW_QUERY_PARAM);
  } else {
    url.searchParams.set(VIEW_QUERY_PARAM, view);
  }

  const nextLocation = `${url.pathname}${url.search}${url.hash}`;
  window.history.replaceState(window.history.state, "", nextLocation);
};

const getEventGroupLabel = (item) => {
  const explicitEvent = String(item.event || "").trim();
  if (explicitEvent) {
    return explicitEvent;
  }

  const location = String(item.location || "").trim();
  if (location && location.toLowerCase() !== "undated") {
    return location;
  }

  const category = String(item.category || "").trim();
  if (category) {
    return category;
  }

  return "General";
};

const isPaginatedView = (view) =>
  view === VIEW_MODE_CARDS || view === VIEW_MODE_SHEET || view === VIEW_MODE_MASONRY;

const buildFolderItems = (items, filters) =>
  filters
    .filter((filter) => filter !== "All")
    .map((filter) => {
      const matches = items.filter((item) => item.tags.includes(filter) || item.category === filter);
      if (matches.length === 0) {
        return null;
      }

      const cover = matches[0];
      return {
        filter,
        itemCount: matches.length,
        cover,
      };
    })
    .filter(Boolean);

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
  const folderItems = buildFolderItems(items, filters);
  const itemIndexById = new Map(items.map((item, index) => [item.id, index]));
  let currentFilter = getInitialFilterFromUrl(filters);
  let currentView = getInitialViewFromUrl();
  let filteredItems = items;
  let visibleItemCount = 0;

  const viewControls = document.createElement("div");
  viewControls.className = "portfolio-view-controls";

  const viewButtons = VIEW_OPTIONS.map(({ mode, label }) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "portfolio-view-button";
    button.textContent = label;
    button.dataset.viewMode = mode;
    viewControls.append(button);
    return button;
  });

  const breadcrumb = document.createElement("div");
  breadcrumb.className = "portfolio-breadcrumb";
  breadcrumb.hidden = true;

  const backToFoldersButton = document.createElement("button");
  backToFoldersButton.type = "button";
  backToFoldersButton.className = "portfolio-back-link";
  backToFoldersButton.textContent = "\u2190 Back to folders";

  const breadcrumbLabel = document.createElement("span");
  breadcrumbLabel.className = "portfolio-breadcrumb-label";

  breadcrumb.append(backToFoldersButton, breadcrumbLabel);
  filtersElement.insertAdjacentElement("beforebegin", breadcrumb);
  filtersElement.insertAdjacentElement("beforebegin", viewControls);

  const loadMoreControls = document.createElement("div");
  loadMoreControls.className = "portfolio-grid-controls";
  loadMoreControls.hidden = true;

  const loadMoreButton = document.createElement("button");
  loadMoreButton.type = "button";
  loadMoreButton.className = "button button-outline portfolio-load-more";
  loadMoreButton.textContent = "Load more photos";

  loadMoreControls.append(loadMoreButton);
  gridElement.insertAdjacentElement("afterend", loadMoreControls);

  const hasFolderOverview = () => currentFilter === "All" && folderItems.length > 0;

  const applyViewMode = () => {
    const isFolderOverview = hasFolderOverview();
    gridElement.classList.toggle("is-folder-grid", isFolderOverview);
    gridElement.classList.toggle("is-contact-sheet", currentView === VIEW_MODE_SHEET);
    gridElement.classList.toggle("is-masonry", currentView === VIEW_MODE_MASONRY);
    gridElement.classList.toggle("is-event", currentView === VIEW_MODE_EVENT);
    gridElement.classList.toggle("is-filmstrip", currentView === VIEW_MODE_FILMSTRIP);

    if (isFolderOverview) {
      gridElement.classList.remove("is-contact-sheet", "is-masonry", "is-event", "is-filmstrip");
    }
  };

  const renderBreadcrumb = () => {
    const shouldHideBreadcrumb = currentFilter === "All";
    breadcrumb.hidden = shouldHideBreadcrumb;
    if (shouldHideBreadcrumb) {
      breadcrumbLabel.textContent = "";
      return;
    }

    breadcrumbLabel.textContent = currentFilter;
  };

  const renderViewControls = () => {
    const isFolderOverview = hasFolderOverview();
    viewControls.hidden = isFolderOverview;

    viewButtons.forEach((button) => {
      const isActive = button.dataset.viewMode === currentView;
      button.classList.toggle("is-active", isActive);
      button.setAttribute("aria-pressed", isActive ? "true" : "false");
    });
  };

  const renderControlVisibility = () => {
    const shouldShowCategoryFilters = folderItems.length === 0 && filters.length > 1;
    filtersElement.hidden = !shouldShowCategoryFilters;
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

  const createCardsForItems = (itemsToRender, offset = 0) =>
    itemsToRender.map((item, index) => {
      const itemIndex = resolveItemIndex(item);
      return createCard(item, itemIndex >= 0 ? itemIndex : 0, offset + index, openLightbox);
    });

  const appendCards = (start, end) => {
    const cards = createCardsForItems(filteredItems.slice(start, end), start);
    const fragment = document.createDocumentFragment();
    cards.forEach((card) => fragment.append(card));
    gridElement.append(fragment);
    onRendered?.(cards);
  };

  const renderFolderGrid = () => {
    const fragment = document.createDocumentFragment();
    const cards = folderItems.map((folder, index) => {
      const card = document.createElement("button");
      card.type = "button";
      card.className = "portfolio-folder-card";
      card.dataset.reveal = "up";
      card.style.transitionDelay = `${Math.min(index * 55, 220)}ms`;
      card.setAttribute("aria-label", `Open ${folder.filter} portfolio`);

      const media = document.createElement("div");
      media.className = "portfolio-folder-media";

      const image = document.createElement("img");
      image.className = "portfolio-folder-image";
      image.src = folder.cover.image.cardSrc || folder.cover.image.src;

      if (folder.cover.image.cardSrcSet || folder.cover.image.srcSet) {
        image.srcset = folder.cover.image.cardSrcSet || folder.cover.image.srcSet;
      }
      image.sizes = "(max-width: 900px) 100vw, 50vw";
      image.alt = `${folder.filter} portfolio cover`;
      image.loading = "lazy";
      image.decoding = "async";
      image.style.objectPosition = "center center";
      image.style.objectFit = "contain";
      media.append(image);

      const overlay = document.createElement("div");
      overlay.className = "portfolio-folder-overlay";

      const title = document.createElement("h3");
      title.textContent = folder.filter;

      const count = document.createElement("p");
      count.textContent = `${folder.itemCount} photo${folder.itemCount === 1 ? "" : "s"}`;

      overlay.append(title, count);
      card.append(media, overlay);
      card.addEventListener("click", () => {
        currentFilter = folder.filter;
        syncStateToUrl({ filter: currentFilter, view: currentView });
        renderFilters();
        renderControlVisibility();
        applyViewMode();
        renderGrid();
      });

      fragment.append(card);
      return card;
    });

    gridElement.append(fragment);
    onRendered?.(cards);
    return folderItems.length;
  };

  const renderEventGroups = () => {
    const groupedItems = new Map();
    filteredItems.forEach((item) => {
      const key = getEventGroupLabel(item);
      const existing = groupedItems.get(key) || [];
      existing.push(item);
      groupedItems.set(key, existing);
    });

    const fragment = document.createDocumentFragment();
    const observedNodes = [];

    groupedItems.forEach((groupItems, groupLabel) => {
      const section = document.createElement("section");
      section.className = "portfolio-event-group";
      section.dataset.reveal = "up";

      const header = document.createElement("header");
      header.className = "portfolio-event-header";

      const title = document.createElement("h3");
      title.textContent = groupLabel;

      const count = document.createElement("span");
      count.className = "portfolio-event-count";
      count.textContent = `${groupItems.length} frame${groupItems.length === 1 ? "" : "s"}`;

      header.append(title, count);

      const groupGrid = document.createElement("div");
      groupGrid.className = "portfolio-event-grid";

      const cards = createCardsForItems(groupItems, 0);
      cards.forEach((card) => groupGrid.append(card));

      section.append(header, groupGrid);
      fragment.append(section);
      observedNodes.push(section, ...cards);
    });

    gridElement.append(fragment);
    onRendered?.(observedNodes);
  };

  const renderFilmstrip = () => {
    if (filteredItems.length === 0) {
      return;
    }

    let selectedIndex = 0;

    const wrapper = document.createElement("section");
    wrapper.className = "portfolio-filmstrip";
    wrapper.dataset.reveal = "up";

    const stage = document.createElement("div");
    stage.className = "portfolio-filmstrip-stage";

    const previewButton = document.createElement("button");
    previewButton.type = "button";
    previewButton.className = "portfolio-filmstrip-preview";

    const previewImage = document.createElement("img");
    previewImage.className = "portfolio-filmstrip-image";
    previewImage.loading = "eager";
    previewImage.decoding = "async";

    const prevButton = document.createElement("button");
    prevButton.type = "button";
    prevButton.className = "portfolio-filmstrip-nav portfolio-filmstrip-prev";
    prevButton.setAttribute("aria-label", "Previous frame");
    prevButton.textContent = "\u2190";

    const nextButton = document.createElement("button");
    nextButton.type = "button";
    nextButton.className = "portfolio-filmstrip-nav portfolio-filmstrip-next";
    nextButton.setAttribute("aria-label", "Next frame");
    nextButton.textContent = "\u2192";

    const meta = document.createElement("div");
    meta.className = "portfolio-filmstrip-meta";

    const kicker = document.createElement("p");
    kicker.className = "portfolio-filmstrip-kicker";

    const title = document.createElement("h3");

    const description = document.createElement("p");
    description.className = "portfolio-filmstrip-description";

    const count = document.createElement("span");
    count.className = "portfolio-filmstrip-count";

    meta.append(kicker, title, description, count);

    previewButton.append(previewImage);
    stage.append(previewButton, prevButton, nextButton, meta);

    const thumbs = document.createElement("div");
    thumbs.className = "portfolio-filmstrip-thumbs";

    const thumbButtons = filteredItems.map((item, index) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "portfolio-filmstrip-thumb";
      button.setAttribute("aria-label", `Select ${item.title}`);

      const image = document.createElement("img");
      image.src = item.image.cardSrc || item.image.src;
      if (item.image.cardSrcSet || item.image.srcSet) {
        image.srcset = item.image.cardSrcSet || item.image.srcSet;
      }
      image.sizes = "(max-width: 900px) 22vw, 110px";
      image.alt = item.alt;
      image.loading = "lazy";
      image.decoding = "async";
      image.style.objectPosition = item.image.position;
      image.style.objectFit = item.image.fit || "cover";

      button.append(image);
      button.addEventListener("click", () => {
        selectedIndex = index;
        updateSelected();
      });
      thumbs.append(button);
      return button;
    });

    const updateSelected = () => {
      const selectedItem = filteredItems[selectedIndex];
      if (!selectedItem) {
        return;
      }

      const selectedItemIndex = resolveItemIndex(selectedItem);

      previewImage.src = selectedItem.image.full || selectedItem.image.src;
      previewImage.srcset = selectedItem.image.fullSrcSet || selectedItem.image.srcSet || "";
      previewImage.sizes = "(max-width: 900px) 100vw, 72vw";
      previewImage.alt = selectedItem.alt;
      previewImage.style.objectPosition = selectedItem.image.position;
      previewImage.style.objectFit = "contain";

      kicker.textContent = selectedItem.category || "Portfolio";
      title.textContent = selectedItem.title || "Frame";
      description.textContent = selectedItem.location || selectedItem.description || "";
      count.textContent = `${selectedIndex + 1} / ${filteredItems.length}`;

      previewButton.setAttribute("aria-label", `Open ${selectedItem.title} in full screen`);
      previewButton.onclick = () => {
        openLightbox(selectedItemIndex >= 0 ? selectedItemIndex : 0);
      };

      thumbButtons.forEach((button, index) => {
        const isActive = index === selectedIndex;
        button.classList.toggle("is-active", isActive);
        button.setAttribute("aria-pressed", isActive ? "true" : "false");
      });

      const disableNav = filteredItems.length < 2;
      prevButton.disabled = disableNav;
      nextButton.disabled = disableNav;
    };

    prevButton.addEventListener("click", () => {
      selectedIndex = (selectedIndex - 1 + filteredItems.length) % filteredItems.length;
      updateSelected();
    });

    nextButton.addEventListener("click", () => {
      selectedIndex = (selectedIndex + 1) % filteredItems.length;
      updateSelected();
    });

    wrapper.append(stage, thumbs);
    gridElement.append(wrapper);
    updateSelected();
    onRendered?.([wrapper, stage, ...thumbButtons]);
  };

  const updateLoadMoreVisibility = () => {
    if (hasFolderOverview() || !isPaginatedView(currentView)) {
      loadMoreControls.hidden = true;
      loadMoreButton.hidden = true;
      return;
    }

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
    applyViewMode();
    renderBreadcrumb();
    renderViewControls();
    renderControlVisibility();

    filteredItems =
      currentFilter === "All"
        ? items
        : items.filter((item) => item.tags.includes(currentFilter) || item.category === currentFilter);

    if (hasFolderOverview()) {
      visibleItemCount = renderFolderGrid();
    } else if (currentView === VIEW_MODE_EVENT) {
      visibleItemCount = filteredItems.length;
      renderEventGroups();
    } else if (currentView === VIEW_MODE_FILMSTRIP) {
      visibleItemCount = filteredItems.length;
      renderFilmstrip();
    } else {
      visibleItemCount = Math.min(filteredItems.length, safeInitialVisibleItems);
      appendCards(0, visibleItemCount);
    }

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
    if (!isPaginatedView(currentView)) {
      return;
    }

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

  backToFoldersButton.addEventListener("click", () => {
    currentFilter = "All";
    syncStateToUrl({ filter: currentFilter, view: currentView });
    renderFilters();
    renderControlVisibility();
    renderGrid();
  });

  viewButtons.forEach((button) => {
    button.addEventListener("click", () => {
      const requestedView = String(button.dataset.viewMode || "");
      const nextView = VIEW_MODE_SET.has(requestedView) ? requestedView : VIEW_MODE_CARDS;

      if (nextView === currentView) {
        return;
      }

      currentView = nextView;
      renderViewControls();
      applyViewMode();
      syncStateToUrl({ filter: currentFilter, view: currentView });
      renderGrid(false);
      onViewChange?.({
        view: currentView,
      });
    });
  });

  renderViewControls();
  applyViewMode();
  renderBreadcrumb();
  renderControlVisibility();
  syncStateToUrl({ filter: currentFilter, view: currentView });
  renderFilters();
  renderGrid(false);
};
