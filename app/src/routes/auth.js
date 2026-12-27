// Req 13: login, candidate sign-up, logout and role guards.
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { queryAsApp } from '../db.js';
import * as q from '../queries.js';
import { flash } from '../flash.js';
import { runAs } from '../http.js';
import { isPgError, toTurkishMessage } from '../pgErrors.js';
// Shared with the browser, so the live checks and the server checks are the same.
import { PASSWORD_RULES, normalizeEmail, validate } from '../../public/js/auth-rules.js';

export const authRouter = Router();

// Logs the user in on a fresh session id. row: user_id, full_name, role.
function startSession(req, row, done) {
  req.session.regenerate((err) => {
    if (!err) req.session.user = { id: row.user_id, name: row.full_name, role: row.role };
    done(err);
  });
}

export function homeFor(user) {
  return user.role === 'admin' ? '/admin' : '/animals';
}

export function requireRole(role) {
  return async (req, res, next) => {
    const user = req.session.user;
    if (!user) {
      flash(req, 'notice', 'Devam etmek için giriş yapın.');
      return res.redirect('/login');
    }
    // The role may have changed since login, so it is read again on every request.
    let row;
    try {
      ({ rows: [row] } = await queryAsApp(q.CURRENT_ROLE, [user.id]));
    } catch (err) {
      console.warn(err.message);
      return res.status(500).render('error', { status: 500, title: 'Bir şeyler ters gitti', message: toTurkishMessage(err) });
    }
    if (!row) return req.session.destroy(() => res.redirect('/login'));
    if (row.role !== user.role) {
      user.role = row.role;
      flash(req, 'info', 'Yetkiniz değişti, ana sayfanıza yönlendirildiniz.');
      return res.redirect(homeFor(user));
    }
    if (user.role !== role) {
      return res.status(403).render('error', { status: 403, title: 'Yetkisiz', message: 'Bu sayfaya erişim yetkiniz yok.' });
    }
    req.db = (fn) => runAs(req, fn);
    next();
  };
}

authRouter.get('/', (req, res) => {
  res.redirect(req.session.user ? homeFor(req.session.user) : '/login');
});

authRouter.get('/login', (req, res) => {
  if (req.session.user) return res.redirect(homeFor(req.session.user));
  res.render('login', { title: 'Giriş', email: '' });
});

authRouter.post('/login', async (req, res) => {
  if (req.session.user) return res.redirect(homeFor(req.session.user));
  // Express leaves req.body undefined when the request has no form body.
  const body = req.body ?? {};
  const email = normalizeEmail(body.email);
  const password = String(body.password ?? '');
  const fail = (message) => {
    res.locals.flash = [{ type: 'error', text: message }];
    res.status(400).render('login', { title: 'Giriş', email });
  };

  const [invalid] = Object.values(validate('login', { email, password }));
  if (invalid) return fail(invalid);

  let row;
  try {
    ({ rows: [row] } = await queryAsApp(q.LOGIN, [email]));
  } catch (err) {
    console.warn(err.message);
    return fail(toTurkishMessage(err));
  }
  if (!row || !(await bcrypt.compare(password, row.password_hash))) {
    return fail('E-posta veya şifre hatalı.');
  }

  startSession(req, row, (err) => {
    if (err) return fail('Oturum açılamadı, tekrar deneyin.');
    res.redirect(homeFor(req.session.user));
  });
});

authRouter.get('/register', (req, res) => {
  if (req.session.user) return res.redirect(homeFor(req.session.user));
  res.render('register', { title: 'Kayıt ol', fullName: '', email: '', passwordRules: PASSWORD_RULES });
});

// Candidates only. The role is never read from the form, and pawmatch_app has no
// privilege to write it; staff accounts are added in the database.
authRouter.post('/register', async (req, res) => {
  if (req.session.user) return res.redirect(homeFor(req.session.user));
  const body = req.body ?? {};
  const fullName = String(body.full_name ?? '').trim();
  const email = normalizeEmail(body.email);
  const password = String(body.password ?? '');
  const fail = (message) => {
    res.locals.flash = [{ type: 'error', text: message }];
    res.status(400).render('register', { title: 'Kayıt ol', fullName, email, passwordRules: PASSWORD_RULES });
  };

  const [invalid] = Object.values(validate('register', {
    full_name: fullName, email, password, password_repeat: body.password_repeat,
  }));
  if (invalid) return fail(invalid);

  let row;
  try {
    const hash = await bcrypt.hash(password, 10);
    ({ rows: [row] } = await queryAsApp(q.REGISTER, [fullName, email, hash]));
  } catch (err) {
    console.warn(isPgError(err) ? `[pg ${err.code}] ${err.message}` : err);
    return fail(toTurkishMessage(err));
  }

  startSession(req, row, (err) => {
    // The account exists at this point, so the user can still log in by hand.
    if (err) return res.redirect('/login');
    flash(req, 'success', 'Hesabınız oluşturuldu. PawMatch’e hoş geldiniz!');
    res.redirect(homeFor(req.session.user));
  });
});

authRouter.post('/logout', (req, res) => {
  req.session.destroy(() => res.redirect('/login'));
});

