// Admin (shelter staff) screens.
import { Router } from 'express';
import * as q from '../queries.js';
import { flash } from '../flash.js';
import { requireRole } from './auth.js';
import { page, action, parseId, intField, textField, dateField, oneOf } from '../http.js';

export const adminRouter = Router();
adminRouter.use(requireRole('admin'));

const PAGE_SIZE = 50;

// Dashboard: shelter occupancy and pending applications.
adminRouter.get('/', page(async (req, res) => {
  const [shelters, pending] = await req.db(async (c) => [
    (await c.query(q.LIST_SHELTERS)).rows,
    (await c.query(q.COUNT_PENDING)).rows[0].total,
  ]);
  res.render('admin/dashboard', { title: 'Panel', shelters, pending });
}));

// Animals list (paginated: the table holds hundreds of rows).
adminRouter.get('/animals', page(async (req, res) => {
  const pageNo = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
  const [animals, total] = await req.db(async (c) => [
    (await c.query(q.LIST_ANIMALS, [PAGE_SIZE, (pageNo - 1) * PAGE_SIZE])).rows,
    (await c.query(q.COUNT_ANIMALS)).rows[0].total,
  ]);
  res.render('admin/animals', {
    title: 'Hayvanlar', animals, pageNo, pageCount: Math.max(1, Math.ceil(total / PAGE_SIZE)), total,
  });
}));

adminRouter.get('/animals/new', page(async (req, res) => {
  const [species, shelters] = await req.db(async (c) => [
    (await c.query(q.LIST_SPECIES)).rows,
    (await c.query(q.LIST_SHELTERS)).rows,
  ]);
  res.render('admin/animal-new', { title: 'Hayvan ekle', species, shelters });
}));

// Req 4 (insert), 8 (sequence), 12 (T2 capacity trigger).
adminRouter.post('/animals', action(async (req, res) => {
  const b = req.body;
  const params = [
    textField(b.name, 'Ad', { maxLength: 60 }),
    intField(b.species_id, 'Tür', { min: 1 }),
    intField(b.shelter_id, 'Barınak', { min: 1 }),
    intField(b.age, 'Yaş', { min: 0, max: 40 }),
    oneOf(b.gender, 'Cinsiyet', ['male', 'female']),
    dateField(b.intake_date, 'Kabul tarihi'),
  ];
  const id = await req.db(async (c) => (await c.query(q.ADD_ANIMAL, params)).rows[0].animal_id);
  flash(req, 'success', `Hayvan eklendi. Otomatik atanan numara: #${id}`);
  res.redirect('/admin/animals');
}));

// Req 4 (delete), 3 (RESTRICT), 12 (T2 counter).
adminRouter.post('/animals/:id/delete', action(async (req, res) => {
  const id = intField(req.params.id, 'Hayvan', { min: 1 });
  const { rowCount } = await req.db((c) => c.query(q.DELETE_ANIMAL, [id]));
  flash(req, rowCount ? 'success' : 'error', rowCount ? `#${id} numaralı hayvan silindi.` : 'Hayvan bulunamadı.');
  res.redirect('/admin/animals');
}));

// Health records and vaccines of one animal.
adminRouter.get('/animals/:id/health', page(async (req, res) => {
  const id = parseId(req.params.id);
  const [animal, records, vaccines] = id === null ? [] : await req.db(async (c) => [
    (await c.query(q.GET_ANIMAL, [id])).rows[0],
    (await c.query(q.LIST_HEALTH_RECORDS, [id])).rows,
    (await c.query(q.LIST_ANIMAL_VACCINES, [id])).rows,
  ]);
  if (!animal) return res.status(404).render('error', {
    status: 404, title: 'Hayvan bulunamadı', message: 'Bu numarayla kayıtlı bir hayvan yok. Listeden tekrar seçin.',
  });
  res.render('admin/health', {
    title: `Sağlık ve aşı: ${animal.name}`, animal, records,
    done: vaccines.filter((v) => v.applied_date),
    missing: vaccines.filter((v) => !v.applied_date),
  });
}));

adminRouter.post('/animals/:id/health', action(async (req, res) => {
  const id = intField(req.params.id, 'Hayvan', { min: 1 });
  const params = [
    id,
    dateField(req.body.record_date, 'Tarih'),
    textField(req.body.description, 'Açıklama', { maxLength: 500 }),
    textField(req.body.vet_name, 'Veteriner', { maxLength: 80 }),
  ];
  await req.db((c) => c.query(q.ADD_HEALTH_RECORD, params));
  flash(req, 'success', 'Sağlık kaydı eklendi.');
  res.redirect(`/admin/animals/${id}/health`);
}));

// Req 4 (insert): records a vaccine the animal has had.
adminRouter.post('/animals/:id/vaccines', action(async (req, res) => {
  const id = intField(req.params.id, 'Hayvan', { min: 1 });
  const vaccineId = intField(req.body.vaccine_id, 'Aşı', { min: 1 });
  const appliedDate = dateField(req.body.applied_date, 'Aşı tarihi');
  await req.db((c) => c.query(q.ADD_ANIMAL_VACCINE, [id, vaccineId, appliedDate]));
  flash(req, 'success', 'Aşı kaydedildi.');
  res.redirect(`/admin/animals/${id}/health`);
}));

// Req 4 (update)
adminRouter.post('/animals/:id/health/:no', action(async (req, res) => {
  const id = intField(req.params.id, 'Hayvan', { min: 1 });
  const no = intField(req.params.no, 'Kayıt no', { min: 1 });
  const description = textField(req.body.description, 'Açıklama', { maxLength: 500 });
  await req.db((c) => c.query(q.UPDATE_HEALTH_RECORD, [id, no, description]));
  flash(req, 'success', `${no} numaralı kayıt güncellendi.`);
  res.redirect(`/admin/animals/${id}/health`);
}));

// Applications
const STATUS_FILTERS = ['pending', 'approved', 'rejected'];

adminRouter.get('/applications', page(async (req, res) => {
  const status = STATUS_FILTERS.includes(req.query.status) ? req.query.status : null;
  const applications = await req.db(async (c) => (await c.query(q.LIST_APPLICATIONS, [status])).rows);
  res.render('admin/applications', { title: 'Başvurular', applications, status });
}));

// Req 4 (update), 12 (T1 approval trigger).
adminRouter.post('/applications/:id/decision', action(async (req, res) => {
  const id = intField(req.params.id, 'Başvuru', { min: 1 });
  const decision = oneOf(req.body.decision, 'Karar', ['approved', 'rejected']);
  const { rowCount } = await req.db((c) => c.query(q.DECIDE_APPLICATION, [id, decision]));
  if (!rowCount) flash(req, 'error', `#${id} numaralı başvuru bulunamadı.`);
  else flash(req, 'success', decision === 'approved' ? 'Başvuru onaylandı.' : 'Başvuru reddedildi.');
  res.redirect('/admin/applications');
}));

// Req 9: vaccine tracking (EXCEPT).
adminRouter.get('/vaccines', page(async (req, res) => {
  const vaccineId = Number.parseInt(req.query.vaccine_id, 10) || null;
  const [vaccines, result] = await req.db(async (c) => [
    (await c.query(q.LIST_VACCINES)).rows,
    vaccineId ? await c.query(q.MISSING_VACCINE, [vaccineId]) : null,
  ]);
  res.render('admin/vaccines', { title: 'Aşı takibi', vaccines, vaccineId, result });
}));

// Req 10: aggregate + HAVING.
adminRouter.get('/stats', page(async (req, res) => {
  const minAdoptions = Math.max(1, Number.parseInt(req.query.min, 10) || 1);
  const result = await req.db((c) => c.query(q.SPECIES_STATS, [minAdoptions]));
  res.render('admin/stats', { title: 'İstatistikler', minAdoptions, result });
}));

// Req 11b
adminRouter.get('/shelter-report', page(async (req, res) => {
  const shelterId = Number.parseInt(req.query.shelter_id, 10) || null;
  const [shelters, result] = await req.db(async (c) => [
    (await c.query(q.LIST_SHELTERS)).rows,
    shelterId ? await c.query(q.SHELTER_REPORT, [shelterId]) : null,
  ]);
  res.render('admin/shelter-report', { title: 'Barınak raporu', shelters, shelterId, result });
}));

// Req 13: users, and giving a candidate staff privileges.
adminRouter.get('/users', page(async (req, res) => {
  const search = String(req.query.search ?? '').trim();
  const users = await req.db(async (c) => (await c.query(q.LIST_USERS, [search])).rows);
  res.render('admin/users', { title: 'Kullanıcılar', users, search });
}));

adminRouter.post('/users/:id/promote', action(async (req, res) => {
  const id = intField(req.params.id, 'Kullanıcı', { min: 1 });
  const { rows: [promoted] } = await req.db((c) => c.query(q.PROMOTE_USER, [id]));
  if (promoted) flash(req, 'success', `${promoted.full_name} artık admin.`);
  else flash(req, 'error', 'Yalnızca bekleyen başvurusu olmayan adaylar admin yapılabilir.');
  res.redirect('/admin/users');
}));
