// Layout: no element sticks out of its card/sidebar/dialog, on every page, for bass and guitar.
export default async function (t) {
  const containers = '.sidebar, .card, .player, .unit, .hud, dialog[open], .lick-head';
  const overflowing = () => {
    const bad = [];
    for (const c of t.$$(containers)) {
      if (!c.offsetParent && c.tagName !== 'DIALOG') continue;
      const r = c.getBoundingClientRect();
      for (const e of c.querySelectorAll('*')) {
        if (!e.offsetParent || e.closest('.tab-wrap, .board-wrap, .lib-prev-wrap, .confetti, pre')) continue;
        const er = e.getBoundingClientRect();
        if (er.width && (er.right > r.right + 1 || er.left < r.left - 1)) bad.push(`${c.className.split(' ')[0] || c.tagName} > ${e.tagName.toLowerCase()}.${String(e.className).split(' ')[0]} (${Math.round(er.right - r.right)}px)`);
      }
    }
    return [...new Set(bad)];
  };
  for (const inst of ['Bass', 'Guitar']) {
    t.click(t.byText('#instrument-switch button', inst));
    await t.wait(300);
    for (const p of ['learn', 'practice', 'progressions', 'check', 'transcribe', 'library']) {
      t.nav(p);
      await t.wait(350);
      t.$('dialog.welcome form .btn')?.click();
      await t.wait(50);
      if (p === 'practice' || p === 'progressions') {
        for (const topic of t.$$(`#page-${p} .topic`)) { topic.click(); await t.wait(120); const b = overflowing(); if (b.length) { t.check(`${inst} ${p} ${topic.textContent.slice(0, 12)}: nothing overflows`, false, b.slice(0, 5).join(' | ')); } }
        for (const mode of t.$$(`#page-${p} .sidebar > .opt .seg button`)) { mode.click(); await t.wait(150); }
      }
      const bad = overflowing();
      t.check(`${inst} ${p}: nothing overflows`, !bad.length, bad.slice(0, 5).join(' | '));
    }
  }
  t.click('#settings-btn');
  await t.wait(150);
  t.check('settings dialog: nothing overflows', !overflowing().length, overflowing().slice(0, 5).join(' | '));
  t.$('dialog[open] form .btn').click();
  t.click('#profile-btn');
  await t.wait(150);
  t.check('profile dialog: nothing overflows', !overflowing().length, overflowing().slice(0, 5).join(' | '));
  t.$('dialog[open] form .btn').click();
  t.click(t.byText('#instrument-switch button', 'Bass'));
}
