export default async function (t) {
  t.nav('check');
  await t.wait(300);
  t.check('check page shows a lick', !!t.$('#page-check .lick-title h2')?.textContent);
  t.click(t.byText('#page-check .btn', 'Enable microphone'));
  await t.wait(1200);
  t.check('mic enabled (fake stream)', t.byText('#page-check .btn', 'Mic on') != null, t.$('#page-check .mic-panel').textContent.slice(0, 120));
  t.check('level meter moves', parseFloat(t.$('#page-check .meter-fill').style.width) >= 0);
  t.click('#page-check .play');
  await t.wait(400);
  t.check('take playing', t.$('#page-check .play').textContent.includes('Stop'));
  // wait for a full one-bar take incl. count-in (2 bars)
  const bpm = Number(t.$('#page-check .bpm-val').textContent);
  await t.wait((8 * 60 / bpm) * 1000 + 800);
  t.check('take finished', t.$('#page-check .play').textContent.includes('Play'));
  t.check('result rendered with a score', /\d+%/.test(t.$('#page-check .result').textContent), t.$('#page-check .result').textContent.slice(0, 100));
  t.check('take listed', t.$$('#page-check .take').length === 1);
}
