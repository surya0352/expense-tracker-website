import { api, qs } from "./api.js";
import { state } from "./state.js";
import { $, esc, money, signedMoney, round2, shiftMonth, monthBounds, fmtDate } from "./util.js";
import { openTransactionForm } from "./transactions.js";

let charts = [];
const PALETTE = ["#3b82f6", "#f97316", "#a855f7", "#10b981", "#ec4899", "#eab308", "#06b6d4", "#64748b"];

function statusLabel(status) {
  if (status === "exceeded") return "Over Budget";
  if (status === "warning") return "Near Limit";
  return "Safe";
}

function budgetCards(budgets) {
  if (!budgets.length) {
    return `<p class="empty">No budgets set for this month. <a href="#/budgets">Set a budget</a></p>`;
  }
  return `<div class="budget-grid">${budgets.slice(0, 4).map((b) => {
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
          <div class="bar" data-status="${esc(b.status)}" role="progressbar" aria-valuemin="0" aria-valuemax="100"
            aria-valuenow="${width}" aria-label="${esc(b.category_name)} budget used"><i style="width:${width}%"></i></div>
          <span class="budget-pct">${b.percent}%</span>
        </div>
        <div class="budget-meta">
          <span class="num">${money(b.spent)} / <span class="muted">${money(b.limit_amount)}</span></span>
        </div>
      </article>`;
  }).join("")}</div>`;
}

function recentRows(recent) {
  if (!recent.length) return `<p class="empty">Nothing recorded yet. Use Add transaction to log your first income or expense.</p>`;
  return `<div class="table-wrap"><table>
    <thead><tr><th>Date</th><th>Category</th><th>Note</th><th class="num">Amount</th></tr></thead>
    <tbody>${recent.map((t) => `
      <tr>
        <td data-label="Date" class="nowrap">${fmtDate(t.transaction_date)}</td>
        <td data-label="Category">${esc(t.category_name)}${t.type === "money_return" ? '<span class="pill return">Money Return</span>' : ""}${t.recurring_id ? '<span class="pill">Recurring</span>' : ""}</td>
        <td data-label="Note">${t.description ? esc(t.description) : '<span class="muted">No note</span>'}</td>
        <td data-label="Amount" class="num ${t.type === "income" || t.type === "money_return" ? "pos" : "neg"}">${signedMoney(t.amount, t.type)}</td>
      </tr>`).join("")}
    </tbody></table></div>`;
}

export async function renderDashboard(view, { signal } = {}) {
  const period = state.dashboardPeriod;
  const { start, end, year, month } = monthBounds(period);
  const [sum, cat, monthly, budgets] = await Promise.all([
    api.get(`/api/dashboard/summary?${qs({ start, end })}`, { signal }),
    api.get(`/api/reports/category?${qs({ start, end })}`, { signal }),
    api.get(`/api/reports/monthly?${qs({ months: 6, end_month: period })}`, { signal }),
    api.get(`/api/budgets?${qs({ month, year })}`, { signal }),
  ]);
  if (signal?.aborted) return;

  charts.forEach((c) => c.destroy());
  charts = [];

  const monthLabel = new Date(year, month - 1, 1).toLocaleDateString("en-IN", { month: "long", year: "numeric" });
  const spentPct = sum.income > 0 ? Math.round((sum.expenses / sum.income) * 100) : null;
  const savingsRate = sum.income > 0 ? round2((sum.net_savings / sum.income) * 100) : null;
  const saveClass = sum.net_savings > 0 ? "pos" : sum.net_savings < 0 ? "neg" : "";

  view.innerHTML = `
    <div class="page-head">
      <div>
        <h1>Dashboard</h1>
        <p class="sub">Your financial overview at a glance</p>
      </div>
      <div class="tools">
        <div class="month-nav" role="group" aria-label="Select month">
          <button class="btn small ghost" id="prev-m" type="button" aria-label="Previous month">&lsaquo;</button>
          <label class="inline"><span class="sr">Month</span><input type="month" id="period" value="${esc(period)}"></label>
          <button class="btn small ghost" id="next-m" type="button" aria-label="Next month">&rsaquo;</button>
        </div>
        <button class="btn primary" id="add" type="button">+ Add transaction</button>
      </div>
    </div>

    <section class="kpi-grid" aria-label="Summary for ${esc(monthLabel)}">
      <article class="kpi">
        <div class="kpi-head">
          <span class="kpi-label">Cash Balance</span>
          <span class="kpi-icon" aria-hidden="true">₹</span>
        </div>
        <strong class="kpi-value ${sum.balance < 0 ? "neg" : ""}">${money(sum.balance)}</strong>
        <div class="kpi-foot">Opening balance + all income − expenses</div>
      </article>

      <article class="kpi tint-income">
        <div class="kpi-head">
          <span class="kpi-label">Monthly Income</span>
          <span class="kpi-icon" aria-hidden="true">↗</span>
        </div>
        <strong class="kpi-value pos">${money(sum.income)}</strong>
        <div class="kpi-foot">${esc(monthLabel)}${sum.money_return > 0 ? ` · +${money(sum.money_return)} returned` : ""}</div>
      </article>

      <article class="kpi tint-expense">
        <div class="kpi-head">
          <span class="kpi-label">Monthly Spending</span>
          <span class="kpi-icon" aria-hidden="true">↙</span>
        </div>
        <strong class="kpi-value neg">${money(sum.expenses)}</strong>
        <div class="kpi-foot">${spentPct === null
          ? (sum.expenses > 0 ? "No income recorded this month" : `No spending in ${esc(monthLabel)}`)
          : `${spentPct}% of monthly income`}</div>
      </article>

      <article class="kpi tint-savings">
        <div class="kpi-head">
          <span class="kpi-label">Net Savings</span>
          <span class="kpi-icon" aria-hidden="true">%</span>
        </div>
        <strong class="kpi-value ${saveClass}">${money(sum.net_savings)}</strong>
        <div class="kpi-foot">
          ${savingsRate === null
            ? "Based on this month"
            : `<span class="rate-pill ${savingsRate >= 0 ? "pos" : "neg"}">${savingsRate}% savings rate</span>`}
        </div>
      </article>
    </section>

    <div class="grid">
      <section class="panel">
        <div class="panel-head">
          <div>
            <h2>Monthly Income vs Expenses</h2>
            <p>Last 6 months comparison</p>
          </div>
        </div>
        <div class="chart-box"><canvas id="c-monthly" role="img" aria-label="Bar chart comparing income and expenses for each of the last six months"></canvas></div>
        <table class="sr">
          <caption>Monthly income and expenses</caption>
          <thead><tr><th>Month</th><th>Income</th><th>Expenses</th></tr></thead>
          <tbody>${monthly.map((m) => `<tr><td>${esc(m.label)}</td><td>${money(m.income)}</td><td>${money(m.expenses)}</td></tr>`).join("")}</tbody>
        </table>
      </section>

      <section class="panel">
        <div class="panel-head">
          <div>
            <h2>Spend by Category</h2>
            <p>Click a category to view transactions</p>
          </div>
          ${cat.items.length ? `<strong class="num">${money(cat.total)}</strong>` : ""}
        </div>
        ${cat.items.length
          ? `<div class="cat-split">
               <div class="cat-ring-wrap">
                 <canvas id="c-cat" role="img" aria-label="Doughnut chart of expenses by category"></canvas>
                 <div class="cat-center" aria-hidden="true">
                   <strong>${cat.items.length}</strong>
                   <small>Categor${cat.items.length === 1 ? "y" : "ies"}</small>
                 </div>
               </div>
               <ul class="cat-rank">
                 ${cat.items.slice(0, 5).map((i, idx) => `
                   <li>
                     <button type="button" class="cat-rank-item" data-cat-filter="${esc(i.category_id)}">
                       <span class="cat-rank-left">
                         <span class="cat-dot" style="background:${PALETTE[idx % PALETTE.length]}"></span>
                         <span>
                           <span class="cat-rank-name">${esc(i.category)}</span>
                           <span class="cat-rank-amt">${money(i.total)}</span>
                         </span>
                       </span>
                       <span class="cat-rank-pct">${i.percent}%</span>
                     </button>
                   </li>`).join("")}
               </ul>
             </div>
             <table class="sr">
               <caption>Spending by category for ${esc(monthLabel)}</caption>
               <thead><tr><th>Category</th><th>Amount</th><th>Percent</th></tr></thead>
               <tbody>${cat.items.map((i) => `<tr><td>${esc(i.category)}</td><td>${money(i.total)}</td><td>${i.percent}%</td></tr>`).join("")}</tbody>
             </table>`
          : `<p class="empty">No expenses recorded for ${esc(monthLabel)}.</p>`}
      </section>

      <section class="panel wide">
        <div class="panel-head">
          <div>
            <h2>Budget Summary</h2>
            <p>${esc(monthLabel)} spending limits</p>
          </div>
          <a class="panel-link" href="#/budgets">Manage budgets &rarr;</a>
        </div>
        ${budgetCards(budgets)}
      </section>

      <section class="panel wide">
        <div class="panel-head">
          <div>
            <h2>Recent Transactions</h2>
            <p>Your latest 5 entries</p>
          </div>
          <a class="panel-link" href="#/transactions">See all &rarr;</a>
        </div>
        ${recentRows(sum.recent)}
      </section>
    </div>`;

  const reload = () => renderDashboard(view, { signal });
  $("#period").onchange = (e) => { if (e.target.value) { state.dashboardPeriod = e.target.value; reload(); } };
  $("#prev-m").onclick = () => { state.dashboardPeriod = shiftMonth(state.dashboardPeriod, -1); reload(); };
  $("#next-m").onclick = () => { state.dashboardPeriod = shiftMonth(state.dashboardPeriod, 1); reload(); };
  $("#add").onclick = () => openTransactionForm(null, reload);

  view.querySelectorAll("[data-cat-filter]").forEach((btn) => {
    btn.onclick = () => {
      state.txFilters = { q: "", type: "expense", category_id: btn.dataset.catFilter, start, end, page: 1 };
      location.hash = "#/transactions";
    };
  });

  if (!window.Chart) {
    document.querySelectorAll(".chart-box, .cat-ring-wrap").forEach((b) => (b.innerHTML = `<p class="empty">Charts could not load. Check your internet connection and refresh.</p>`));
    return;
  }
  Chart.defaults.font.family = '"Figtree", system-ui, sans-serif';
  const rupees = (v) => "₹" + Number(v).toLocaleString("en-IN");

  const hasReturns = monthly.some((m) => m.money_return > 0);
  charts.push(new Chart($("#c-monthly"), {
    type: "bar",
    data: {
      labels: monthly.map((m) => m.label),
      datasets: [
        { label: "Income", data: monthly.map((m) => m.income), backgroundColor: "#10b981", borderRadius: 6, barPercentage: 0.72 },
        { label: "Expenses", data: monthly.map((m) => m.expenses), backgroundColor: "#ef4444", borderRadius: 6, barPercentage: 0.72 },
        ...(hasReturns ? [{ label: "Money Return", data: monthly.map((m) => m.money_return), backgroundColor: "#2563eb", borderRadius: 6, barPercentage: 0.72 }] : []),
      ],
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: {
        legend: { position: "bottom", labels: { usePointStyle: true, boxWidth: 8 } },
        tooltip: { callbacks: { label: (c) => `${c.dataset.label}: ${money(c.parsed.y)}` } },
      },
      scales: {
        x: { grid: { display: false } },
        y: { beginAtZero: true, border: { display: false }, grid: { color: "#f1f5f9" }, ticks: { callback: rupees } },
      },
    },
  }));

  if (cat.items.length) {
    charts.push(new Chart($("#c-cat"), {
      type: "doughnut",
      data: {
        labels: cat.items.map((i) => `${i.category} (${i.percent}%)`),
        datasets: [{
          data: cat.items.map((i) => i.total),
          backgroundColor: cat.items.map((_, i) => PALETTE[i % PALETTE.length]),
          borderWidth: 2,
          borderColor: "#ffffff",
        }],
      },
      options: {
        responsive: true, maintainAspectRatio: false, cutout: "70%",
        onClick: (_evt, elements) => {
          if (elements.length > 0) {
            const item = cat.items[elements[0].index];
            if (item) {
              state.txFilters = { q: "", type: "expense", category_id: String(item.category_id), start, end, page: 1 };
              location.hash = "#/transactions";
            }
          }
        },
        plugins: {
          legend: { display: false },
          tooltip: { callbacks: { label: (c) => `${c.label}: ${money(c.parsed)}` } },
        },
      },
    }));
  }
}
