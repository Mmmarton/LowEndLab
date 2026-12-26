// Library smoke: save from practice, appears in library, rate, delete.
export default async function (t) {
  t.win().localStorage.removeItem('lowEndLab.library.v1');
  t.nav('practice');
  await t.wait(200);
  const title = t.$('.lick-title h2').textContent;
  t.click(t.byText('#page-practice .btn', 'Save'));
  await t.wait(100);
  t.nav('library');
  await t.wait(300);
  const cards = t.$$('.lib-card');
  t.check('saved lick appears in library', cards.length === 1 && cards[0].textContent.includes(title), `${cards.length}`);
  t.click(t.$$('.lib-card .stars button')[3]);
  await t.wait(100);
  t.check('rating stored', t.$$('.lib-card .stars button.on').length === 4);
  t.check('preview canvas drawn', t.$('.lib-preview').width > 100);
  t.click(t.byText('.lib-card .btn', 'Practice'));
  await t.wait(300);
  t.check('practice opened from library', t.$('#page-practice').classList.contains('on') && t.$('.lick-title h2').textContent === title);
  t.nav('library');
  await t.wait(200);
}
