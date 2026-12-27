import './env.js';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import session from 'express-session';
import { flashLocals } from './flash.js';
import { labels } from './labels.js';
import { today } from './http.js';
import { authRouter } from './routes/auth.js';
import { adminRouter } from './routes/admin.js';
import { candidateRouter } from './routes/candidate.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const app = express();

app.set('view engine', 'ejs');
app.set('views', path.join(here, '../views'));
app.locals.labels = labels;
app.locals.today = today;

// The model and three.js are large and rarely change, so let browsers keep them for an hour.
const longCache = { maxAge: '1h' };
app.use('/models', express.static(path.join(here, '../public/models'), longCache));
app.use(express.static(path.join(here, '../public')));
// three.js build and addons for the 3D login mascot
app.use('/vendor/three', express.static(path.join(here, '../node_modules/three/build'), longCache));
app.use('/vendor/three-addons', express.static(path.join(here, '../node_modules/three/examples/jsm'), longCache));
app.use(express.urlencoded({ extended: false }));

if (!process.env.SESSION_SECRET) {
  console.warn('SESSION_SECRET is not set; using a development-only secret.');
}
app.use(session({
  secret: process.env.SESSION_SECRET || 'pawmatch-dev-only',
  resave: false,
  saveUninitialized: false,
  cookie: { httpOnly: true, sameSite: 'lax', maxAge: 1000 * 60 * 60 * 8 },
}));
app.use(flashLocals);

app.use(authRouter);
app.use('/admin', adminRouter);
app.use(candidateRouter);

app.use((req, res) => {
  res.status(404).render('error', {
    status: 404, title: 'Sayfa bulunamadı',
    message: 'Aradığınız sayfa taşınmış ya da hiç var olmamış olabilir. Adresi kontrol edin ya da ana sayfaya dönün.',
  });
});

const port = Number(process.env.PORT) || 3000;
app.listen(port, () => console.log(`PawMatch: http://localhost:${port}`));
