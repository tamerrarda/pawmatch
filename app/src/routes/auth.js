// Req 13: login, logout and role guards.
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { queryAsApp } from '../db.js';
import * as q from '../queries.js';
import { flash } from '../flash.js';
import { runAs } from '../http.js';
import { toTurkishMessage } from '../pgErrors.js';

export const authRouter = Router();

export function homeFor(user) {
  return user.role === 'admin' ? '/admin' : '/animals';
}

export function requireRole(role) {
  return (req, res, next) => {
    const user = req.session.user;
    if (!user) {
      flash(req, 'notice', 'Devam etmek için giriş yapın.');
      return res.redirect('/login');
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
  const email = (req.body.email ?? '').trim().toLowerCase();
  const password = req.body.password ?? '';
  const fail = (message) => {
    res.locals.flash = [{ type: 'error', text: message }];
    res.status(400).render('login', { title: 'Giriş', email });
  };

  if (!email || !password) return fail('E-posta ve şifre zorunludur.');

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

  req.session.regenerate((err) => {
    if (err) return fail('Oturum açılamadı, tekrar deneyin.');
    req.session.user = { id: row.user_id, name: row.full_name, role: row.role };
    res.redirect(homeFor(req.session.user));
  });
});

authRouter.post('/logout', (req, res) => {
  req.session.destroy(() => res.redirect('/login'));
});

