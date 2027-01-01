'use strict';

const MAX_SESSION_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_RETRY_MS = 300_000;
function validSession(value, now = Date.now()) {
 if (!value || Array.isArray(value) || typeof value !== 'object') return false;
 if (!['userId','token','expires','checked'].every(key=>Object.hasOwn(value,key))) return false;
 if (value.version !== undefined && value.version !== 1) return false;
 if (typeof value.userId !== 'string' || !/^\d{15,20}$/.test(value.userId)) return false;
 if (typeof value.token !== 'string' || !value.token.trim() || value.token.length > 4096 || /[\r\n]/.test(value.token)) return false;
 if (!Number.isSafeInteger(value.expires) || !Number.isSafeInteger(value.checked)) return false;
 if (value.checked < 0 || value.checked > now + 5000 || value.expires <= now || value.expires > now + MAX_SESSION_MS + 5000 || value.checked >= value.expires) return false;
 if (value.retryAt !== undefined && (!Number.isSafeInteger(value.retryAt) || value.retryAt < 0 || value.retryAt > Math.min(value.expires, now + MAX_RETRY_MS + 5000))) return false;
 if (value.retryReason !== undefined && !['unavailable', 'rate-limited'].includes(value.retryReason)) return false;
 return true;
}
module.exports = { validSession, MAX_SESSION_MS, MAX_RETRY_MS };
