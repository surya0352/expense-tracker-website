const RecurringTransaction = require('../models/RecurringTransaction');
const Transaction = require('../models/Transaction');
const { advanceDate, todayISO } = require('../utils/dates');

const MAX_OCCURRENCES_PER_PASS = 120;

/**
 * Materialize any due active recurring rules up to `asOf` (defaults to today).
 * Guards against infinite loops and clamps monthly/yearly end-of-month dates.
 */
async function processDueRecurring(userId, asOf = todayISO()) {
  const rules = await RecurringTransaction.find({
    userId,
    active: true,
    nextRunDate: { $lte: asOf },
  });

  let createdCount = 0;

  for (const rule of rules) {
    const anchorDay = Number(rule.startDate.split('-')[2]);
    let cursor = rule.nextRunDate;
    let iterations = 0;
    const toInsert = [];

    while (
      rule.active &&
      cursor <= asOf &&
      (!rule.endDate || cursor <= rule.endDate) &&
      iterations < MAX_OCCURRENCES_PER_PASS
    ) {
      toInsert.push({
        userId: rule.userId,
        categoryId: rule.categoryId,
        amountPaise: rule.amountPaise,
        type: rule.type,
        transactionDate: cursor,
        description: rule.description || '',
        recurringId: rule._id,
      });
      rule.lastRunDate = cursor;
      cursor = advanceDate(cursor, rule.frequency, anchorDay);
      iterations += 1;
    }

    if (toInsert.length > 0) {
      await Transaction.insertMany(toInsert);
      createdCount += toInsert.length;
    }

    rule.nextRunDate = cursor;
    if (rule.endDate && cursor > rule.endDate) {
      rule.active = false;
    }
    await rule.save();
  }

  return createdCount;
}

module.exports = { processDueRecurring };
