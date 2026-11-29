const mongoose = require('mongoose');
const { HttpError } = require('./httpError');

/**
 * Fetch a document only if its ID is valid and belongs to userId.
 * Always returns 404 (not 403 or 400) so other users' record IDs cannot be probed.
 */
async function getOwned(Model, id, userId, label = Model.modelName) {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new HttpError(404, `${label} not found`);
  }
  const doc = await Model.findOne({ _id: id, userId });
  if (!doc) {
    throw new HttpError(404, `${label} not found`);
  }
  return doc;
}

module.exports = { getOwned };
