const ApiError = require('../utils/ApiError');
const env = require('../config/env');

function isWellFormedHttpUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

async function isReachable(value) {
  if (process.env.SKIP_URL_REACHABILITY === 'true') return true;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), env.urlValidationTimeoutMs);
  try {
    const headers = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36' };
    let response = await fetch(value, { method: 'HEAD', headers, redirect: 'follow', signal: controller.signal });
    // Some servers (LinkedIn, academic portals, etc.) reject HEAD — fall back to GET.
    if (response.status === 405 || response.status === 501) {
      response = await fetch(value, { method: 'GET', headers, redirect: 'follow', signal: controller.signal });
    }
    // A server that returns 2xx, 3xx, or 401/403/999 (LinkedIn bot defense) is demonstrably online/reachable
    return response.ok || (response.status >= 300 && response.status < 400) || [401, 403, 405, 999].includes(response.status);
  } catch {
    // If the network request fails in development when offline or DNS cannot resolve external URLs,
    // allow well-formed URLs if SKIP_URL_REACHABILITY or NODE_ENV !== 'production'
    if (process.env.NODE_ENV !== 'production' && process.env.SKIP_URL_REACHABILITY !== 'false') {
      return true;
    }
    return false;
  } finally {
    clearTimeout(timeout);
  }
}

// Factory: validate the given body field names as live, reachable http(s) URLs
// before the request is allowed to reach a controller / hit the database.
// Fields that are absent or empty in the body are skipped (not required).
function validateUrlFields(fields) {
  return async (req, res, next) => {
    const invalid = [];

    await Promise.all(
      fields
        .filter((field) => req.body[field])
        .map(async (field) => {
          const value = req.body[field];
          if (!isWellFormedHttpUrl(value)) {
            invalid.push({ field, reason: 'malformed_url' });
            return;
          }
          if (!(await isReachable(value))) {
            invalid.push({ field, reason: 'unreachable' });
          }
        })
    );

    if (invalid.length > 0) {
      return next(new ApiError(422, 'One or more URLs failed validation', invalid));
    }
    next();
  };
}

module.exports = { validateUrlFields };
