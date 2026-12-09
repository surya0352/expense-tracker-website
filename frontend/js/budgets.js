import { api, qs } from "./api.js";
import { state } from "./state.js";
import { $, esc, money, round2, shiftMonth, monthBounds, openForm, openConfirm, toast } from "./util.js";

function statusLabel(status) {
  if (status === "exceeded") return "Over Budget";
  if (status === "warning") return "Near Limit";
  return "Safe";
}

function card(b) {
  const left = round2(b.limit_amount - b.spent);
  const note = b.status === "exceeded" ? `Over by ${money(-left)}` : `${money(left)} remaining`;
  const width = Math.min(b.percent, 100);
  const badge = esc((b.category_name || "B").charAt(0).toUpperCase());

  return `
    <article class="budget-card" data-status="${esc(b.status)}">
      <div class="budget-top">
        <div class="budget-title">
          <span class="budget-badge" aria-hidden="true">${badge}</span>
          <strong>${esc(b.category_name)}</strong>
        </div>
        <span class="pill ${esc(b.status)}">${statusLabel(b.status)}</span>
      </div>
      <div class="budget-bar-row">
        <div class="bar" data-status="${esc(b.status)}" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${width}"
          aria-label="${esc(b.category_name)} budget used"><i style="width:${width}%"></i></div>
        <span class="budget-pct">${b.percent}%</span>
      </div>
      <div class="budget-meta">
        <span class="num"><strong>${money(b.spent)}</strong> <span class="muted">/ ${money(b.limit_amount)}</span></span>
        <span class="muted">${note}</span>
      </div>
      <div class="budget-foot">
        <button class="btn small ghost" type="button" data-tx="${esc(b.category_id || "")}">View transactions &rsaquo;</button>
        <div class="budget-foot-actions">
          <button class="btn small ghost" type="button" data-edit="${esc(b.id)}">Edit</button>
          <button class="btn small ghost danger" type="button" data-del="${esc(b.id)}">Delete</button>
        </div>
      </div>
    </article>`;
}

export async function renderBudgets(view, { signal } = {}) {
  const period = state.budgetsPeriod;
  const { start, end, year, month } = monthBounds(period);
  const [budgets, cats] = await Promise.all([
    api.get(`/api/budgets?${qs({ month, year })}`, { signal }),
    api.get("/api/categories?type=expense", { signal }),
  ]);
  if (signal?.aborted) return;

  const used = new Set(budgets.filter((b) => b.category_id).map((b) => String(b.category_id)));
  const hasAll = budgets.some((b) => !b.category_id);
  const free = cats.filter((c) => !used.has(String(c.id)));
  const canAdd = !hasAll || free.length > 0;
  const reload = () => renderBudgets(view, { signal });
  const monthLabel = new Date(year, month - 1, 1).toLocaleDateString("en-IN", { month: "long", year: "numeric" });

  view.innerHTML = `
    <div class="page-head">
      <div>
        <h1>Budgets</h1>
        <p class="sub">${esc(monthLabel)} spending limits</p>
      </div>
      <div class="tools">
        <div class="month-nav" role="group" aria-label="Select month">
          <button class="btn small ghost" id="prev-m" type="button" aria-label="Previous month">&lsaquo;</button>
          <label class="inline"><span class="sr">Month</span><input type="month" id="period" value="${esc(period)}"></label>
          <button class="btn small ghost" id="next-m" type="button" aria-label="Next month">&rsaquo;</button>
        </div>
        <button class="btn" id="copy-prev" type="button">Copy from previous month</button>
        <button class="btn primary" id="add" type="button" ${canAdd ? "" : "disabled"}>+ Set a budget</button>
      </div>
    </div>
    ${budgets.length
      ? `<div class="budget-grid">${budgets.map(card).join("")}</div>`
      : `<section class="panel"><p class="empty">No budgets for ${esc(monthLabel)}. Set a spending limit for a category, or copy budgets from the previous month.</p></section>`}`;

  $("#period").onchange = (e) => { if (e.target.value) { state.budgetsPeriod = e.target.value; reload(); } };
  $("#prev-m").onclick = () => { state.budgetsPeriod = shiftMonth(state.budgetsPeriod, -1); reload(); };
  $("#next-m").onclick = () => { state.budgetsPeriod = shiftMonth(state.budgetsPeriod, 1); reload(); };

  $("#copy-prev").onclick = async () => {
    const btn = $("#copy-prev");
    btn.disabled = true;
    try {
      const res = await api.post("/api/budgets/copy-forward", { month, year });
      if (res.copied === 0 && res.skipped === 0) {
        toast("No budgets found in the previous month");
      } else if (res.copied === 0) {
        toast(`All ${res.skipped} budget${res.skipped === 1 ? "" : "s"} from the previous month already exist`);
      } else {
        toast(`Copied ${res.copied} budget${res.copied === 1 ? "" : "s"}${res.skipped ? ` (${res.skipped} skipped)` : ""}`);
        await reload();
      }
    } catch (e) {
      toast(e.message, true);
    } finally {
      if (btn.isConnected) btn.disabled = false;
    }
  };

  $("#add").onclick = () => {
    const catOptions = [
      ...(!hasAll ? ['<option value="all">All</option>'] : []),
      ...free.map((c) => `<option value="${esc(c.id)}">${esc(c.name)}</option>`),
    ].join("");
    openForm({
      title: "Set a budget",
      submitLabel: "Set budget",
      body: `
        <label>Category<select name="category_id" required>${catOptions}</select></label>
        <label>Monthly limit (₹)<input name="limit_amount" type="number" step="0.01" min="0.01" required></label>`,
      onSubmit: async (d) => {
        await api.post("/api/budgets", {
          category_id: d.category_id === "all" ? null : d.category_id,
          limit_amount: Number(d.limit_amount),
          month,
          year,
        });
        toast("Budget set");
        reload();
      },
    });
  };

  view.querySelectorAll("[data-tx]").forEach((btn) => (btn.onclick = () => {
    state.txFilters = { q: "", type: "expense", category_id: btn.dataset.tx, start, end, page: 1 };
    location.hash = "#/transactions";
  }));

  view.querySelectorAll("[data-edit]").forEach((btn) => (btn.onclick = () => {
    const b = budgets.find((x) => String(x.id) === btn.dataset.edit);
    openForm({
      title: `Edit ${b.category_name} budget`,
      submitLabel: "Save changes",
      body: `<label>Monthly limit (₹)<input name="limit_amount" type="number" step="0.01" min="0.01" required value="${b.limit_amount}"></label>`,
      onSubmit: async (d) => {
        await api.put(`/api/budgets/${b.id}`, { limit_amount: Number(d.limit_amount) });
        toast("Changes saved");
        reload();
      },
    });
  }));

  view.querySelectorAll("[data-del]").forEach((btn) => (btn.onclick = () => {
    const b = budgets.find((x) => String(x.id) === btn.dataset.del);
    openConfirm({
      title: "Delete budget",
      message: `Delete the ${b.category_name} budget for ${monthLabel}?`,
      onConfirm: async () => {
        await api.del(`/api/budgets/${b.id}`);
        toast("Budget deleted");
        await reload();
      },
    });
  }));
}
