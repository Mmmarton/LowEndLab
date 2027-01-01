// Learn page: welcome tour, path, lessons with verified play-alongs (mic frames are
// simulated: wrong notes must fail, right notes must pass), results and XP.
export default async function (t) {
  t.win().confirm = () => true;
  const imp = (m) => t.win().eval(`import('${m}')`);
  const [{ mic }, { engine }, { saveSettings }, { soundingMidi }] = await Promise.all(['/js/analysis/mic.js', '/js/audio/engine.js', '/js/store/settings.js', '/js/core/lick.js'].map(imp));
  saveSettings({ latencyMs: 0, countIn: false });
  let shift = 0;
  let feeder = null;
  const startFeeding = () => {
    clearInterval(mic.timer); // replace the fake mic's beep with frames we control
    if (feeder) return;
    feeder = t.win().setInterval(() => {
      const lick = engine.lick, beat = engine.currentBeat();
      if (!lick || beat == null || beat < 0) return;
      const b = beat % (lick.bars * 4);
      const n = lick.notes.find((x) => b >= x.t && b < x.t + x.d * 0.85);
      const f = { time: engine.ctx.currentTime, midi: n ? soundingMidi(n) + shift : null, clarity: n ? 0.95 : 0, rms: n ? 0.2 : 0.001, env: n ? 0.2 : 0.001 };
      mic.listeners.forEach((fn) => fn(f));
    }, 20);
  };
  const cont = () => t.$('#page-learn .step-foot .btn');
  const loopMs = () => (engine.lick ? engine.lick.bars * 4 * 60 / 120 * 1000 : 4000);
  let firstPlay = true;

  /** Pass a play step for real (with simulated right notes); the first one also proves wrong notes fail. */
  async function passPlayStep() {
    t.check('no "I played it" shortcut', !/I played it/.test(t.$('#page-learn .runner').textContent));
    t.check('continue locked before playing', cont().disabled, cont().textContent);
    const bpm = t.$('#page-learn .runner .tempo input[type=range]');
    bpm.value = 120; bpm.dispatchEvent(new (t.win().Event)('input'));
    t.click(t.byText('#page-learn .btn', 'Play along'));
    await t.wait(1200);
    startFeeding();
    if (firstPlay) {
      firstPlay = false;
      t.check('mic enabled', mic.active);
      shift = 1; // a half step off
      await t.wait(loopMs() * 2 + 400);
      t.check('wrong notes are scored as fails', t.$$('#page-learn .attempt.no').length >= 1, t.$('#page-learn .attempts').textContent);
      t.check('continue still locked after wrong notes', cont().disabled);
      shift = 0;
    }
    for (let i = 0; i < 40 && cont().disabled; i++) await t.wait(250);
    t.check('right notes pass, continue unlocks', !cont().disabled, t.$('#page-learn .attempts').textContent);
    t.check('player stopped after passing', !t.$('#page-learn .runner .play').classList.contains('playing'));
  }

  /** Go through the open lesson: learn → Continue, quiz → right answer, play → pass it. */
  async function runLesson() {
    for (let guard = 0; guard < 30 && t.$('#page-learn .runner .step'); guard++) {
      const choices = t.$$('#page-learn .choice');
      if (choices.length) for (const c of choices) { if (t.$('#page-learn .choice.right')) break; c.click(); await t.wait(30); }
      if (t.$('#page-learn .runner .player')) await passPlayStep();
      if (!cont() || cont().disabled) break;
      cont().click();
      await t.wait(150);
    }
  }

  t.nav('learn');
  await t.wait(400);
  const dlg = t.$('dialog.welcome');
  t.check('welcome tour shows on first visit', !!dlg);
  if (dlg) { t.click(t.byText('dialog.welcome .btn', "Let's go")); await t.wait(200); }
  t.check('path shows units', t.$$('#page-learn .unit').length >= 5, String(t.$$('#page-learn .unit').length));
  t.check('first unit is entry level', /Entry/.test(t.$('#page-learn .unit .level-chip').textContent));
  t.check('next lesson is highlighted', !!t.$('#page-learn .node.next'));
  t.check('HUD shows level and XP', /Level 1/.test(t.$('#page-learn .hud').textContent));
  t.click(t.byText('#page-learn .btn', 'Start'));
  await t.wait(200);
  t.check('lesson runner opened', !!t.$('#page-learn .runner'));
  await runLesson();
  t.win().clearInterval(feeder);
  t.check('results screen', /complete/i.test(t.$('#page-learn .result-card h2')?.textContent || ''), t.$('#page-learn')?.textContent.slice(0, 160));
  t.check('XP awarded', /\+\d+ XP/.test(t.$('#page-learn .xp-gain')?.textContent || ''));
  t.click(t.byText('#page-learn .btn', 'Back to the path'));
  await t.wait(150);
  t.check('back on the path, first lesson has stars', /★/.test(t.$('#page-learn .node.done .node-stars')?.textContent || ''));
  t.check('practice round button', !!t.byText('#page-learn .btn', 'Practice round'));
}
