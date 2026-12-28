// Gráficos SVG minimalistas (sem dependências).
import { html, useState, useEffect, useRef } from './lib.js';
import { fmtDate, diffDays, num } from './util.js';

const W = 340;

/**
 * Camada de seleção de qualquer gráfico: toque num ponto (ou deslize o dedo de lado) e aparece o
 * valor daquele ponto. Tocar de novo, ou fora, fecha. No computador basta passar o mouse; no
 * teclado, setas. pts: [{ x, title, rows: [[rótulo, valor, classe?]], dots: [{ x, y, cls? }], hit? }],
 * com x e y em % da área. hit: { x, y } quando a escolha depende das duas direções (radar).
 */
export function Plot({ pts, cls = '', guide = true, children }) {
  const box = useRef(null);
  const touch = useRef(null);
  const [sel, setSel] = useState(null);
  const sig = `${pts.length}|${pts[0]?.title}|${pts[pts.length - 1]?.title}`;
  useEffect(() => setSel(null), [sig]); // mudou o período: o índice já não vale
  const open = sel != null && !!pts[sel];
  useEffect(() => {
    if (!open) return undefined;
    const out = (e) => { if (!box.current?.contains(e.target)) setSel(null); };
    document.addEventListener('pointerdown', out, true);
    return () => document.removeEventListener('pointerdown', out, true);
  }, [open]);

  const at = (e) => {
    const r = box.current.getBoundingClientRect();
    const px = e.clientX - r.left;
    const py = e.clientY - r.top;
    let best = 0;
    let min = Infinity;
    pts.forEach((p, i) => {
      const d = p.hit
        ? Math.hypot((p.hit.x / 100) * r.width - px, (p.hit.y / 100) * r.height - py)
        : Math.abs((p.x / 100) * r.width - px);
      if (d < min) { min = d; best = i; }
    });
    return best;
  };
  const down = (e) => {
    if (e.pointerType !== 'mouse' && e.isPrimary) touch.current = { x: e.clientX, y: e.clientY, drag: false };
  };
  const move = (e) => {
    if (e.pointerType === 'mouse') return setSel(at(e));
    const t = touch.current;
    if (!t || !e.isPrimary) return undefined;
    if (!t.drag && Math.abs(e.clientX - t.x) > 6) t.drag = true;
    return t.drag ? setSel(at(e)) : undefined;
  };
  const up = (e) => {
    const t = touch.current;
    touch.current = null;
    if (!t || t.drag) return;
    const i = at(e);
    setSel(i === sel ? null : i);
  };
  const key = (e) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (step) {
      e.preventDefault();
      setSel(Math.min(pts.length - 1, Math.max(0, sel == null ? (step > 0 ? 0 : pts.length - 1) : sel + step)));
    } else if (e.key === 'Escape' && open) {
      e.stopPropagation();
      setSel(null);
    }
  };
  const p = open ? pts[sel] : null;
  return html`
    <div class=${`plot ${cls}`} ref=${box} tabindex="0" role="group" aria-label="Gráfico: toque num ponto para ver o valor"
      onPointerDown=${down} onPointerMove=${move} onPointerUp=${up} onPointerCancel=${() => { touch.current = null; }}
      onPointerLeave=${(e) => e.pointerType === 'mouse' && setSel(null)} onKeyDown=${key}>
      ${children}
      ${p && guide && html`<i class="plot-line" style=${`left:${p.x}%`}></i>`}
      ${p && p.dots.map((d) => html`<i class=${`plot-dot ${d.cls ?? ''}`} style=${`left:${d.x}%;top:${d.y}%`}></i>`)}
      <div class=${`plot-tip ${p ? 'on' : ''}`} aria-live="polite" style=${p ? (p.x > 50 ? `right:calc(${100 - p.x}% + 14px)` : `left:calc(${p.x}% + 14px)`) : ''}>
        ${p && html`<small>${p.title}</small>${p.rows.map(([l, v, c]) => html`<span>${l && html`<em class=${c ?? ''}>${l}</em>`}<b>${v}</b></span>`)}`}
      </div>
    </div>
  `;
}

// Linha miniatura (sem eixos). points: [{ date, y }]
export function Spark({ points, unit = '', decimals = 1 }) {
  const ys = points.map((p) => p.y);
  const lo = Math.min(...ys);
  const hi = Math.max(...ys);
  const x = (i) => (i / (points.length - 1)) * 100;
  const y = (v) => 28 - ((v - lo) / (hi - lo || 1)) * 24;
  return html`
    <${Plot} cls="spark" pts=${points.map((p, i) => ({ x: x(i), title: fmtDate(p.date), rows: [['', `${num(p.y, decimals)}${unit}`]], dots: [{ x: x(i), y: (y(p.y) / 32) * 100 }] }))}>
      <svg viewBox="0 0 100 32" preserveAspectRatio="none" aria-hidden="true"><path d=${points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.y).toFixed(1)}`).join('')} /></svg>
    <//>`;
}

function niceRange(min, max) {
  if (min === max) {
    const pad = Math.abs(min) * 0.05 || 1;
    return [min - pad, max + pad];
  }
  const pad = (max - min) * 0.12;
  return [min - pad, max + pad];
}

// points: [{ date: 'YYYY-MM-DD', y }]; format: texto do valor selecionado, se não for número + unidade
export function LineChart({ points, height = 160, unit = '', decimals = 1, goal = null, format = null }) {
  if (!points || points.length < 2) {
    return html`<div class="empty-chart">Registre ao menos 2 pontos para ver o gráfico.</div>`;
  }
  const H = height;
  const pl = 36, pr = 10, pt = 12, pb = 22;
  const sorted = [...points].sort((a, b) => a.date.localeCompare(b.date));
  const first = sorted[0].date;
  const span = Math.max(1, diffDays(sorted[sorted.length - 1].date, first));
  const ys = sorted.map((p) => p.y).concat(goal != null ? [goal] : []);
  const [lo, hi] = niceRange(Math.min(...ys), Math.max(...ys));
  const x = (d) => pl + (diffDays(d, first) / span) * (W - pl - pr);
  const y = (v) => pt + (1 - (v - lo) / (hi - lo)) * (H - pt - pb);
  const path = sorted.map((p, i) => `${i ? 'L' : 'M'}${x(p.date).toFixed(1)},${y(p.y).toFixed(1)}`).join('');
  const area = `${path}L${x(sorted[sorted.length - 1].date).toFixed(1)},${H - pb}L${pl},${H - pb}Z`;
  const ticks = [lo + (hi - lo) * 0.15, (lo + hi) / 2, hi - (hi - lo) * 0.15];
  const showPts = sorted.length <= 40;
  const text = format ?? ((v) => `${num(v, decimals)}${unit}`);
  const pts = sorted.map((p) => {
    const px = (x(p.date) / W) * 100;
    return { x: px, title: fmtDate(p.date, { year: true }), rows: [['', text(p.y)]], dots: [{ x: px, y: (y(p.y) / H) * 100 }] };
  });
  return html`
    <${Plot} pts=${pts}><svg class="chart" viewBox=${`0 0 ${W} ${H}`} role="img" aria-label="Gráfico de evolução">
      ${ticks.map((t) => html`
        <line class="grid" x1=${pl} x2=${W - pr} y1=${y(t)} y2=${y(t)} />
        <text x=${pl - 6} y=${y(t) + 3} text-anchor="end">${num(t, decimals && hi - lo < 10 ? 1 : 0)}</text>
      `)}
      ${goal != null && html`
        <line x1=${pl} x2=${W - pr} y1=${y(goal)} y2=${y(goal)} stroke="var(--danger)" stroke-width="1.5" stroke-dasharray="6 4" />
        <text x=${W - pr} y=${y(goal) - 4} text-anchor="end" style="fill:var(--danger)">meta ${num(goal, decimals)}${unit}</text>
      `}
      <path class="area" d=${area} />
      <path class="line" d=${path} />
      ${showPts && sorted.map((p) => html`<rect class="pt" x=${x(p.date) - 3.5} y=${y(p.y) - 3.5} width="7" height="7" />`)}
      <line class="axis" x1=${pl} x2=${W - pr} y1=${H - pb} y2=${H - pb} />
      <text x=${pl} y=${H - 6}>${fmtDate(first)}</text>
      <text x=${W - pr} y=${H - 6} text-anchor="end">${fmtDate(sorted[sorted.length - 1].date)}</text>
    </svg><//>
  `;
}

// bars: [{ label, value, hi?, title? }]
export function BarChart({ bars, height = 140, target = null, unit = '', decimals = 0 }) {
  if (!bars?.length) return null;
  const H = height;
  const pl = 8, pr = 8, pt = 14, pb = 20;
  const max = Math.max(...bars.map((b) => b.value), target ?? 0, 1) * 1.1;
  const bw = (W - pl - pr) / bars.length;
  const y = (v) => pt + (1 - v / max) * (H - pt - pb);
  const pts = bars.map((b, i) => {
    const px = ((pl + i * bw + bw / 2) / W) * 100;
    return { x: px, title: b.title ?? b.label, rows: [['', `${num(b.value, decimals)}${unit}`]], dots: [{ x: px, y: (y(b.value) / H) * 100 }] };
  });
  return html`
    <${Plot} pts=${pts}><svg class="chart" viewBox=${`0 0 ${W} ${H}`} role="img" aria-label="Gráfico de barras">
      ${target != null && html`
        <line x1=${pl} x2=${W - pr} y1=${y(target)} y2=${y(target)} stroke="var(--danger)" stroke-width="1.5" stroke-dasharray="6 4" />
      `}
      ${bars.map((b, i) => html`
        <rect class=${`barr ${b.hi ? 'hi' : ''}`} x=${pl + i * bw + bw * 0.18} y=${y(b.value)} width=${bw * 0.64} height=${Math.max(0, H - pb - y(b.value))} />
        <text x=${pl + i * bw + bw / 2} y=${H - 6} text-anchor="middle">${b.label}</text>
      `)}
      <line class="axis" x1=${pl} x2=${W - pr} y1=${H - pb} y2=${H - pb} />
    </svg><//>
  `;
}

/**
 * Várias séries em % de mudança desde o início do período, no mesmo eixo (nunca dois eixos).
 * series: [{ key, label, points: [{ date, y }], cls }] — rótulo direto no fim de cada linha.
 */
export function TrendChart({ series, height = 190 }) {
  const list = series.filter((x) => x.points.length > 1);
  if (!list.length) return html`<div class="empty-chart">Ainda não há dados suficientes neste período.</div>`;
  const H = height;
  const pl = 34, pr = 74, pt = 12, pb = 22;
  const dates = list.flatMap((x) => x.points.map((p) => p.date)).sort();
  const first = dates[0];
  const end = dates[dates.length - 1];
  const span = Math.max(1, diffDays(end, first));
  const ys = list.flatMap((x) => x.points.map((p) => p.y)).concat([0]);
  const [lo, hi] = niceRange(Math.min(...ys), Math.max(...ys));
  const x = (d) => pl + (diffDays(d, first) / span) * (W - pl - pr);
  const y = (v) => pt + (1 - (v - lo) / (hi - lo)) * (H - pt - pb);
  // rótulos sem sobreposição
  const labels = list.map((s) => ({ s, v: s.points[s.points.length - 1].y })).sort((a, b) => b.v - a.v);
  let prev = -99;
  for (const l of labels) { l.y = Math.max(y(l.v) + 3, prev + 22); prev = l.y; }
  const shift = Math.max(0, prev + 9 - (H - pb));
  const pct = (v) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${num(Math.abs(v), 1)}%`;
  const step = [0.5, 1, 2, 5, 10, 20, 50].find((k) => (hi - lo) / k <= 5) ?? 100;
  const ticks = [];
  for (let t = Math.ceil(lo / step) * step; t <= hi; t += step) ticks.push(t);
  // Cada série tem suas próprias datas: mostra o valor mais recente de cada uma até o dia escolhido.
  const pts = [...new Set(dates)].map((d) => {
    const now = list.map((s) => ({ s, p: s.points.filter((q) => q.date <= d).pop() })).filter((r) => r.p);
    return {
      x: (x(d) / W) * 100,
      title: fmtDate(d, { year: true }),
      rows: now.map((r) => [r.s.label, pct(r.p.y), r.s.cls]),
      dots: now.map((r) => ({ x: (x(r.p.date) / W) * 100, y: (y(r.p.y) / H) * 100, cls: r.s.cls })),
    };
  });
  return html`
    <${Plot} pts=${pts}><svg class="chart trend" viewBox=${`0 0 ${W} ${H}`} role="img" aria-label=${labels.map((l) => `${l.s.label} ${pct(l.v)}`).join(', ')}>
      ${ticks.map((t) => html`<line class=${Math.abs(t) < 1e-9 ? 'zero' : 'grid'} x1=${pl} x2=${W - pr} y1=${y(t)} y2=${y(t)} /><text x=${pl - 6} y=${y(t) + 3} text-anchor="end">${num(t, step < 1 ? 1 : 0)}%</text>`)}
      ${list.map((s) => html`<path class=${`tl ${s.cls}`} d=${s.points.map((p, i) => `${i ? 'L' : 'M'}${x(p.date).toFixed(1)},${y(p.y).toFixed(1)}`).join('')} />
        ${s.points.length <= 10 && s.points.map((p) => html`<circle class=${`td ${s.cls}`} cx=${x(p.date)} cy=${y(p.y)} r="4" />`)}`)}
      ${labels.map((l) => html`<circle class=${`td ${l.s.cls}`} cx=${W - pr + 9} cy=${l.y - shift - 3} r="4" /><text class="tn" x=${W - pr + 16} y=${l.y - shift}>${l.s.label}</text><text class="tv" x=${W - pr + 16} y=${l.y - shift + 11}>${pct(l.v)}</text>`)}
      <text x=${pl} y=${H - 5}>${fmtDate(first)}</text>
      <text x=${W - pr} y=${H - 5} text-anchor="end">${fmtDate(end)}</text>
    </svg><//>
  `;
}
