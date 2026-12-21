// Mapa corporal (frente e costas) com os grupos musculares clicáveis.
// Estilo geométrico/low-poly, coerente com o visual "brutal" do app.
import { html } from '../lib.js';
import { MUSCLES } from '../data/exercises.js';

const mirror = (pts) => pts.split(' ').map((p) => { const [x, y] = p.split(',').map(Number); return `${120 - x},${y}`; }).join(' ');
const pair = (m, pts) => [[m, pts], [m, mirror(pts)]];

const FRONT = [
  ['pescoco', '54,27 66,27 68,37 52,37'],
  ...pair('trapezio', '52,36 41,41 50,42'),
  ...pair('ombros', '41,41 32,45 28,57 34,62 41,53 45,43'),
  ...pair('peito', '46,43 59,43 59,61 51,64 42,58 42,50'),
  ...pair('biceps', '34,63 28,60 25,74 27,85 32,84 36,72'),
  ...pair('antebraco', '27,88 32,87 31,108 24,112 21,98'),
  ['abdomen', '50,66 70,66 69,100 60,107 51,100'],
  ...pair('abdomen', '42,61 49,66 50,99 45,93 43,77'),
  ...pair('quadriceps', '45,106 59,113 58,156 52,164 46,158 41,131'),
  ...pair('panturrilha', '45,175 55,175 55,203 51,225 47,223 43,200'),
];
const FRONT_NEUTRAL = [
  'M60 4 L69 9 L71 20 L66 27 L54 27 L49 20 L51 9 Z',
  'M51 101 L60 108 L69 101 L76 108 L60 115 L44 108 Z',
  'M20 113 L27 113 L28 124 L22 127 L18 120 Z', 'M100 113 L93 113 L92 124 L98 127 L102 120 Z',
  'M46 162 L56 164 L55 173 L46 173 Z', 'M74 162 L64 164 L65 173 L74 173 Z',
  'M45 227 L52 227 L54 234 L42 234 Z', 'M75 227 L68 227 L66 234 L78 234 Z',
];
const BACK = [
  ['pescoco', '54,27 66,27 68,35 52,35'],
  ['trapezio', '60,31 50,36 40,43 52,47 60,70 68,47 80,43 70,36'],
  ...pair('ombros', '40,43 32,46 28,57 35,60 42,50'),
  ...pair('costas', '52,48 42,51 37,61 41,79 49,96 59,98 59,72'),
  ['costas', '50,97 70,97 68,106 52,106'],
  ...pair('triceps', '35,61 28,60 25,74 27,85 33,84 37,70'),
  ...pair('antebraco', '27,88 32,87 31,108 24,112 21,98'),
  ...pair('gluteos', '45,107 59,108 59,128 51,134 43,126'),
  ...pair('posterior', '43,132 58,135 57,164 51,170 45,162'),
  ...pair('panturrilha', '44,175 57,175 57,192 52,212 46,208 43,190'),
];
const BACK_NEUTRAL = [
  'M60 4 L69 9 L71 20 L66 27 L54 27 L49 20 L51 9 Z',
  'M20 113 L27 113 L28 124 L22 127 L18 120 Z', 'M100 113 L93 113 L92 124 L98 127 L102 120 Z',
  'M46 170 L56 168 L56 174 L45 174 Z', 'M74 170 L64 168 L64 174 L75 174 Z',
  'M47 212 L52 214 L52 226 L46 226 Z', 'M73 212 L68 214 L68 226 L74 226 Z',
  'M44 227 L53 227 L54 234 L42 234 Z', 'M76 227 L67 227 L66 234 L78 234 Z',
];

function Figure({ title, shapes, neutral, cls, onTap, sel }) {
  return html`
    <figure class="bm-fig">
      <svg viewBox="0 0 120 240" role="group" aria-label=${title}>
        ${neutral.map((d) => html`<path class="bm-n" d=${d} />`)}
        ${shapes.map(([m, pts], i) => html`
          <polygon key=${i} points=${pts} class=${`bm-r ${cls(m)} ${sel === m ? 'sel' : ''}`} onClick=${onTap ? () => onTap(m) : null}>
            <title>${MUSCLES[m]}</title>
          </polygon>`)}
      </svg>
      <figcaption>${title}</figcaption>
    </figure>
  `;
}

/**
 * cls(m) → classe de cor do grupo (ex.: 'p-foco', 'z-ideal'); onTap(m) opcional.
 */
export function BodyMap({ cls, onTap, sel, legend }) {
  return html`
    <div class="bm">
      <div class="bm-figs">
        <${Figure} title="Frente" shapes=${FRONT} neutral=${FRONT_NEUTRAL} cls=${cls} onTap=${onTap} sel=${sel} />
        <${Figure} title="Costas" shapes=${BACK} neutral=${BACK_NEUTRAL} cls=${cls} onTap=${onTap} sel=${sel} />
      </div>
      ${legend && html`<div class="bm-legend">${legend.map(([c, l]) => html`<span><i class=${`bm-sw ${c}`}></i>${l}</span>`)}</div>`}
    </div>
  `;
}
