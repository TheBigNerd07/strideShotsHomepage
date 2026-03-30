export const createLightbox = ({ items, element }) => {
  if (!element) {
    return {
      open: () => {},
    };
  }

  const image = element.querySelector("#lightbox-image");
  const title = element.querySelector("#lightbox-title");
  const kicker = element.querySelector("#lightbox-kicker");
  const description = element.querySelector("#lightbox-description");
  const count = element.querySelector("#lightbox-count");
  const prevButton = element.querySelector("#lightbox-prev");
  const nextButton = element.querySelector("#lightbox-next");
  const closeButton = element.querySelector(".lightbox-close");

  let activeIndex = 0;
  let lastFocusedElement = null;

  const show = (index) => {
    activeIndex = (index + items.length) % items.length;
    const item = items[activeIndex];

    image.src = item.image.full;
    const fullSrcSet = item.image.fullSrcSet || item.image.srcSet || "";
    if (fullSrcSet) {
      image.srcset = fullSrcSet;
    } else {
      image.removeAttribute("srcset");
    }
    image.sizes = "100vw";
    image.alt = item.alt;
    image.style.objectPosition = item.image.position;
    image.style.objectFit = "contain";

    title.textContent = item.title;
    kicker.textContent = item.location ? `${item.category} / ${item.location}` : item.category;
    description.textContent = item.description;
    count.textContent = `${String(activeIndex + 1).padStart(2, "0")} / ${String(items.length).padStart(2, "0")}`;
  };

  const open = (index) => {
    lastFocusedElement = document.activeElement;
    element.hidden = false;
    element.setAttribute("aria-hidden", "false");
    document.body.classList.add("lightbox-open");
    show(index);
    closeButton?.focus();
  };

  const close = () => {
    element.hidden = true;
    element.setAttribute("aria-hidden", "true");
    document.body.classList.remove("lightbox-open");
    image.removeAttribute("src");
    lastFocusedElement?.focus?.();
  };

  const next = () => show(activeIndex + 1);
  const prev = () => show(activeIndex - 1);

  prevButton?.addEventListener("click", prev);
  nextButton?.addEventListener("click", next);

  element.addEventListener("click", (event) => {
    const target = event.target;
    if (target instanceof HTMLElement && target.hasAttribute("data-close")) {
      close();
    }
  });

  document.addEventListener("keydown", (event) => {
    if (element.hidden) {
      return;
    }

    if (event.key === "Escape") {
      close();
    }

    if (event.key === "ArrowRight") {
      next();
    }

    if (event.key === "ArrowLeft") {
      prev();
    }
  });

  return { open, close };
};
