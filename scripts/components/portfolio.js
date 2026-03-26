const getOrderedFilters = (items, filterOrder = []) => {
  const itemTags = [...new Set(items.flatMap((item) => item.tags))];
  const ordered = filterOrder.filter((tag) => itemTags.includes(tag));
  const extras = itemTags.filter((tag) => !ordered.includes(tag));
  return ["All", ...ordered, ...extras];
};

const createCard = (item, index, openLightbox) => {
  const card = document.createElement("button");
  card.type = "button";
  card.className = `portfolio-card ${item.layout}`;
  if (item.image?.fit === "contain") {
    card.classList.add("portfolio-card-contain");
  }
  card.setAttribute("aria-label", `Open ${item.title} in gallery view`);
  card.dataset.reveal = "up";
  card.style.transitionDelay = `${Math.min(index * 40, 220)}ms`;

  const image = document.createElement("img");
  image.src = item.image.src;
  image.srcset = item.image.srcSet;
  image.sizes = item.image.sizes;
  image.alt = item.alt;
  image.loading = "lazy";
  image.decoding = "async";
  image.style.objectPosition = item.image.position;
  image.style.objectFit = item.image.fit || "cover";

  const content = document.createElement("div");
  content.className = "portfolio-card-content";
  const detailText = item.location || item.description || "";
  const detailMarkup = detailText ? `<p>${detailText}</p>` : "";
  content.innerHTML = `
    <span class="portfolio-card-kicker">${item.category}</span>
    <h3>${item.title}</h3>
    ${detailMarkup}
  `;

  card.append(image, content);
  card.addEventListener("click", () => openLightbox(index));
  return card;
};

export const initPortfolio = ({
  items,
  filterOrder = [],
  gridElement,
  filtersElement,
  openLightbox,
  onRendered,
  onFilterChange,
}) => {
  if (!gridElement || !filtersElement) {
    return;
  }

  const filters = getOrderedFilters(items, filterOrder);
  let currentFilter = "All";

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
        renderFilters();
        renderGrid();
      });
      filtersElement.append(button);
    });
  };

  const renderGrid = (emitFilterChange = true) => {
    gridElement.innerHTML = "";

    const filteredItems =
      currentFilter === "All"
        ? items
        : items.filter((item) => item.tags.includes(currentFilter) || item.category === currentFilter);

    const fragment = document.createDocumentFragment();
    const cards = filteredItems.map((item) => {
      const itemIndex = items.findIndex((entry) => entry.id === item.id);
      return createCard(item, itemIndex, openLightbox);
    });

    cards.forEach((card) => fragment.append(card));
    gridElement.append(fragment);

    if (emitFilterChange) {
      onFilterChange?.({
        filter: currentFilter,
        itemCount: filteredItems.length,
      });
    }
    onRendered?.(cards);
  };

  renderFilters();
  renderGrid(false);
};
