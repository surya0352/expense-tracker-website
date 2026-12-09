import { api, qs } from "./api.js";
import { state } from "./state.js";
import { $, esc, money, signedMoney, typeLabel, fmtDate, today, openForm, openConfirm, toast } from "./util.js";

const PAGE_SIZE = 15;

/** Add (tx = null) or edit a transaction in a dialog. Also used by the dashboard. */
export async function openTransactionForm(tx, onSaved) {
  const cats = await api.get("/api/categories");
  const options = (type, selected) => {
    const filtered = cats.filter((c) => c.type === type);
    if (!filtered.length) {
      return `<option value="" disabled selected>No ${esc(typeLabel(type).toLowerCase())} categories — create one in Settings</option>`;
    }
    return filtered
      .map((c) => `<option value="${esc(c.id)}"${String(c.id) === String(selected) ? " selected" : ""}>${esc(c.name)}</option>`)
      .join("");
  };
  const type0 = tx ? tx.type : "expense";
  const selectedByType = {
    expense: "",
    income: "",
    money_return: "",
    [type0]: tx ? String(tx.category_id) : "",
  };

  const recurSection = tx ? "" : `
    <div class="recur-box">
      <label class="inline"><input type="checkbox" name="is_recurring" id="tx-recur-toggle"> Repeat automatically (recurring)</label>
      <div id="tx-recur-fields" hidden style="display:grid;gap:.65rem;">
        <label>Frequency
          <select name="frequency" id="tx-recur-freq">
            <option value="monthly">Monthly</option>
            <option value="weekly">Weekly</option>
            <option value="daily">Daily</option>
            <option value="yearly">Yearly</option>
          </select>
        </label>
        <label>End date <span class="muted">(optional)</span>
          <input name="end_date" id="tx-recur-end" type="date">
        </label>
      </div>
    </div>`;

  const dlg = openForm({
    title: tx ? "Edit transaction" : "Add transaction",
    submitLabel: tx ? "Save changes" : "Add transaction",
    body: `
      <fieldset class="seg"><legend class="sr">Type</legend>
        <label><input type="radio" name="type" value="expense" ${type0 === "expense" ? "checked" : ""}><span>Expense</span></label>
        <label><input type="radio" name="type" value="income" ${type0 === "income" ? "checked" : ""}><span>Income</span></label>
        <label><input type="radio" name="type" value="money_return" ${type0 === "money_return" ? "checked" : ""}><span>Money Return</span></label>
      </fieldset>
      <label>Category<select name="category_id" required>${options(type0, tx && tx.category_id)}</select></label>
      <label>Amount (₹)<input name="amount" type="number" step="0.01" min="0.01" required value="${tx ? tx.amount : ""}"></label>
      <label>Date<input name="transaction_date" type="date" required value="${tx ? esc(tx.transaction_date) : today()}"></label>
      <label>Note <span class="muted">(optional)</span><input name="description" maxlength="255" value="${esc(tx ? tx.description : "")}"></label>
      ${recurSection}`,
    onSubmit: async (d) => {
      if (!d.category_id) throw new Error("Please select a category first.");
      if (!tx && d.is_recurring) {
        await api.post("/api/recurring", {
          category_id: d.category_id,
          amount: Number(d.amount),
          type: d.type,
          start_date: d.transaction_date,
          end_date: d.end_date || null,
          frequency: d.frequency || "monthly",
          description: d.description || "",
        });
        toast("Recurring rule created");
      } else {
        const body = {
          category_id: d.category_id,
          amount: Number(d.amount),
          type: d.type,
          transaction_date: d.transaction_date,
          description: d.description || "",
        };
        if (tx) await api.put(`/api/transactions/${tx.id}`, body);
        else await api.post("/api/transactions", body);
        toast(tx ? "Changes saved" : "Transaction added");
      }
      if (onSaved) onSaved();
    },
  });

  const catSelect = dlg.querySelector('select[name="category_id"]');
  let currentType = type0;
  dlg.querySelectorAll('input[name="type"]').forEach((r) => {
    r.onchange = () => {
      selectedByType[currentType] = catSelect.value;
      currentType = r.value;
      catSelect.innerHTML = options(r.value, selectedByType[r.value]);
    };
  });

  const recurToggle = dlg.querySelector("#tx-recur-toggle");
  const recurFields = dlg.querySelector("#tx-recur-fields");
  if (recurToggle && recurFields) {
    recurToggle.onchange = () => { recurFields.hidden = !recurToggle.checked; };
  }
}

export async function renderTransactions(view, { signal } = {}) {
  const filters = state.txFilters;
  const cats = await api.get("/api/categories", { signal });
  if (signal?.aborted) return;

  view.innerHTML = `
    <div class="page-head">
      <h1>Transactions</h1>
      <div class="tools">
        <button class="btn" id="export" type="button">Export CSV</button>
        <button class="btn primary" id="add" type="button">Add transaction</button>
      </div>
    </div>
    <form class="filters" id="filters">
      <label>Search notes<input name="q" type="search" maxlength="100" placeholder="e.g. lunch, rent"></label>
      <label>Type<select name="type"><option value="">All</option><option value="expense">Expense</option><option value="income">Income</option><option value="money_return">Money Return</option></select></label>
      <label>Category<select name="category_id"><option value="">All</option>
        ${cats.map((c) => `<option value="${esc(c.id)}">${esc(c.name)} (${esc(typeLabel(c.type))})</option>`).join("")}</select></label>
      <label>From<input name="start" type="date"></label>
      <label>To<input name="end" type="date"></label>
      <button class="btn ghost" id="clear-filters" type="button">Clear</button>
    </form>
    <section class="panel" id="tx-list"></section>`;

  const form = $("#filters");
  Object.keys(filters).forEach((k) => { if (form.elements[k]) form.elements[k].value = filters[k]; });
  const sync = () => {
    ["q", "type", "category_id", "start", "end"].forEach((k) => (filters[k] = form.elements[k].value));
    filters.page = 1;
  };

  let loadAbort = null;
  let searchTimer = null;

  const load = async () => {
    const list = $("#tx-list");
    if (!list) return;
    if (filters.start && filters.end && filters.end < filters.start) {
      list.innerHTML = `<p class="form-error" role="alert">The "To" date cannot be earlier than the "From" date.</p>`;
      return;
    }
    if (loadAbort) loadAbort.abort();
    loadAbort = new AbortController();
    const combinedSignal = signal
      ? AbortSignal.any([signal, loadAbort.signal])
      : loadAbort.signal;

    const data = await api.get(`/api/transactions?${qs({ ...filters, page_size: PAGE_SIZE })}`, { signal: combinedSignal });
    if (combinedSignal.aborted) return;

    if (data.items.length === 0 && filters.page > 1) {
      filters.page -= 1;
      return load();
    }
    const pages = Math.max(1, Math.ceil(data.total / PAGE_SIZE));

    if (data.items.length === 0) {
      list.innerHTML = `<p class="empty">No transactions found. Add one, or widen the filters.</p>`;
      return;
    }
    list.innerHTML = `
      <div class="table-wrap"><table>
        <thead><tr><th>Date</th><th>Category</th><th>Note</th><th class="num">Amount</th><th><span class="sr">Actions</span></th></tr></thead>
        <tbody>${data.items.map((t) => `
          <tr>
            <td data-label="Date" class="nowrap">${fmtDate(t.transaction_date, true)}</td>
            <td data-label="Category">${esc(t.category_name)}${t.type === "money_return" ? '<span class="pill return">Money Return</span>' : ""}${t.recurring_id ? '<span class="pill">Recurring</span>' : ""}</td>
            <td data-label="Note">${t.description ? esc(t.description) : '<span class="muted">No note</span>'}</td>
            <td data-label="Amount" class="num ${t.type === "income" || t.type === "money_return" ? "pos" : "neg"}">${signedMoney(t.amount, t.type)}</td>
            <td class="actions">
              <button class="btn small ghost" data-edit="${esc(t.id)}">Edit</button>
              <button class="btn small ghost danger" data-del="${esc(t.id)}">Delete</button>
            </td>
          </tr>`).join("")}
        </tbody></table></div>
      <div class="pager">
        <span>${data.total} transaction${data.total === 1 ? "" : "s"}</span>
        <span>
          <button class="btn small" id="prev" ${filters.page <= 1 ? "disabled" : ""}>Previous</button>
          Page ${filters.page} of ${pages}
          <button class="btn small" id="next" ${filters.page >= pages ? "disabled" : ""}>Next</button>
        </span>
      </div>`;

    $("#prev", list).onclick = () => { filters.page -= 1; load(); };
    $("#next", list).onclick = () => { filters.page += 1; load(); };
    list.querySelectorAll("[data-edit]").forEach((b) => (b.onclick = () =>
      openTransactionForm(data.items.find((t) => String(t.id) === b.dataset.edit), load)));
    list.querySelectorAll("[data-del]").forEach((b) => (b.onclick = () => {
      const t = data.items.find((x) => String(x.id) === b.dataset.del);
      openConfirm({
        title: "Delete transaction",
        message: `Delete this ${typeLabel(t.type).toLowerCase()} of ${money(t.amount)} (${t.category_name})?`,
        onConfirm: async () => {
          await api.del(`/api/transactions/${t.id}`);
          toast("Transaction deleted");
          await load();
        },
      });
    }));
  };

  form.elements.q.oninput = () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => { sync(); load().catch((e) => { if (e.name !== "AbortError") toast(e.message, true); }); }, 260);
  };
  form.onchange = (e) => {
    if (e.target.name === "q") return;
    sync();
    load().catch((e) => { if (e.name !== "AbortError") toast(e.message, true); });
  };
  form.onsubmit = (e) => {
    e.preventDefault();
    clearTimeout(searchTimer);
    sync();
    load().catch((e) => { if (e.name !== "AbortError") toast(e.message, true); });
  };
  $("#clear-filters").onclick = () => {
    form.reset();
    sync();
    load().catch((e) => { if (e.name !== "AbortError") toast(e.message, true); });
  };

  $("#add").onclick = () => openTransactionForm(null, load);
  $("#export").onclick = async () => {
    try {
      const { page, ...f } = filters;
      const res = await api.raw(`/api/transactions/export/csv?${qs(f)}`);
      const a = document.createElement("a");
      a.href = URL.createObjectURL(await res.blob());
      a.download = "transactions.csv";
      a.click();
      URL.revokeObjectURL(a.href);
    } catch (e) { toast(e.message, true); }
  };
  await load();
}
