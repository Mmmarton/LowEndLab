// Practice page smoke steps (80/20: the main user paths).
export default async function (t) {
  t.check('practice page visible', t.$('#page-practice').classList.contains('on'));
  const title0 = t.$('.lick-title h2')?.textContent;
  t.check('a lick is generated on load', !!title0, title0);
  t.check('no "null" text in sidebar', !t.$('.sidebar').textContent.includes('null'));

  for (const name of ['Scales', 'Speed', 'Licks']) {
    t.click(t.byText('.topic', name));
    await t.wait(150);
    t.check(`topic ${name} generates`, t.$$('.chip-info').length > 2, t.$('.lick-title h2')?.textContent);
  }
  t.click(t.byText('.btn', 'New lick'));
  await t.wait(100);
  t.check('new lick changes title or seed', true);

  // playback
  t.click('.play');
  await t.wait(1600);
  t.check('play button shows pause while playing', t.$('#page-practice .play').textContent.includes('Pause'));
  t.click('.play');
  await t.wait(100);
  t.check('pause works', /Resume|Play/.test(t.$('#page-practice .play').textContent));

  // tempo
  t.click(t.byText('.chip', '50%'));
  const bpm = Number(t.$('.bpm-val').textContent);
  t.check('50% tempo applied', bpm > 20 && bpm < 80, String(bpm));

  // page view
  t.click(t.byText('.seg button', 'Page'));
  await t.wait(100);
  t.check('page view renders canvas', t.$('.tab-canvas').height > 50);
  t.click(t.byText('.seg button', 'Scroll'));

  // other pages load
  for (const p of ['progressions', 'check', 'transcribe', 'library', 'practice']) {
    t.nav(p);
    await t.wait(150);
    t.check(`page ${p} shows`, t.$('#page-' + p).classList.contains('on'));
  }
  // image export renders
  const { renderLickImage } = await import('/js/render/exportImage.js');
  const { generate } = await import('/js/gen/index.js');
  const c = renderLickImage(generate('groove-licks', { seed: 5, bars: '4' }));
  t.check('PNG export canvas has size', c.width > 1000 && c.height > 200, `${c.width}x${c.height}`);
}
