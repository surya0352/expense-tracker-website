export const $ = (sel, root = document) => root.querySelector(sel);

// Every value from a user or the server must go through esc() before HTML interpolation.
export const esc = (v) =>
  String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

const inr = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 });
export const money = (n) => {
  const v = round2(n);
  if (v < 0) return `−${inr.format(Math.abs(v))}`;
  return inr.format(v);
};

export const signedMoney = (n, type) =>
  `${type === "income" || type === "money_return" ? "+" : "−"}${inr.format(Math.abs(round2(n)))}`;

export const typeLabel = (type) =>
  type === "money_return" ? "Money Return" : type === "income" ? "Income" : "Expense";

const pad = (n) => String(n).padStart(2, "0");
export const monthStr = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
export const today = () => { const d = new Date(); return `${monthStr(d)}-${pad(d.getDate())}`; };

export function shiftMonth(ym, delta) {
  const [year, month] = ym.split("-").map(Number);
  const idx = year * 12 + (month - 1) + delta;
  const ny = Math.floor(idx / 12);
  const nm = (idx % 12) + 1;
  return `${ny}-${pad(nm)}`;
}

export function monthBounds(ym) {
  const [year, month] = ym.split("-").map(Number);
  const last = new Date(year, month, 0).getDate();
  return { start: `${ym}-01`, end: `${ym}-${pad(last)}`, year, month };
}

export const fmtDate = (iso, withYear = false) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString("en-IN", { day: "2-digit", month: "short", ...(withYear && { year: "numeric" }) });

let toastTimer;
export function toast(message, isError = false) {
  const el = $("#toast");
  el.setAttribute("role", isError ? "alert" : "status");
  el.setAttribute("aria-live", isError ? "assertive" : "polite");
  el.textContent = message;
  el.className = `show${isError ? " error" : ""}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.className = "";
    el.textContent = "";
  }, 3400);
}

function showAccessibleDialog(html, onReady) {
  const dlg = $("#dlg");
  const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  dlg.innerHTML = html;
  dlg.onclose = () => {
    dlg.innerHTML = "";
    if (opener && opener.isConnected) opener.focus();
  };
  dlg.showModal();
  if (onReady) onReady(dlg);
  const firstInput = dlg.querySelector("input:not([type=hidden]), select, button.primary");
  if (firstInput) firstInput.focus();
  return dlg;
}

/** Opens the shared <dialog> with a form. onSubmit receives the form values; throw to show an error. */
export function openForm({ title, body, submitLabel = "Save", onSubmit }) {
  return showAccessibleDialog(
    `<form class="dlg-form">
      <h2 id="dlg-title">${esc(title)}</h2>
      ${body}
      <p class="form-error" role="alert"></p>
      <div class="dlg-actions">
        <button type="button" class="btn ghost" data-close>Cancel</button>
        <button class="btn primary" type="submit">${esc(submitLabel)}</button>
      </div>
    </form>`,
    (dlg) => {
      const form = $("form", dlg);
      const submitBtn = $('button[type="submit"]', dlg);
      $("[data-close]", dlg).onclick = () => dlg.close();
      form.onsubmit = async (e) => {
        e.preventDefault();
        const err = $(".form-error", dlg);
        err.textContent = "";
        submitBtn.disabled = true;
        submitBtn.setAttribute("aria-busy", "true");
        try {
          await onSubmit(Object.fromEntries(new FormData(form)));
          dlg.close();
        } catch (ex) {
          err.textContent = ex.message;
        } finally {
          if (dlg.open) {
            submitBtn.disabled = false;
            submitBtn.removeAttribute("aria-busy");
          }
        }
      };
    }
  );
}

/** Accessible confirmation modal replacing window.confirm(). */
export function openConfirm({ title, message, confirmLabel = "Delete", danger = true, onConfirm }) {
  return showAccessibleDialog(
    `<div class="dlg-form">
      <h2 id="dlg-title">${esc(title)}</h2>
      <p style="margin:0">${esc(message)}</p>
      <p class="form-error" role="alert"></p>
      <div class="dlg-actions">
        <button type="button" class="btn ghost" data-close>Cancel</button>
        <button type="button" class="btn ${danger ? "danger" : "primary"}" data-confirm>${esc(confirmLabel)}</button>
      </div>
    </div>`,
    (dlg) => {
      const confirmBtn = $("[data-confirm]", dlg);
      $("[data-close]", dlg).onclick = () => dlg.close();
      confirmBtn.onclick = async () => {
        const err = $(".form-error", dlg);
        err.textContent = "";
        confirmBtn.disabled = true;
        confirmBtn.setAttribute("aria-busy", "true");
        try {
          await onConfirm();
          dlg.close();
        } catch (ex) {
          err.textContent = ex.message;
          confirmBtn.disabled = false;
          confirmBtn.removeAttribute("aria-busy");
        }
      };
    }
  );
}
