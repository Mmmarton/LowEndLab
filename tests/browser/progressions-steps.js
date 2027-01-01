export default async function (t) {
  t.nav('progressions');
  await t.wait(300);
  t.check('progressions page shows a lick', !!t.$('#page-progressions .lick-title h2')?.textContent);
  t.check('roadmap shows two key sections', t.$$('#page-progressions .section').length === 2);
  t.check('circle of fifths highlights keys', t.$$('#page-progressions .cof-from').length === 1 && t.$$('#page-progressions .cof-to').length >= 1);
  t.click(t.byText('#page-progressions .seg button', 'One key'));
  await t.wait(200);
  t.check('one-key mode has one section', t.$$('#page-progressions .section').length === 1);
  t.click(t.byText('#page-progressions .seg button', 'Key changes'));
  await t.wait(200);
  t.click('#page-progressions .play');
  await t.wait(2500);
  t.check('progression plays', t.$('#page-progressions .play').textContent.includes('Pause'));
  t.click('#page-progressions .play');
  t.nav('practice');
  await t.wait(200);
  t.click(t.byText('.topic', 'Chord grooves'));
  await t.wait(200);
  t.check('chord grooves topic in practice', t.$('#page-practice .lick-title h2').textContent.length > 3);
  t.nav('progressions');
  await t.wait(200);
}
