export const initHeader = (header) => {
  if (!header) {
    return;
  }

  const updateHeader = () => {
    header.classList.toggle("is-scrolled", window.scrollY > 18);
  };

  updateHeader();
  window.addEventListener("scroll", updateHeader, { passive: true });
};

export const initMobileNav = ({ toggle, menu }) => {
  if (!toggle || !menu) {
    return;
  }

  const closeMenu = () => {
    toggle.setAttribute("aria-expanded", "false");
    menu.classList.remove("is-open");
    document.body.classList.remove("menu-open");
  };

  const openMenu = () => {
    toggle.setAttribute("aria-expanded", "true");
    menu.classList.add("is-open");
    document.body.classList.add("menu-open");
  };

  toggle.addEventListener("click", () => {
    const isOpen = toggle.getAttribute("aria-expanded") === "true";
    if (isOpen) {
      closeMenu();
      return;
    }
    openMenu();
  });

  menu.querySelectorAll("a").forEach((link) => {
    link.addEventListener("click", closeMenu);
  });

  document.addEventListener("click", (event) => {
    if (!(event.target instanceof HTMLElement)) {
      return;
    }

    if (toggle.contains(event.target) || menu.contains(event.target)) {
      return;
    }

    closeMenu();
  });

  window.addEventListener("resize", () => {
    if (window.innerWidth > 900) {
      closeMenu();
    }
  });
};

export const initRevealObserver = () => {
  const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  if (prefersReducedMotion) {
    return {
      observe: (elements) => {
        elements.forEach((element) => element.classList.add("is-visible"));
      },
    };
  }

  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) {
          return;
        }

        entry.target.classList.add("is-visible");
        observer.unobserve(entry.target);
      });
    },
    {
      threshold: 0.16,
      rootMargin: "0px 0px -10% 0px",
    },
  );

  return {
    observe: (elements) => {
      elements.forEach((element) => observer.observe(element));
    },
  };
};

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

const isMotionAllowed = () => {
  const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const hasFinePointer = window.matchMedia("(pointer: fine)").matches;
  return !prefersReducedMotion && hasFinePointer;
};

const normalizeElements = (input) => {
  if (!input) {
    return [];
  }

  if (typeof input === "string") {
    return [...document.querySelectorAll(input)];
  }

  if (input instanceof Element) {
    return [input];
  }

  return [...input];
};

export const initPointerAura = () => {
  if (!isMotionAllowed()) {
    return;
  }

  const root = document.documentElement;
  let frameId = 0;
  let pointerX = window.innerWidth / 2;
  let pointerY = window.innerHeight / 2;

  const render = () => {
    root.style.setProperty("--pointer-x", `${pointerX}px`);
    root.style.setProperty("--pointer-y", `${pointerY}px`);
    document.body.classList.add("is-pointer-active");
    frameId = 0;
  };

  window.addEventListener("pointermove", (event) => {
    pointerX = event.clientX;
    pointerY = event.clientY;
    if (!frameId) {
      frameId = window.requestAnimationFrame(render);
    }
  }, { passive: true });

  document.addEventListener("pointerleave", () => {
    document.body.classList.remove("is-pointer-active");
  });
};

export const initHeroDrift = (heroSection) => {
  if (!heroSection || !isMotionAllowed()) {
    return;
  }

  let frameId = 0;
  let offsetX = 0;
  let offsetY = 0;

  const applyDrift = () => {
    heroSection.style.setProperty("--hero-pan-x", offsetX.toFixed(2));
    heroSection.style.setProperty("--hero-pan-y", offsetY.toFixed(2));
    frameId = 0;
  };

  heroSection.addEventListener("pointermove", (event) => {
    const bounds = heroSection.getBoundingClientRect();
    const x = (event.clientX - bounds.left) / bounds.width;
    const y = (event.clientY - bounds.top) / bounds.height;
    offsetX = clamp((x - 0.5) * 20, -10, 10);
    offsetY = clamp((y - 0.5) * 16, -8, 8);

    if (!frameId) {
      frameId = window.requestAnimationFrame(applyDrift);
    }
  });

  heroSection.addEventListener("pointerleave", () => {
    offsetX = 0;
    offsetY = 0;
    if (!frameId) {
      frameId = window.requestAnimationFrame(applyDrift);
    }
  });
};

export const initInteractiveTilt = (elementsInput) => {
  if (!isMotionAllowed()) {
    return;
  }

  const elements = normalizeElements(elementsInput);
  elements.forEach((element) => {
    if (!(element instanceof HTMLElement) || element.dataset.tiltBound === "true") {
      return;
    }

    element.dataset.tiltBound = "true";
    element.dataset.tiltReady = "true";

    const reset = () => {
      element.style.setProperty("--tilt-x", "0deg");
      element.style.setProperty("--tilt-y", "0deg");
      element.dataset.tilting = "false";
    };

    element.addEventListener("pointermove", (event) => {
      const bounds = element.getBoundingClientRect();
      const x = (event.clientX - bounds.left) / bounds.width;
      const y = (event.clientY - bounds.top) / bounds.height;
      const tiltX = clamp((0.5 - y) * 9, -5.5, 5.5);
      const tiltY = clamp((x - 0.5) * 11, -6.5, 6.5);

      element.style.setProperty("--tilt-x", `${tiltX.toFixed(2)}deg`);
      element.style.setProperty("--tilt-y", `${tiltY.toFixed(2)}deg`);
      element.dataset.tilting = "true";
    });

    element.addEventListener("pointerleave", reset);
    element.addEventListener("blur", reset);
    reset();
  });
};

export const initMagneticHover = (elementsInput) => {
  if (!isMotionAllowed()) {
    return;
  }

  const elements = normalizeElements(elementsInput);
  elements.forEach((element) => {
    if (!(element instanceof HTMLElement) || element.dataset.magnetBound === "true") {
      return;
    }

    element.dataset.magnetBound = "true";

    const reset = () => {
      element.style.setProperty("--magnet-x", "0px");
      element.style.setProperty("--magnet-y", "0px");
    };

    element.addEventListener("pointermove", (event) => {
      const bounds = element.getBoundingClientRect();
      const x = event.clientX - (bounds.left + bounds.width / 2);
      const y = event.clientY - (bounds.top + bounds.height / 2);
      const pullX = clamp(x * 0.15, -8, 8);
      const pullY = clamp(y * 0.15, -6, 6);

      element.style.setProperty("--magnet-x", `${pullX.toFixed(2)}px`);
      element.style.setProperty("--magnet-y", `${pullY.toFixed(2)}px`);
    });

    element.addEventListener("pointerleave", reset);
    element.addEventListener("blur", reset);
    reset();
  });
};

let turnstileScriptPromise = null;

const loadTurnstileScript = () => {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("No browser window available"));
  }

  if (window.turnstile) {
    return Promise.resolve(window.turnstile);
  }

  if (turnstileScriptPromise) {
    return turnstileScriptPromise;
  }

  turnstileScriptPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector('script[data-turnstile-script="true"]');
    if (existing) {
      existing.addEventListener("load", () => resolve(window.turnstile), { once: true });
      existing.addEventListener("error", () => reject(new Error("Unable to load Turnstile")), { once: true });
      return;
    }

    const script = document.createElement("script");
    script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    script.async = true;
    script.defer = true;
    script.dataset.turnstileScript = "true";
    script.addEventListener("load", () => resolve(window.turnstile), { once: true });
    script.addEventListener("error", () => reject(new Error("Unable to load Turnstile")), { once: true });
    document.head.append(script);
  });

  return turnstileScriptPromise;
};

export const initInquiryForm = (
  form,
  {
    endpoint = "/api/inquiries",
    turnstileSiteKey = "",
    tracker = null,
  } = {},
) => {
  if (!form) {
    return;
  }

  const submitButton = form.querySelector('button[type="submit"]');
  const statusElement = form.querySelector('[data-form-status="inquiry"]');
  const turnstileWrap = form.querySelector(".turnstile-wrap");
  const turnstileContainer = form.querySelector("[data-turnstile-container]");
  const requiresTurnstile = Boolean(turnstileSiteKey && turnstileContainer && turnstileWrap);

  const turnstileTokenInput = document.createElement("input");
  turnstileTokenInput.type = "hidden";
  turnstileTokenInput.name = "turnstileToken";
  form.append(turnstileTokenInput);

  let turnstileWidgetId = null;

  const setStatus = (message, state) => {
    if (!statusElement) {
      return;
    }

    statusElement.textContent = message;
    statusElement.classList.remove("is-success", "is-error");
    if (state) {
      statusElement.classList.add(state);
    }
  };

  const resetTurnstile = () => {
    turnstileTokenInput.value = "";
    if (turnstileSiteKey && window.turnstile && turnstileWidgetId !== null) {
      window.turnstile.reset(turnstileWidgetId);
    }
  };

  const initTurnstile = async () => {
    if (!requiresTurnstile) {
      if (turnstileWrap) {
        turnstileWrap.hidden = true;
      }
      return;
    }

    turnstileWrap.hidden = false;

    try {
      await loadTurnstileScript();

      if (!window.turnstile) {
        throw new Error("Turnstile unavailable");
      }

      turnstileWidgetId = window.turnstile.render(turnstileContainer, {
        sitekey: turnstileSiteKey,
        theme: "dark",
        callback: (token) => {
          turnstileTokenInput.value = token;
        },
        "expired-callback": () => {
          turnstileTokenInput.value = "";
        },
        "error-callback": () => {
          turnstileTokenInput.value = "";
        },
      });
    } catch {
      setStatus("Spam check failed to load. Reload and try again.", "is-error");
    }
  };

  void initTurnstile();

  form.addEventListener("submit", async (event) => {
    event.preventDefault();

    const formData = new FormData(form);
    const name = String(formData.get("name") || "").trim();
    const email = String(formData.get("email") || "").trim();
    const coverage = String(formData.get("coverage") || "").trim();
    const details = String(formData.get("details") || "").trim();
    const website = String(formData.get("website") || "").trim();
    const turnstileToken = String(formData.get("turnstileToken") || "").trim();

    if (requiresTurnstile && !turnstileToken) {
      setStatus("Please complete the spam check before submitting.", "is-error");
      return;
    }

    if (submitButton) {
      submitButton.disabled = true;
    }
    setStatus("Sending inquiry...", "");

    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          name,
          email,
          coverage,
          details,
          website,
          turnstileToken,
        }),
      });

      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(payload.error || "Unable to send inquiry.");
      }

      tracker?.track("inquiry_submit_success", {
        coverage,
      });

      form.reset();
      resetTurnstile();
      setStatus("Inquiry sent successfully.", "is-success");
    } catch (error) {
      tracker?.track("inquiry_submit_error", {
        coverage,
        reason: error?.message || "request_failed",
      });

      const message =
        typeof error?.message === "string" &&
        error.message &&
        error.message.toLowerCase() !== "failed to fetch"
          ? error.message
          : "Unable to send right now. Please try again in a minute.";
      setStatus(message, "is-error");
    } finally {
      if (submitButton) {
        submitButton.disabled = false;
      }
    }
  });
};
