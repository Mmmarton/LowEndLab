// Render a lick to a PNG: header (title + facts) and the full tab in page layout.

import { drawTab, pageLayout, THEMES } from './tab.js';

export function renderLickImage(lick, { width = 1200, theme = 'light', scale = 2 } = {}) {
  const th = THEMES[theme];
  const facts = (lick.info || []).filter((i) => i.value);
  const headerH = 70 + Math.ceil(facts.length / 3) * 20;
  const tab = pageLayout(lick, width - 32, 1.1);
  const footerH = 30;
  const height = headerH + tab.height + footerH;
  const canvas = document.createElement('canvas');
  canvas.width = width * scale;
  canvas.height = height * scale;
  const ctx = canvas.getContext('2d');
  ctx.scale(scale, scale);
  ctx.fillStyle = th.bg;
  ctx.fillRect(0, 0, width, height);

  ctx.fillStyle = th.note;
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(lick.title, 24, 40);
  ctx.font = '14px system-ui, sans-serif';
  ctx.fillStyle = th.label;
  const sub = `${lick.key.name} · ${lick.bpm} BPM · ${lick.bars} bar${lick.bars > 1 ? 's' : ''}`;
  ctx.fillText(sub, 24, 62);
  ctx.font = '13px system-ui, sans-serif';
  const colW = (width - 48) / 3;
  facts.forEach((f, i) => {
    const x = 24 + (i % 3) * colW, y = 86 + Math.floor(i / 3) * 20;
    ctx.fillStyle = th.label;
    ctx.fillText(`${f.label}:`, x, y);
    const lw = ctx.measureText(`${f.label}: `).width;
    ctx.fillStyle = th.note;
    let v = String(f.value);
    while (ctx.measureText(v).width > colW - lw - 12 && v.length > 4) v = v.slice(0, -2);
    if (v !== String(f.value)) v += '…';
    ctx.fillText(v, x + lw, y);
  });

  ctx.save();
  ctx.translate(16, headerH);
  drawTab(ctx, lick, width - 32, tab.height, { mode: 'page', zoom: 1.1, beat: null, theme: th });
  ctx.restore();

  ctx.fillStyle = th.label;
  ctx.font = '11px system-ui, sans-serif';
  ctx.fillText(`Low End Lab${lick.seed != null ? ` · seed ${lick.seed}` : ''} · orange = root note`, 24, height - 12);
  return canvas;
}

export function lickToPngBlob(lick, opts) {
  const canvas = renderLickImage(lick, opts);
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
}
