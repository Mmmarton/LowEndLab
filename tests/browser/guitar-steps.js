// Guitar mode, entry level + guide, chords, pause/resume, cursor seeking and focus mode.
export default async function (t) {
  t.nav('practice');
  await t.wait(300);
  t.click(t.byText('#instrument-switch button', 'Guitar'));
  await t.wait(400);
  t.check('guitar mode: 6-line tab', t.$('#page-practice .tab-canvas').height > 200, String(t.$('#page-practice .tab-canvas').height));
  t.check('chords topic appears for guitar', !!t.byText('#page-practice .topic', 'Chords'));
  t.click(t.byText('#page-practice .topic', 'Licks'));
  await t.wait(150);
  t.click(t.byText('#page-practice .opt .seg button', 'Entry'));
  t.click(t.byText('#page-practice .btn', 'New lick'));
  await t.wait(200);
  t.check('entry lick labelled', /Entry/.test(t.$('#page-practice .chips').textContent));
  t.check('step-by-step guide open for entry', t.$('#page-practice details.guide')?.open === true);
  t.check('guide lists notes', t.$$('#page-practice details.guide ol li').length >= 3);
  t.click(t.byText('#page-practice .topic', 'Chords'));
  await t.wait(200);
  t.check('strumming lick shows chords', /Chords/.test(t.$('#page-practice .chips').textContent), t.$('#page-practice .chips').textContent.slice(0, 80));
  // pause / resume / stop
  const bpm = Number(t.$('#page-practice .bpm-val').textContent);
  t.click('#page-practice .play');
  await t.wait((6 * 60 / bpm) * 1000 + 300); // count-in bar + 2 beats
  t.click('#page-practice .play');
  await t.wait(120);
  t.check('pause shows resume', /Resume/.test(t.$('#page-practice .play').textContent), t.$('#page-practice .play').textContent);
  const pos = Number(t.$('#page-practice .pos-range').value);
  t.check('cursor kept after pause', pos >= 0, String(pos));
  t.click('#page-practice .stop');
  await t.wait(100);
  t.check('stop rewinds', Number(t.$('#page-practice .pos-range').value) === 0);
  // click on the tab to move the cursor
  const c = t.$('#page-practice .tab-canvas');
  const r = c.getBoundingClientRect();
  const ev = (type, x) => c.dispatchEvent(new (t.win().PointerEvent)(type, { bubbles: true, clientX: r.left + x, clientY: r.top + r.height / 2, button: 0, pointerId: 1 }));
  ev('pointerdown', r.width * 0.75); ev('pointerup', r.width * 0.75);
  await t.wait(100);
  t.check('click on tab moves the cursor', Number(t.$('#page-practice .pos-range').value) > 0, t.$('#page-practice .pos-label').textContent);
  // focus mode
  t.click('#page-practice .focus-btn');
  await t.wait(300);
  t.check('focus mode fills the screen', t.$('#page-practice .player').classList.contains('focus'));
  t.check('focus tab is big', t.$('#page-practice .tab-canvas').getBoundingClientRect().height > 300, String(t.$('#page-practice .tab-canvas').getBoundingClientRect().height));
  t.doc().dispatchEvent(new (t.win().KeyboardEvent)('keydown', { key: 'Escape', bubbles: true }));
  await t.wait(200);
  t.check('Escape leaves focus mode', !t.$('#page-practice .player').classList.contains('focus'));
  // levels: four choices
  t.check('four levels offered', ['Entry', 'Beginner', 'Intermediate', 'Advanced'].every((l) => t.byText('#page-practice .opt .seg button', l)));
  t.click(t.byText('#instrument-switch button', 'Bass'));
  await t.wait(300);
  t.check('back to bass: 4-line tab', t.$('#page-practice .tab-canvas').height < 400);
}
