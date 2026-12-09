import { api, auth } from "./api.js";
import { state } from "./state.js";
import { $, esc, typeLabel, openForm, openConfirm, toast } from "./util.js";

export async function renderSettings(view, { signal } = {}) {
  const cats = await api.get("/api/categories", { signal });
  if (signal?.aborted) return;

  const list = (type) => cats.filter((c) => c.type === type).map((c) => `
    <li>
      <span>${esc(c.name)}</span>
      <span class="cat-actions">
        <button class="btn small ghost" data-rename="${esc(c.id)}" aria-label="Rename ${esc(c.name)}">Rename</button>
        <button class="btn small ghost danger" data-del="${esc(c.id)}" aria-label="Delete ${esc(c.name)}">Delete</button>
      </span>
    </li>`).join("");

  const reload = () => renderSettings(view, { signal });

  view.innerHTML = `
    <div class="page-head"><h1>Settings</h1></div>
    <div class="stack">
      <section class="panel">
        <h2>Profile</h2>
        <form id="profile" class="form-grid">
          <label>Name<input name="name" required maxlength="100" value="${esc(state.user.name)}"></label>
          <label>Email<input value="${esc(state.user.email)}" disabled></label>
          <label>Opening balance (₹)
            <input name="opening_balance" type="number" step="0.01" value="${state.user.opening_balance}">
            <small class="muted">What you had before your first transaction. Your current balance starts from this amount.</small>
          </label>
          <p class="form-error" role="alert"></p>
          <button class="btn primary" type="submit">Save profile</button>
        </form>
      </section>

      <section class="panel">
        <h2>Categories</h2>
        <div class="cat-cols">
          <div><h3>Expense</h3><ul>${list("expense") || '<li class="muted">None</li>'}</ul></div>
          <div><h3>Income</h3><ul>${list("income") || '<li class="muted">None</li>'}</ul></div>
          <div><h3>Money Return</h3><ul>${list("money_return") || '<li class="muted">None</li>'}</ul></div>
        </div>
        <form id="add-cat" class="add-cat">
          <label>New category<input name="name" required maxlength="50"></label>
          <label>Type<select name="type"><option value="expense">Expense</option><option value="income">Income</option><option value="money_return">Money Return</option></select></label>
          <button class="btn primary" type="submit">Add category</button>
        </form>
        <p class="form-error" id="cat-error" role="alert"></p>
      </section>

      <section class="panel">
        <h2>Password</h2>
        <form id="pw" class="form-grid">
          <label>Current password<input name="current_password" type="password" required autocomplete="current-password" maxlength="72"></label>
          <label>New password<input name="new_password" type="password" required minlength="8" maxlength="72" autocomplete="new-password"></label>
          <p class="form-error" role="alert"></p>
          <button class="btn primary" type="submit">Change password</button>
        </form>
      </section>
    </div>`;

  const submit = (form, errEl, action) => {
    const btn = form.querySelector('button[type="submit"]');
    form.onsubmit = async (e) => {
      e.preventDefault();
      errEl.textContent = "";
      if (btn) { btn.disabled = true; btn.setAttribute("aria-busy", "true"); }
      try {
        await action(Object.fromEntries(new FormData(form)));
      } catch (ex) {
        errEl.textContent = ex.message;
      } finally {
        if (btn && btn.isConnected) { btn.disabled = false; btn.removeAttribute("aria-busy"); }
      }
    };
  };

  const profile = $("#profile");
  submit(profile, $(".form-error", profile), async (d) => {
    state.user = await api.put("/api/auth/me", {
      name: d.name,
      opening_balance: d.opening_balance === "" ? 0 : Number(d.opening_balance),
    });
    toast("Profile saved");
  });

  const pw = $("#pw");
  submit(pw, $(".form-error", pw), async (d) => {
    const res = await api.post("/api/auth/change-password", d);
    if (res?.access_token) auth.set(res.access_token);
    pw.reset();
    toast("Password updated");
  });

  submit($("#add-cat"), $("#cat-error"), async (d) => {
    await api.post("/api/categories", { name: d.name, type: d.type });
    toast("Category added");
    reload();
  });

  view.querySelectorAll("[data-rename]").forEach((b) => (b.onclick = () => {
    const cat = cats.find((c) => String(c.id) === b.dataset.rename);
    openForm({
      title: `Rename ${typeLabel(cat.type).toLowerCase()} category`,
      submitLabel: "Save name",
      body: `<label>Category name<input name="name" required maxlength="50" value="${esc(cat.name)}"></label>`,
      onSubmit: async (d) => {
        await api.put(`/api/categories/${cat.id}`, { name: d.name });
        toast("Category renamed");
        reload();
      },
    });
  }));

  view.querySelectorAll("[data-del]").forEach((b) => (b.onclick = () => {
    const cat = cats.find((c) => String(c.id) === b.dataset.del);
    openConfirm({
      title: "Delete category",
      message: `Delete the "${cat.name}" (${typeLabel(cat.type)}) category?`,
      onConfirm: async () => {
        await api.del(`/api/categories/${cat.id}`);
        toast("Category deleted");
        await reload();
      },
    });
  }));
}
