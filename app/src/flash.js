// One-shot messages shown on the next rendered page.
// type: 'success' | 'info' (trigger notices) | 'error'
export function flash(req, type, text) {
  (req.session.flash ??= []).push({ type, text });
}

export function flashLocals(req, res, next) {
  res.locals.flash = req.session.flash ?? [];
  delete req.session.flash;
  res.locals.user = req.session.user ?? null;
  res.locals.currentPath = req.path;
  next();
}
