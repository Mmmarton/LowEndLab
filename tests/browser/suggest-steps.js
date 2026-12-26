export default async function (t) {
  t.nav('practice');
  await t.wait(200);
  const sugg = t.$$('#page-practice .sugg');
  t.check('suggestions rendered', sugg.length >= 6, String(sugg.length));
  const before = t.$('#page-practice .lick-title h2').textContent;
  t.click(sugg[0]);
  await t.wait(150);
  const after = t.$('#page-practice .lick-title h2').textContent;
  t.check('variation loads a new lick', after !== before && after.includes('·'), after);
  const prog = t.$$('#page-practice .sugg-group')[1].querySelector('.sugg');
  const chords = prog.querySelector('small').textContent.split(' – ')[0];
  t.click(prog);
  await t.wait(400);
  t.check('progression suggestion opens progressions page', t.$('#page-progressions').classList.contains('on'));
  t.check('progression uses suggested chords', t.$('#page-progressions .chord-chip b')?.textContent === chords, chords + ' vs ' + t.$('#page-progressions .chord-chip b')?.textContent);
  t.nav('practice');
  await t.wait(200);
}
