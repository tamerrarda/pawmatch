// Candidate (adopter) screens.
import { Router } from 'express';
import * as q from '../queries.js';
import { flash } from '../flash.js';
import { requireRole } from './auth.js';
import { page, action, intField, textField, ValidationError } from '../http.js';

export const candidateRouter = Router();
// Guard only the candidate paths, so an unknown address reaches the 404 page
// instead of answering 403 to staff.
candidateRouter.use(['/animals', '/recommendations', '/applications'], requireRole('candidate'));

const PAGE_SIZE = 24;
const STATUS_FILTERS = ['pending', 'approved', 'rejected'];

// Req 6 (view) and Req 5 + 7 (search by species and age range, uses the index).
candidateRouter.get('/animals', page(async (req, res) => {
  const { species_id, min_age, max_age } = req.query;
  const searching = Boolean(species_id);
  let error = null;
  let params = null;
  if (searching) {
    try {
      const minAge = intField(min_age || '0', 'En küçük yaş', { min: 0, max: 40 });
      const maxAge = intField(max_age || '40', 'En büyük yaş', { min: 0, max: 40 });
      if (minAge > maxAge) throw new ValidationError('En küçük yaş, en büyük yaştan fazla olamaz.');
      params = [intField(species_id, 'Tür', { min: 1 }), minAge, maxAge];
    } catch (err) {
      if (!(err instanceof ValidationError)) throw err;
      error = err.message;
    }
  }
  // Only the home listing is paginated; the search query stays as in the contract (Req 7).
  let pageNo = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
  let pageCount = 1;
  const [species, animals, total] = await req.db(async (c) => {
    const list = (await c.query(q.LIST_SPECIES)).rows;
    if (params) {
      const rows = (await c.query(q.SEARCH_ANIMALS, params)).rows;
      return [list, rows, rows.length];
    }
    if (error) return [list, [], 0];
    const count = (await c.query(q.COUNT_ADOPTABLE)).rows[0].total;
    // A page number past the end shows the last page.
    pageCount = Math.max(1, Math.ceil(count / PAGE_SIZE));
    pageNo = Math.min(pageNo, pageCount);
    const rows = (await c.query(q.ADOPTABLE_ANIMALS, [PAGE_SIZE, (pageNo - 1) * PAGE_SIZE])).rows;
    return [list, rows, count];
  });
  if (error) res.locals.flash.push({ type: 'error', text: error });
  res.render('candidate/animals', {
    title: searching ? 'Arama sonuçları' : 'Sahiplenilebilir dostlar',
    species, animals, total, searching, query: { species_id, min_age, max_age },
    pageNo, pageSize: PAGE_SIZE, pageCount,
  });
}));

// Req 11a
candidateRouter.get('/recommendations', page(async (req, res) => {
  const { species_id, max_age } = req.query;
  let result = null;
  const species = await req.db(async (c) => {
    const list = (await c.query(q.LIST_SPECIES)).rows;
    if (species_id) {
      const sid = Number.parseInt(species_id, 10);
      const age = Number.parseInt(max_age, 10);
      if (sid > 0 && age >= 0) {
        result = await c.query(q.RECOMMEND_ANIMALS, [req.session.user.id, sid, age]);
      } else {
        res.locals.flash.push({ type: 'error', text: 'Tür ve en büyük yaş seçin.' });
      }
    }
    return list;
  });
  res.render('candidate/recommendations', {
    title: 'Bana önerilenler', species, result, query: { species_id, max_age },
  });
}));

// Req 4 (insert). user_id always comes from the session, never from the form.
candidateRouter.post('/applications', action(async (req, res) => {
  const animalId = intField(req.body.animal_id, 'Hayvan', { min: 1 });
  const note = textField(req.body.note, 'Not', { maxLength: 500, optional: true });
  const id = await req.db(async (c) =>
    (await c.query(q.APPLY, [req.session.user.id, animalId, note])).rows[0].application_id);
  flash(req, 'success', `Başvurunuz alındı (başvuru no #${id}).`);
  res.redirect('/applications');
}));

// Req 4 (delete): only the owner's pending applications.
candidateRouter.post('/applications/:id/withdraw', action(async (req, res) => {
  const id = intField(req.params.id, 'Başvuru', { min: 1 });
  const { rowCount } = await req.db((c) => c.query(q.WITHDRAW_APPLICATION, [id, req.session.user.id]));
  if (rowCount) flash(req, 'success', 'Başvurunuz geri çekildi.');
  else flash(req, 'error', 'Yalnızca bekleyen başvurular geri çekilebilir.');
  res.redirect('/applications');
}));

// Req 11c: the user id comes from the session, the status filter from the form.
candidateRouter.get('/applications', page(async (req, res) => {
  const status = STATUS_FILTERS.includes(req.query.status) ? req.query.status : null;
  const result = await req.db((c) => c.query(q.APPLICATION_HISTORY, [req.session.user.id, status]));
  res.render('candidate/applications', { title: 'Başvurularım', result, status, statuses: STATUS_FILTERS });
}));
