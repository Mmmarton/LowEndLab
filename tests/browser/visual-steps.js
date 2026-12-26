// Visual check: light theme, page view and the exported PNG rendered inline.
export default async function (t) {
  t.nav('practice');
  await t.wait(200);
  t.win().document.documentElement.dataset.theme = 'light';
  t.click(t.byText('.seg button', 'Page'));
  t.click(t.byText('.topic', 'Licks'));
  t.click(t.byText('#page-practice .opt .seg button', '4 bars'));
  t.click(t.byText('.btn', 'New lick'));
  await t.wait(300);
  const { renderLickImage } = await import('/js/render/exportImage.js');
  const { generate } = await import('/js/gen/index.js');
  const c = renderLickImage(generate('key-changes', { seed: 7, difficulty: 'intermediate', pattern: 'walking' }));
  const img = t.doc().createElement('img');
  img.src = c.toDataURL();
  img.style.cssText = 'width:100%;border:2px solid #888;margin-top:8px';
  t.$('#page-practice .main').prepend(img);
  t.check('export rendered', c.width > 0);
  t.check('stats shown in top bar', /min today/.test(t.$('#stats').textContent));
  await t.wait(200);
}
