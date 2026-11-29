/**
 * Calendar-safe YYYY-MM-DD and YYYY-MM date helpers (timezone-independent).
 */

const pad2 = (n) => String(n).padStart(2, '0');

function daysInMonth(year, month) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function isValidDateISO(str) {
  if (typeof str !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(str)) return false;
  const [y, m, d] = str.split('-').map(Number);
  if (m < 1 || m > 12 || d < 1) return false;
  return d <= daysInMonth(y, m);
}

function todayISO(now = new Date()) {
  return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
}

function monthRange(year, month) {
  const ym = `${year}-${pad2(month)}`;
  return {
    start: `${ym}-01`,
    end: `${ym}-${pad2(daysInMonth(year, month))}`,
  };
}

function addMonths(year, month, delta) {
  const idx = year * 12 + (month - 1) + delta;
  return { year: Math.floor(idx / 12), month: (idx % 12) + 1 };
}

function monthLabel(year, month) {
  const dt = new Date(Date.UTC(year, month - 1, 1));
  return dt.toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' });
}

function advanceDate(iso, frequency, anchorDay = null) {
  const [y, m, d] = iso.split('-').map(Number);
  if (frequency === 'daily') {
    const dt = new Date(Date.UTC(y, m - 1, d + 1));
    return `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`;
  }
  if (frequency === 'weekly') {
    const dt = new Date(Date.UTC(y, m - 1, d + 7));
    return `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`;
  }
  if (frequency === 'monthly') {
    const target = addMonths(y, m, 1);
    const desiredDay = anchorDay || d;
    const clamped = Math.min(desiredDay, daysInMonth(target.year, target.month));
    return `${target.year}-${pad2(target.month)}-${pad2(clamped)}`;
  }
  if (frequency === 'yearly') {
    const targetYear = y + 1;
    const desiredDay = anchorDay || d;
    const clamped = Math.min(desiredDay, daysInMonth(targetYear, m));
    return `${targetYear}-${pad2(m)}-${pad2(clamped)}`;
  }
  throw new Error(`Unsupported frequency: ${frequency}`);
}

module.exports = {
  daysInMonth,
  isValidDateISO,
  todayISO,
  monthRange,
  addMonths,
  monthLabel,
  advanceDate,
};
