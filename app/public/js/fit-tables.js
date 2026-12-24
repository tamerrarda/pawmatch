// Tables never scroll sideways: when a table cannot fit its box without wrapping, it switches
// to a stacked layout where each row becomes a small card and every cell shows
// its column name. It switches back when there is room again.
(() => {
  const wraps = [...document.querySelectorAll('.table-wrap')];
  if (!wraps.length) return;

  for (const wrap of wraps) {
    const table = wrap.querySelector('table');
    if (!table) continue;
    const heads = [...table.querySelectorAll('thead th')].map((th) => th.textContent.trim());
    for (const row of table.querySelectorAll('tbody tr')) {
      [...row.children].forEach((cell, i) => {
        if (heads[i] && !cell.hasAttribute('data-label')) cell.setAttribute('data-label', heads[i]);
        // An empty cell (e.g. a row with no buttons) is left out of the card.
        if (!cell.textContent.trim() && !cell.querySelector('*')) cell.classList.add('is-empty');
      });
    }
  }

  const fit = () => {
    for (const wrap of wraps) {
      const table = wrap.querySelector('table');
      if (!table) continue;
      // Measure the table with no wrapping: if its cells would have to break
      // across lines to fit, cards read better than a squeezed table.
      wrap.classList.remove('stacked');
      wrap.classList.add('measuring');
      // Keep some room to spare: a table that only just fits looks cramped.
      const tooWide = table.scrollWidth > wrap.clientWidth - 24;
      wrap.classList.remove('measuring');
      if (tooWide) wrap.classList.add('stacked');
    }
  };

  let queued = false;
  const schedule = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; fit(); });
  };
  new ResizeObserver(schedule).observe(document.body);
  fit();
})();
