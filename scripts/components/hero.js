export const initHeroRotator = ({ container, indicatorContainer, slides }) => {
  if (!container || !indicatorContainer || slides.length === 0) {
    return;
  }

  const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let activeIndex = 0;
  let intervalId = null;

  const slideElements = slides.map((slide, index) => {
    const item = document.createElement("div");
    item.className = "hero-slide";
    item.dataset.index = String(index);

    const image = document.createElement("img");
    image.src = slide.image.src;
    image.srcset = slide.image.srcSet;
    image.sizes = "100vw";
    image.alt = slide.label;
    image.decoding = "async";
    image.fetchPriority = index === 0 ? "high" : "auto";
    image.loading = index === 0 ? "eager" : "lazy";
    image.style.objectPosition = slide.image.position;

    item.append(image);
    container.append(item);
    return item;
  });

  const indicatorButtons = slides.map((slide, index) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "hero-indicator";
    button.setAttribute("aria-label", `Show hero image ${index + 1}: ${slide.label}`);
    button.addEventListener("click", () => setActive(index));
    indicatorContainer.append(button);
    return button;
  });

  const setActive = (index) => {
    activeIndex = (index + slides.length) % slides.length;

    slideElements.forEach((slide, slideIndex) => {
      slide.classList.toggle("is-active", slideIndex === activeIndex);
    });

    indicatorButtons.forEach((button, buttonIndex) => {
      button.classList.toggle("is-active", buttonIndex === activeIndex);
      button.setAttribute("aria-current", buttonIndex === activeIndex ? "true" : "false");
    });
  };

  const startRotation = () => {
    if (prefersReducedMotion || slides.length < 2) {
      return;
    }

    intervalId = window.setInterval(() => {
      setActive(activeIndex + 1);
    }, 5200);
  };

  const stopRotation = () => {
    if (intervalId) {
      window.clearInterval(intervalId);
      intervalId = null;
    }
  };

  container.addEventListener("mouseenter", stopRotation);
  container.addEventListener("mouseleave", startRotation);
  container.addEventListener("focusin", stopRotation);
  container.addEventListener("focusout", startRotation);

  setActive(0);
  startRotation();
};
