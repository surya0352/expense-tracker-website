/**
 * Exact monetary conversion between decimal amounts and integer paise.
 * Avoids IEEE-754 floating-point drift in sums, balances, and budgets.
 */

const MAX_PAISE = 999_999_999_999; // 9,999,999,999.99 (12 digits total, 2 decimal places)

function toPaise(value, { allowZero = false, allowNegative = false, field = 'amount' } = {}) {
  if (value === null || value === undefined || value === '' || typeof value === 'boolean') {
    throw new Error(`${field} is required`);
  }
  const str = typeof value === 'number'
    ? (Number.isFinite(value) ? String(value) : '')
    : String(value).trim();

  if (!/^-?\d+(?:\.\d+)?$/.test(str)) {
    throw new Error(`${field} must be a valid number`);
  }

  const neg = str.startsWith('-');
  const unsigned = neg ? str.slice(1) : str;
  const [wholePart, fracPart = ''] = unsigned.split('.');

  if (fracPart.length > 2) {
    throw new Error(`${field} may have at most 2 decimal places`);
  }

  const paddedFrac = fracPart.padEnd(2, '0');
  const paiseAbs = Number(wholePart) * 100 + Number(paddedFrac);
  if (!Number.isSafeInteger(paiseAbs) || paiseAbs > MAX_PAISE) {
    throw new Error(`${field} exceeds the maximum allowed amount`);
  }

  const paise = neg ? -paiseAbs : paiseAbs;
  if (!allowNegative && paise < 0) {
    throw new Error(`${field} must not be negative`);
  }
  if (!allowZero && paise === 0) {
    throw new Error(`${field} must be greater than zero`);
  }
  return paise;
}

function fromPaise(paise) {
  return Number((Number(paise || 0) / 100).toFixed(2));
}

module.exports = { toPaise, fromPaise, MAX_PAISE };
