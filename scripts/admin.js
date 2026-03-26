const STORAGE_KEY = "strideshots_admin_token";

const tokenForm = document.querySelector("#token-form");
const tokenInput = document.querySelector("#admin-token");
const clearTokenButton = document.querySelector("#clear-token");
const tokenStatus = document.querySelector("#token-status");

const inquiryLimitInput = document.querySelector("#inquiry-limit");
const eventLimitInput = document.querySelector("#event-limit");
const refreshInquiriesButton = document.querySelector("#refresh-inquiries");
const refreshEventsButton = document.querySelector("#refresh-events");

const inquiriesEmpty = document.querySelector("#inquiries-empty");
const inquiriesList = document.querySelector("#inquiries-list");

const eventsEmpty = document.querySelector("#events-empty");
const eventsTable = document.querySelector("#events-table");
const eventsTableBody = eventsTable?.querySelector("tbody");

const escapeHtml = (value) =>
  String(value || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");

const setTokenStatus = (message, tone = "") => {
  if (!tokenStatus) {
    return;
  }

  tokenStatus.textContent = message;
  tokenStatus.classList.remove("is-error", "is-success");
  if (tone) {
    tokenStatus.classList.add(tone);
  }
};

const getToken = () => {
  const value = tokenInput?.value?.trim() || sessionStorage.getItem(STORAGE_KEY) || "";
  return value;
};

const getHeaders = () => {
  const token = getToken();
  return {
    "Content-Type": "application/json",
    "X-Admin-Token": token,
  };
};

const requireToken = () => {
  const token = getToken();
  if (!token) {
    setTokenStatus("Enter your admin token to load data.", "is-error");
    return false;
  }

  sessionStorage.setItem(STORAGE_KEY, token);
  return true;
};

const fetchJson = async (url) => {
  const response = await fetch(url, {
    method: "GET",
    headers: getHeaders(),
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(payload.error || "Request failed.");
  }

  return payload;
};

const formatDate = (iso) => {
  if (!iso) {
    return "-";
  }

  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  return date.toLocaleString();
};

const renderInquiries = (items) => {
  if (!inquiriesList || !inquiriesEmpty) {
    return;
  }

  inquiriesList.innerHTML = "";
  if (!items.length) {
    inquiriesEmpty.hidden = false;
    return;
  }

  inquiriesEmpty.hidden = true;
  const markup = items
    .map(
      (item) => `
        <article class="card">
          <div class="card-head">
            <h3>${escapeHtml(item.name)} <span class="meta">(${escapeHtml(item.coverage)})</span></h3>
            <time datetime="${escapeHtml(item.submittedAt)}">${escapeHtml(formatDate(item.submittedAt))}</time>
          </div>
          <div class="meta">Email: <a href="mailto:${escapeHtml(item.email)}">${escapeHtml(item.email)}</a></div>
          <p class="detail">${escapeHtml(item.details)}</p>
        </article>
      `,
    )
    .join("");

  inquiriesList.innerHTML = markup;
};

const renderEvents = (items) => {
  if (!eventsTable || !eventsEmpty || !eventsTableBody) {
    return;
  }

  eventsTableBody.innerHTML = "";
  if (!items.length) {
    eventsEmpty.hidden = false;
    eventsTable.hidden = true;
    return;
  }

  eventsEmpty.hidden = true;
  eventsTable.hidden = false;

  const rows = items
    .map(
      (item) => `
        <tr>
          <td>${escapeHtml(formatDate(item.timestamp))}</td>
          <td>${escapeHtml(item.event)}</td>
          <td>${escapeHtml(item.source || "")}</td>
          <td><pre>${escapeHtml(JSON.stringify(item.metadata || {}, null, 2))}</pre></td>
        </tr>
      `,
    )
    .join("");

  eventsTableBody.innerHTML = rows;
};

const loadInquiries = async () => {
  const limit = Number(inquiryLimitInput?.value || 100);
  const payload = await fetchJson(`/api/admin/inquiries?limit=${encodeURIComponent(String(limit))}`);
  renderInquiries(payload.items || []);
};

const loadEvents = async () => {
  const limit = Number(eventLimitInput?.value || 200);
  const payload = await fetchJson(`/api/admin/events?limit=${encodeURIComponent(String(limit))}`);
  renderEvents(payload.items || []);
};

const loadDashboard = async () => {
  if (!requireToken()) {
    return;
  }

  setTokenStatus("Loading dashboard...");
  try {
    await Promise.all([loadInquiries(), loadEvents()]);
    setTokenStatus("Dashboard loaded.", "is-success");
  } catch (error) {
    setTokenStatus(error?.message || "Failed to load dashboard.", "is-error");
  }
};

tokenForm?.addEventListener("submit", (event) => {
  event.preventDefault();
  void loadDashboard();
});

refreshInquiriesButton?.addEventListener("click", () => {
  void loadDashboard();
});

refreshEventsButton?.addEventListener("click", () => {
  void loadDashboard();
});

clearTokenButton?.addEventListener("click", () => {
  sessionStorage.removeItem(STORAGE_KEY);
  if (tokenInput) {
    tokenInput.value = "";
    tokenInput.focus();
  }
  setTokenStatus("Token cleared.");
});

const existingToken = sessionStorage.getItem(STORAGE_KEY);
if (existingToken && tokenInput) {
  tokenInput.value = existingToken;
  void loadDashboard();
}
