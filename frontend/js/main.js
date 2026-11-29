import { api, auth } from "./api.js";
import { state, resetState } from "./state.js";
import { $, esc } from "./util.js";
import { renderAuth } from "./auth.js";
import { renderDashboard } from "./dashboard.js";
import { renderTransactions, openTransactionForm } from "./transactions.js";
import { renderRecurring } from "./recurring.js";
import { renderBudgets } from "./budgets.js";
import { renderSettings } from "./settings.js";

const routes = {
  dashboard: { render: renderDashboard, title: "Dashboard" },
  transactions: { render: renderTransactions, title: "Transactions" },
  recurring: { render: renderRecurring, title: "Recurring" },
  budgets: { render: renderBudgets, title: "Budgets" },
  settings: { render: renderSettings, title: "Settings" },
};

let activeController = null;

function syncUserChrome() {
  const user = state.user;
  if (!user) return;
  const initial = (user.name || user.email || "K").trim().charAt(0).toUpperCase() || "K";
  const navAvatar = $("#nav-avatar");
  const topAvatar = $("#topbar-avatar");
  const navName = $("#nav-user-name");
  const navEmail = $("#nav-user-email");
  if (navAvatar) navAvatar.textContent = initial;
  if (topAvatar) topAvatar.textContent = initial;
  if (navName) navName.textContent = user.name || "Account";
  if (navEmail) navEmail.textContent = user.email || "";
}

function showAuth() {
  if (activeController) { activeController.abort(); activeController = null; }
  $("#app").hidden = true;
  document.title = "Khata · Personal expense tracker";
  renderAuth($("#auth"), () => {
    if (location.hash === "#/dashboard") route();
    else location.hash = "#/dashboard";
  });
}

async function route() {
  if (!auth.token) return showAuth();
  if (!state.user) {
    try { state.user = await api.get("/api/auth/me"); } catch { return showAuth(); }
  }
  syncUserChrome();
  $("#auth").hidden = true;
  $("#app").hidden = false;

  const rawName = location.hash.replace(/^#\/?/, "").split("?")[0] || "dashboard";
  const name = routes[rawName] ? rawName : "dashboard";
  const current = routes[name];

  document.querySelectorAll(".nav a[data-route]").forEach((a) =>
    a.setAttribute("aria-current", a.dataset.route === name ? "page" : "false")
  );
  document.title = `${current.title} · Khata`;

  if (activeController) activeController.abort();
  const controller = new AbortController();
  activeController = controller;

  const view = $("#view");
  view.setAttribute("aria-busy", "true");
  view.innerHTML = `<p class="muted">Loading…</p>`;

  try {
    await current.render(view, { signal: controller.signal });
    if (!controller.signal.aborted) {
      syncUserChrome();
      view.removeAttribute("aria-busy");
      if (document.activeElement === document.body || document.activeElement?.closest(".nav")) {
        view.focus({ preventScroll: true });
      }
    }
  } catch (e) {
    if (e.name === "AbortError" || controller.signal.aborted) return;
    view.removeAttribute("aria-busy");
    view.innerHTML = `<p class="empty" role="alert">${esc(e.message)}</p>`;
  }
}

async function doLogout() {
  try { await api.post("/api/auth/logout"); } catch { /* token may already be invalid */ }
  window.dispatchEvent(new Event("khata:logout"));
}

$("#logout").onclick = doLogout;
$("#mobile-logout").onclick = doLogout;

const quickAdd = () => openTransactionForm(null, () => route());
$("#topbar-add").onclick = quickAdd;
$("#mobile-quick-add").onclick = quickAdd;

$("#global-search").onsubmit = (e) => {
  e.preventDefault();
  const q = $("#global-search-input").value.trim();
  state.txFilters = { q, type: "", category_id: "", start: "", end: "", page: 1 };
  if (location.hash === "#/transactions") route();
  else location.hash = "#/transactions";
};

window.addEventListener("khata:logout", () => {
  auth.clear();
  resetState();
  const searchInput = $("#global-search-input");
  if (searchInput) searchInput.value = "";
  location.hash = "";
  route();
});
window.addEventListener("hashchange", route);
route();
