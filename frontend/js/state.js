const pad = (n) => String(n).padStart(2, "0");
const defaultMonth = () => {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
};

export const state = {
  user: null,
  dashboardPeriod: defaultMonth(),
  budgetsPeriod: defaultMonth(),
  txFilters: { q: "", type: "", category_id: "", start: "", end: "", page: 1 },
};

export function resetState() {
  state.user = null;
  state.dashboardPeriod = defaultMonth();
  state.budgetsPeriod = defaultMonth();
  state.txFilters = { q: "", type: "", category_id: "", start: "", end: "", page: 1 };
}
