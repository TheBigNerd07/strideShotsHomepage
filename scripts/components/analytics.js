const safelySerialize = (value) => {
  try {
    return JSON.stringify(value);
  } catch {
    return "{}";
  }
};

const sendEvent = (endpoint, payload) => {
  const body = safelySerialize(payload);

  if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
    const blob = new Blob([body], { type: "application/json" });
    navigator.sendBeacon(endpoint, blob);
    return;
  }

  if (typeof fetch !== "function") {
    return;
  }

  fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body,
    keepalive: true,
  }).catch(() => {});
};

export const createEventTracker = ({ enabled = true, endpoint = "/api/events", source = "homepage" } = {}) => {
  if (!enabled) {
    return {
      track: () => {},
      bindClickTracking: () => {},
    };
  }

  const track = (event, metadata = {}) => {
    if (!event) {
      return;
    }

    sendEvent(endpoint, {
      event,
      source,
      metadata,
    });
  };

  const bindClickTracking = (elements) => {
    elements.forEach((element) => {
      element.addEventListener("click", () => {
        track(element.dataset.trackEvent, {
          label: element.dataset.trackLabel || "",
          location: window.location.pathname,
        });
      });
    });
  };

  return { track, bindClickTracking };
};
