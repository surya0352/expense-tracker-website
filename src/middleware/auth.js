const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const RevokedToken = require('../models/RevokedToken');
const { JWT_SECRET, ACCESS_TOKEN_EXPIRE_MINUTES } = require('../config');

function createAccessToken(user) {
  const jti = crypto.randomUUID();
  return jwt.sign(
    { sub: String(user._id), tv: user.tokenVersion || 0, jti },
    JWT_SECRET,
    { algorithm: 'HS256', expiresIn: `${ACCESS_TOKEN_EXPIRE_MINUTES}m` }
  );
}

async function requireAuth(req, res, next) {
  try {
    const header = req.headers.authorization || '';
    if (!header.startsWith('Bearer ')) {
      return res.status(401).set('WWW-Authenticate', 'Bearer').json({ detail: 'Not authenticated' });
    }
    const token = header.slice(7).trim();
    if (!token) {
      return res.status(401).set('WWW-Authenticate', 'Bearer').json({ detail: 'Not authenticated' });
    }

    let payload;
    try {
      payload = jwt.verify(token, JWT_SECRET, { algorithms: ['HS256'] });
    } catch {
      return res.status(401).set('WWW-Authenticate', 'Bearer').json({ detail: 'Not authenticated' });
    }

    if (payload.jti) {
      const revoked = await RevokedToken.exists({ jti: payload.jti });
      if (revoked) {
        return res.status(401).set('WWW-Authenticate', 'Bearer').json({ detail: 'Not authenticated' });
      }
    }

    const user = await User.findById(payload.sub);
    if (!user || (user.tokenVersion || 0) !== (payload.tv || 0)) {
      return res.status(401).set('WWW-Authenticate', 'Bearer').json({ detail: 'Not authenticated' });
    }

    req.user = user;
    req.tokenPayload = payload;
    return next();
  } catch (err) {
    return next(err);
  }
}

module.exports = { createAccessToken, requireAuth };
