// Small per-process guard for V1. Do not trust client-supplied forwarding headers.
export function createLoginLimiter({ max = 10, windowMs = 15 * 60 * 1000 } = {}) {
  const attempts = new Map();
  return function adminLoginLimit(req, res, next) {
    const now = Date.now();
    for (const [key, entry] of attempts) {
      if (entry.resetAt <= now) attempts.delete(key);
    }
    const key = req.ip || 'unknown';
    let entry = attempts.get(key);
    if (!entry) {
      if (attempts.size >= 10000) {
        return res.status(429).json({ success: false, message: 'Too many login attempts. Try again later.' });
      }
      entry = { count: 0, resetAt: now + windowMs };
      attempts.set(key, entry);
    }
    if (++entry.count > max) {
      res.set('Retry-After', String(Math.ceil((entry.resetAt - now) / 1000)));
      return res.status(429).json({ success: false, message: 'Too many login attempts. Try again later.' });
    }
    next();
  };
}

export default createLoginLimiter();
