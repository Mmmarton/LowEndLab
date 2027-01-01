// Page view auto-scroll: in normal and focus mode the row being played stays fully visible.
export default async function (t) {
  t.nav('practice');
  await t.wait(300);
  const imp = (m) => t.win().eval(`import('${m}')`);
  const [{ saveSettings }, { engine }] = await Promise.all([imp('/js/store/settings.js'), imp('/js/audio/engine.js')]);
  saveSettings({ countIn: false, view: 'page', zoom: 1.3 });
  t.click(t.byText('#instrument-switch button', 'Guitar'));
  await t.wait(300);
  t.click(t.byText('#page-practice .topic', 'Chords'));
  await t.wait(200);
  t.click(t.byText('#page-practice .opt .seg button', 'Intermediate'));
  for (let i = 0; i < 5; i++) {
    t.click(t.byText('#page-practice .btn', 'New lick'));
    await t.wait(120);
    if (engine && t.$('#page-practice .chips').textContent.match(/Chords/)) break;
  }
  const wrap = t.$('#page-practice .tab-wrap');
  const bpm = t.$('#page-practice .tempo input[type=range]');
  bpm.value = 220; bpm.dispatchEvent(new (t.win().Event)('input'));
  for (const focus of [false, true]) {
    if (focus) { t.click('#page-practice .focus-btn'); await t.wait(400); }
    t.check(`${focus ? 'focus' : 'normal'}: tab is taller than the view (scrolling needed)`, wrap.scrollHeight > wrap.clientHeight + 20, `${wrap.scrollHeight} vs ${wrap.clientHeight}`);
    t.click('#page-practice .play');
    let bad = 0, samples = 0, rows = new Set(), detail = '';
    const t0 = performance.now();
    while (performance.now() - t0 < 9000) {
      await t.wait(140);
      const [y, h] = (wrap.dataset.row || '0:0').split(':').map(Number);
      if (!h) continue;
      samples++;
      rows.add(y);
      if (y < wrap.scrollTop - 2 || y + h > wrap.scrollTop + wrap.clientHeight + 2) {
        // allow the smooth scroll a moment to catch up
        await t.wait(450);
        const [y2, h2] = wrap.dataset.row.split(':').map(Number);
        if (y2 < wrap.scrollTop - 2 || y2 + h2 > wrap.scrollTop + wrap.clientHeight + 2) { bad++; detail = `row ${y2}+${h2}, view ${Math.round(wrap.scrollTop)}+${wrap.clientHeight}`; }
      }
    }
    t.click('#page-practice .play');
    t.check(`${focus ? 'focus' : 'normal'}: playback went through several rows`, rows.size >= 3, String([...rows]));
    t.check(`${focus ? 'focus' : 'normal'}: current row always visible (${samples} samples)`, bad === 0, detail);
  }
  t.click('#page-practice .focus-btn');
  saveSettings({ view: 'scroll', zoom: 1, countIn: true });
  t.click(t.byText('#instrument-switch button', 'Bass'));
}
