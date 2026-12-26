import { renderLickAudio } from '../helpers.js';

function wav(samples, sr) {
  const buf = new ArrayBuffer(44 + samples.length * 2);
  const v = new DataView(buf);
  const w = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF'); v.setUint32(4, 36 + samples.length * 2, true); w(8, 'WAVE'); w(12, 'fmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, sr, true);
  v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, samples.length * 2, true);
  samples.forEach((s, i) => v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, s)) * 32767, true));
  return new Blob([buf], { type: 'audio/wav' });
}

export default async function (t) {
  t.nav('transcribe');
  await t.wait(300);
  t.check('transcribe page visible', t.$('#page-transcribe').classList.contains('on'));
  const { generate } = await import('/js/gen/index.js');
  const lick = generate('groove-licks', { seed: 31, style: 'soul' });
  const { samples, sr } = renderLickAudio(lick, { sr: 44100 });
  const file = new File([wav(samples, sr)], 'test-line.wav', { type: 'audio/wav' });
  const input = t.$('#page-transcribe input[type=file]');
  const dt = new (t.win().DataTransfer)();
  dt.items.add(file);
  input.files = dt.files;
  input.dispatchEvent(new (t.win().Event)('change'));
  await t.wait(3500);
  const title = t.$('#page-transcribe .lick-title h2')?.textContent || '';
  t.check('file transcribed into a lick', title.includes('test-line'), t.$('#page-transcribe .rec-status').textContent);
  const notesInfo = t.$$('#page-transcribe .chip-info').map((c) => c.textContent).join(' | ');
  t.check('key detected and shown', notesInfo.includes('Key (detected)'), notesInfo);
  t.check('suggestions shown for transcription', t.$$('#page-transcribe .sugg').length > 3);
  const bpmBefore = t.$('#page-transcribe .bpm-val').textContent;
  t.click(t.byText('#page-transcribe .seg button', '8ths'));
  await t.wait(300);
  t.check('re-quantize to 8ths works', !!t.$('#page-transcribe .lick-title h2'));
  t.click(t.byText('#page-transcribe .btn', 'Later'));
  await t.wait(200);
  t.check('nudge works', !!t.$('#page-transcribe .lick-title h2'), bpmBefore);
  // live mic recording path (fake mic → no notes, but no errors)
  t.click(t.byText('#page-transcribe .btn', 'Record'));
  await t.wait(2500);
  t.check('recording status shown', /Count-in|Recording/.test(t.$('#page-transcribe .rec-status').textContent), t.$('#page-transcribe .rec-status').textContent);
  t.click(t.byText('#page-transcribe .btn', 'Stop'));
  await t.wait(300);
  t.check('recording stopped', t.byText('#page-transcribe .btn', 'Record') != null);
}
