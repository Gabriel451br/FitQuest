// Emblema do nível (escudo esportivo) e o radar dos pilares.
import { html } from '../lib.js';
import { levelAt, levelByName, PILLARS } from '../levels.js';
import { Plot } from '../charts.js';
import { num } from '../util.js';

const SHIELD = 'M50 8 L84 19 V50 C84 71 69 85 50 93 C31 85 16 71 16 50 V19 Z';
// Símbolo de cada nível, em 100×100, dentro do escudo
const GLYPH = [
  'M24 42h7v-6h8v11h22V36h8v6h7v16h-7v6h-8V53H39v11h-8v-6h-7z', // halter
  'M56 22 32 54h15l-5 26 26-35H52z', // raio
  'M33 26h5v3h31l-8 12 8 12H38v24h-5z', // bandeira
  'M28 26l9 2 13 17 13-17 9-2-2 9-14 17 7 9 5-4 4 4-6 6 5 6-4 4-6-6-6 5-4-4 4-4-5-7-5 7 4 4-4 4-6-5-6 6-4-4 5-6-6-6 4-4 5 4 7-9-14-17z', // espadas
  'M47 19h6v8c12 1 20 10 20 22v24l-13 6V60l6-7H53v28h-6V53H34l6 7v19l-13-6V49c0-12 8-21 20-22z', // elmo
  'M40 34h20v42H40zM22 48h16v28H22zM62 56h16v20H62zM50 17l3 6 7 1-5 5 1 6-6-3-6 3 1-6-5-5 7-1z', // pódio
  'M35 24h30v5h11c0 14-5 20-13 21-2 5-5 7-9 8v9h9v8H37v-8h9v-9c-4-1-7-3-9-8-8-1-13-7-13-21h11zm-5 10c1 5 3 8 6 9-1-3-1-6-1-9zm40 0h-5c0 3 0 6-1 9 3-1 5-4 6-9z', // taça
  'M52 18c2 12 18 19 18 38 0 13-9 22-20 22s-20-9-20-22c0-9 5-14 9-20 1 6 3 8 6 9 2-9 1-18 7-27zm-1 34c-4 5-8 8-8 14 0 5 3 8 7 8s7-3 7-8c0-6-4-9-6-14z', // chama
  'M50 20 78 74H22zM50 33l-8 16 5 5 4-5 4 5 3-5z', // montanha
  'M24 34l14 13 12-23 12 23 14-13-5 33H29zM30 71h40v7H30z', // coroa
];
const RAYS = Array.from({ length: 24 }, (_, i) => { const a = (i * Math.PI) / 12; const p = (r, d) => `${(50 + r * Math.cos(a + d)).toFixed(1)},${(50 + r * Math.sin(a + d)).toFixed(1)}`; return `${p(40, -0.07)} ${p(58, 0)} ${p(40, 0.07)}`; });
// Louros: folhas espelhadas ao lado do escudo
const LEAVES = [[7, 82, 55], [0, 68, 30], [-3, 53, 10], [-1, 38, -10], [4, 24, -28]];
const INK_GLYPH = [7, 8, 10];

export function Emblem({ level, size = 22, locked = false }) {
  const L = levelAt(level);
  const n = L.level;
  const big = size >= 40; // em tamanho pequeno só escudo e símbolo
  return html`<svg class=${`emb ${locked ? 'locked' : ''}`} style=${`--lv:${L.color};--gl:${INK_GLYPH.includes(n) ? '#0b0b0b' : '#fff'}`} width=${size} height=${size} viewBox=${big ? '-14 -8 128 114' : '12 4 76 92'} role="img" aria-label=${`Nível ${n}, ${L.name}`}>
    ${big && n >= 9 && RAYS.map((p) => html`<polygon class="e-ray" points=${p} />`)}
    ${big && n >= 6 && [1, -1].map((d) => html`<g transform=${d < 0 ? 'translate(100 0) scale(-1 1)' : ''}>${LEAVES.map(([x, y, r]) => html`<ellipse class="e-leaf" cx=${x} cy=${y} rx="4.2" ry="9" transform=${`rotate(${r} ${x} ${y})`} />`)}</g>`)}
    <path class="e-sh" d=${SHIELD} />
    ${big && n >= 3 && html`<path class="e-rim" d=${SHIELD} transform="translate(50 50) scale(.88) translate(-50 -50)" />`}
    <path class="e-gl" fill-rule="evenodd" d=${GLYPH[n - 1]} transform=${big ? 'translate(50 49) scale(.8) translate(-50 -50)' : 'translate(50 49) scale(.98) translate(-50 -50)'} />
  </svg>`;
}

/** Nível de outra pessoa. Perfis de versões antigas podem não ter. */
export function LevelTag({ p }) {
  const L = levelByName(p.title);
  return L ? html`<span class="lv-tag"><${Emblem} level=${L.level} size=${18} />${p.title === L.fem ? L.fem : L.name}</span>` : html`<span class="lv-tag">sem nível novo</span>`;
}

const KEYS = Object.keys(PILLARS);
export function Radar({ pillars, need = {} }) {
  const cx = 160, cy = 122, R = 84;
  const pt = (i, v) => { const a = -Math.PI / 2 + (i * 2 * Math.PI) / KEYS.length; return [cx + Math.cos(a) * R * (v / 5), cy + Math.sin(a) * R * (v / 5)]; };
  const poly = (f) => KEYS.map((k, i) => pt(i, f(k)).map((v) => v.toFixed(1)).join(',')).join(' ');
  const hasNeed = Object.keys(need).length > 0;
  const pc = ([x, y]) => ({ x: ((x + 24) / 368) * 100, y: (y / 236) * 100 });
  const pts = KEYS.map((k, i) => {
    const dot = pc(pt(i, Math.max(0.12, pillars[k].score)));
    return { x: dot.x, hit: pc(pt(i, 5)), title: PILLARS[k].label, dots: [dot], rows: [['Nota', `${num(pillars[k].score, 1)} de 5`], ...(need[k] ? [['Próximo nível', num(need[k], 1)]] : [])] };
  });
  return html`<${Plot} cls="radar-plot" guide=${false} pts=${pts}><svg class="radar" viewBox="-24 0 368 236" role="img" aria-label=${KEYS.map((k) => `${PILLARS[k].label} ${num(pillars[k].score, 1)} de 5`).join(', ')}>
    ${[1, 2, 3, 4, 5].map((v) => html`<polygon class="rg" points=${poly(() => v)} />`)}
    ${hasNeed && html`<polygon class="rn" points=${poly((k) => need[k] ?? 0)} />`}
    <polygon class="rv" points=${poly((k) => Math.max(0.12, pillars[k].score))} />
    ${KEYS.map((k, i) => { const [x, y] = pt(i, 6.1); const an = Math.abs(x - cx) < 12 ? 'middle' : x > cx ? 'start' : 'end'; return html`<text x=${x} y=${y - 1} text-anchor=${an}>${PILLARS[k].label}</text><text class="rs" x=${x} y=${y + 13} text-anchor=${an}>${num(pillars[k].score, 1)}</text>`; })}
  </svg><//>`;
}
