// Route wrappers: database calls under the session role, plus error handling.
import { withRole } from './db.js';
import { flash } from './flash.js';
import { isPgError, toTurkishMessage } from './pgErrors.js';

// Runs fn(client) as the logged-in user's role and flashes trigger notices.
export async function runAs(req, fn) {
  const { result, notices } = await withRole(req.session.user.role, fn);
  for (const n of notices) flash(req, 'info', n);
  return result;
}

function backPath(req, fallback) {
  try {
    const ref = new URL(req.get('Referer'));
    return ref.pathname + ref.search;
  } catch {
    return fallback;
  }
}

// For POST handlers: on error, flash a Turkish message and go back.
export function action(handler) {
  return async (req, res) => {
    try {
      await handler(req, res);
    } catch (err) {
      if (err instanceof ValidationError) {
        flash(req, 'error', err.message);
      } else {
        // Notices from a failed statement describe work that was rolled back,
        // so only the error is shown.
        flash(req, 'error', toTurkishMessage(err));
        if (!isPgError(err)) console.error(err);
      }
      res.redirect(backPath(req, '/'));
    }
  };
}

// For GET handlers: on error, render the error page.
export function page(handler) {
  return async (req, res) => {
    try {
      await handler(req, res);
    } catch (err) {
      if (!isPgError(err)) console.error(err);
      else console.warn(`[pg ${err.code}] ${err.message}`);
      res.status(500).render('error', { status: 500, title: 'Bir şeyler ters gitti', message: toTurkishMessage(err) });
    }
  };
}

// Form validation
export class ValidationError extends Error {}

export function intField(value, label, { min, max, optional = false } = {}) {
  if (value === undefined || value === '') {
    if (optional) return null;
    throw new ValidationError(`${label} alanı zorunludur.`);
  }
  const n = Number(value);
  if (!Number.isInteger(n)) throw new ValidationError(`${label} bir tam sayı olmalıdır.`);
  if (min !== undefined && n < min) throw new ValidationError(`${label} en az ${min} olmalıdır.`);
  if (max !== undefined && n > max) throw new ValidationError(`${label} en fazla ${max} olabilir.`);
  return n;
}

// Strict id for GET pages: the whole value must be a positive PostgreSQL integer.
// Returns null otherwise, so the page can answer 404 without running a query.
export function parseId(value) {
  if (!/^[1-9]\d{0,9}$/.test(value)) return null;
  const n = Number(value);
  return n <= 2147483647 ? n : null;
}

export function textField(value, label, { maxLength = 200, optional = false } = {}) {
  const s = (value ?? '').trim();
  if (!s) {
    if (optional) return null;
    throw new ValidationError(`${label} alanı zorunludur.`);
  }
  if (s.length > maxLength) throw new ValidationError(`${label} en fazla ${maxLength} karakter olabilir.`);
  return s;
}

// Today as YYYY-MM-DD in the server's time zone (toISOString would give the UTC day).
export function today() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function dateField(value, label, { optional = false } = {}) {
  if (!value) {
    if (optional) return null;
    throw new ValidationError(`${label} alanı zorunludur.`);
  }
  // Date.parse turns 2026-02-31 into 3 March, so the date must also survive a round trip.
  const time = /^\d{4}-\d{2}-\d{2}$/.test(value) ? Date.parse(value) : NaN;
  if (Number.isNaN(time) || new Date(time).toISOString().slice(0, 10) !== value) {
    throw new ValidationError(`${label} geçerli bir tarih olmalıdır.`);
  }
  if (value > today()) throw new ValidationError(`${label} gelecekte olamaz.`);
  return value;
}

export function oneOf(value, label, allowed) {
  if (!allowed.includes(value)) throw new ValidationError(`${label} için geçersiz seçim.`);
  return value;
}
