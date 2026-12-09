import { api } from "./api.js";
import { $, esc, signedMoney, typeLabel, fmtDate, today, openForm, openConfirm, toast } from "./util.js";

const FREQ_LABEL = { daily: "Daily", weekly: "Weekly", monthly: "Monthly", yearly: "Yearly" };

async function openRecurringForm(rule, onSaved) {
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
  const type0 = rule ? rule.type : "expense";
  const selectedByType = {
    expense: "",
    income: "",
    money_return: "",
    [type0]: rule ? String(rule.category_id) : "",
  };

  const dlg = openForm({
    title: rule ? "Edit recurring rule" : "Add recurring rule",
    submitLabel: rule ? "Save changes" : "Create rule",
    body: `
      <fieldset class="seg"><legend class="sr">Type</legend>
        <label><input type="radio" name="type" value="expense" ${type0 === "expense" ? "checked" : ""}><span>Expense</span></label>
        <label><input type="radio" name="type" value="income" ${type0 === "income" ? "checked" : ""}><span>Income</span></label>
        <label><input type="radio" name="type" value="money_return" ${type0 === "money_return" ? "checked" : ""}><span>Money Return</span></label>
      </fieldset>
      <label>Category<select name="category_id" required>${options(type0, rule && rule.category_id)}</select></label>
      <label>Amount (₹)<input name="amount" type="number" step="0.01" min="0.01" required value="${rule ? rule.amount : ""}"></label>
      <label>Frequency
        <select name="frequency" required>
          ${Object.entries(FREQ_LABEL).map(([val, lbl]) =>
            `<option value="${val}"${(rule?.frequency || "monthly") === val ? " selected" : ""}>${lbl}</option>`
          ).join("")}
        </select>
      </label>
      <label>${rule ? "Next run date" : "Start date"}
        <input name="run_date" type="date" required value="${rule ? esc(rule.next_run_date) : today()}">
      </label>
      <label>End date <span class="muted">(optional)</span>
        <input name="end_date" type="date" value="${rule?.end_date ? esc(rule.end_date) : ""}">
      </label>
      <label>Note <span class="muted">(optional)</span>
        <input name="description" maxlength="255" value="${esc(rule ? rule.description : "")}">
      </label>`,
    onSubmit: async (d) => {
      if (!d.category_id) throw new Error("Please select a category first.");
      if (rule) {
        await api.put(`/api/recurring/${rule.id}`, {
          category_id: d.category_id,
          amount: Number(d.amount),
          type: d.type,
          frequency: d.frequency,
          next_run_date: d.run_date,
          end_date: d.end_date || null,
          description: d.description || "",
        });
        toast("Recurring rule updated");
      } else {
        await api.post("/api/recurring", {
          category_id: d.category_id,
          amount: Number(d.amount),
          type: d.type,
          frequency: d.frequency,
          start_date: d.run_date,
          end_date: d.end_date || null,
          description: d.description || "",
        });
        toast("Recurring rule created");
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
}

export async function renderRecurring(view, { signal } = {}) {
  const rules = await api.get("/api/recurring", { signal });
  if (signal?.aborted) return;
  const reload = () => renderRecurring(view, { signal });

  view.innerHTML = `
    <div class="page-head">
      <h1>Recurring</h1>
      <div class="tools">
        <button class="btn primary" id="add-recur" type="button">Add recurring rule</button>
      </div>
    </div>
    <section class="panel">
      ${rules.length ? `
        <div class="table-wrap"><table>
          <thead><tr><th>Category &amp; Note</th><th>Schedule</th><th>Next run</th><th>Status</th><th class="num">Amount</th><th><span class="sr">Actions</span></th></tr></thead>
          <tbody>${rules.map((r) => `
            <tr>
              <td data-label="Category">
                <strong>${esc(r.category_name)}</strong>${r.type === "money_return" ? '<span class="pill return">Money Return</span>' : ""}
                ${r.description ? `<br><small class="muted">${esc(r.description)}</small>` : ""}
              </td>
              <td data-label="Schedule">${esc(FREQ_LABEL[r.frequency] || r.frequency)}${r.end_date ? `<br><small class="muted nowrap">Until ${fmtDate(r.end_date, true)}</small>` : ""}</td>
              <td data-label="Next run" class="nowrap">${fmtDate(r.next_run_date, true)}${r.last_run_date ? `<br><small class="muted">Last: ${fmtDate(r.last_run_date, true)}</small>` : ""}</td>
              <td data-label="Status"><span class="pill ${r.active ? "active" : "paused"}">${r.active ? "Active" : "Paused"}</span></td>
              <td data-label="Amount" class="num ${r.type === "income" || r.type === "money_return" ? "pos" : "neg"}">${signedMoney(r.amount, r.type)}</td>
              <td class="actions">
                <button class="btn small ghost" data-toggle="${esc(r.id)}">${r.active ? "Pause" : "Resume"}</button>
                <button class="btn small ghost" data-edit="${esc(r.id)}">Edit</button>
                <button class="btn small ghost danger" data-del="${esc(r.id)}">Delete</button>
              </td>
            </tr>`).join("")}
          </tbody></table></div>`
        : `<p class="empty">No recurring rules yet. Automate rent, salary, or subscriptions so transactions are logged on schedule.</p>`}
    </section>`;

  $("#add-recur").onclick = () => openRecurringForm(null, reload);

  view.querySelectorAll("[data-toggle]").forEach((b) => (b.onclick = async () => {
    const r = rules.find((x) => String(x.id) === b.dataset.toggle);
    try {
      await api.put(`/api/recurring/${r.id}`, { active: !r.active });
      toast(r.active ? "Rule paused" : "Rule resumed");
      reload();
    } catch (e) { toast(e.message, true); }
  }));

  view.querySelectorAll("[data-edit]").forEach((b) => (b.onclick = () => {
    const r = rules.find((x) => String(x.id) === b.dataset.edit);
    openRecurringForm(r, reload);
  }));

  view.querySelectorAll("[data-del]").forEach((b) => (b.onclick = () => {
    const r = rules.find((x) => String(x.id) === b.dataset.del);
    openConfirm({
      title: "Delete recurring rule",
      message: `Delete the ${r.frequency} rule for ${r.category_name}? Previously created transactions will be kept.`,
      onConfirm: async () => {
        await api.del(`/api/recurring/${r.id}`);
        toast("Recurring rule deleted");
        await reload();
      },
    });
  }));
}
