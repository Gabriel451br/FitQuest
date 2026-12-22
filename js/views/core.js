// Núcleo: o símbolo do nível (malha hexagonal que vai ficando densa) e o radar dos pilares.
import { html } from '../lib.js';
import { levelAt, levelByName, PILLARS } from '../density.js';
import { num } from '../util.js';

// 19 células: centro, anel de 6 e anel de 12, em ordem de ângulo
const CELLS = (() => {
  const out = [];
  for (let q = -2; q <= 2; q++) for (let r = Math.max(-2, -q - 2); r <= Math.min(2, -q + 2); r++) {
    const ring = Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r));
    const x = Math.sqrt(3) * (q + r / 2);
    const y = 1.5 * r;
    out.push({ x, y, ring, a: (Math.atan2(y, x) + Math.PI * 2 + 1e-6) % (Math.PI * 2) });
  }
  out.sort((a, b) => a.ring - b.ring || a.a - b.a);
  const n = [0, 0, 0];
  return out.map((c) => ({ ...c, i: n[c.ring]++ }));
})();
// Desenho de cada nível: sempre simétrico e com mais células que o anterior (1, 3, 4, 6, 7, 10, 13, 16, 18, 19)
const FILL = [
  (c) => c.ring === 0,
  (c) => c.ring === 1 && c.i % 2 === 1,
  (c) => c.ring === 0 || (c.ring === 1 && c.i % 2 === 1),
  (c) => c.ring === 1,
  (c) => c.ring <= 1,
  (c) => c.ring <= 1 || c.i % 4 === 2,
  (c) => c.ring <= 1 || c.i % 2 === 0,
  (c) => c.ring <= 1 || c.i % 4 !== 3,
  (c) => c.ring > 0,
  () => true,
];
const hex = (x, y, r) => Array.from({ length: 6 }, (_, i) => { const a = (Math.PI / 3) * i + Math.PI / 6; return `${(x + r * Math.cos(a)).toFixed(2)},${(y + r * Math.sin(a)).toFixed(2)}`; }).join(' ');

export function CoreBadge({ level, size = 22 }) {
  const L = levelAt(level);
  const on = FILL[L.level - 1];
  return html`<svg class="core" width=${size} height=${size} viewBox="-5 -5 10 10" role="img" aria-label=${`Nível ${L.level}, ${L.name}`}>
    ${CELLS.map((c, i) => html`<polygon key=${i} points=${hex(c.x, c.y, on(c) ? 0.93 : 0.8)} class=${on(c) ? 'on' : ''} style=${on(c) ? `fill:${L.color}` : ''} />`)}
  </svg>`;
}

/** Nível de outra pessoa. Perfis de versões antigas ainda não têm material. */
export function LevelTag({ p }) {
  const L = levelByName(p.title);
  return L ? html`<span class="lv-tag"><${CoreBadge} level=${L.level} size=${16} />${L.name}</span>` : html`<span class="lv-tag">sem nível novo</span>`;
}

const KEYS = Object.keys(PILLARS);
export function Radar({ pillars, need = {} }) {
  const cx = 160, cy = 122, R = 84;
  const pt = (i, v) => { const a = -Math.PI / 2 + (i * 2 * Math.PI) / KEYS.length; return [cx + Math.cos(a) * R * (v / 5), cy + Math.sin(a) * R * (v / 5)]; };
  const poly = (f) => KEYS.map((k, i) => pt(i, f(k)).map((v) => v.toFixed(1)).join(',')).join(' ');
  const hasNeed = Object.keys(need).length > 0;
  return html`<svg class="radar" viewBox="-24 0 368 236" role="img" aria-label=${KEYS.map((k) => `${PILLARS[k].label} ${num(pillars[k].score, 1)} de 5`).join(', ')}>
    ${[1, 2, 3, 4, 5].map((v) => html`<polygon class="rg" points=${poly(() => v)} />`)}
    ${hasNeed && html`<polygon class="rn" points=${poly((k) => need[k] ?? 0)} />`}
    <polygon class="rv" points=${poly((k) => Math.max(0.12, pillars[k].score))} />
    ${KEYS.map((k, i) => { const [x, y] = pt(i, 6.1); const an = Math.abs(x - cx) < 12 ? 'middle' : x > cx ? 'start' : 'end'; return html`<text x=${x} y=${y - 1} text-anchor=${an}>${PILLARS[k].label}</text><text class="rs" x=${x} y=${y + 13} text-anchor=${an}>${num(pillars[k].score, 1)}</text>`; })}
  </svg>`;
}
