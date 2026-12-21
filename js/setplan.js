// Estrutura de séries de um exercício na sessão: aquecimento (W), feeder/aproximação (AP),
// trabalho / top set / back-off e as técnicas avançadas (drop, rest-pause, myo-reps, cluster,
// pirâmide, falha, negativas). Usado por startSession para treinos do montador.
import { parseRepRange } from './training.js';

const roundTo = (kg, step) => (kg ? Math.max(step, Math.round(kg / step) * step) : null);
const blank = (o = {}) => ({ kg: null, reps: null, rpe: null, pct: null, done: false, kind: 'work', auto: { kg: true, pct: true }, ...o });

// Rampas: [fração da carga de trabalho, reps]
const WARM = { 1: [[0.6, '6']], 2: [[0.5, '8'], [0.7, '5']], 3: [[0.4, '10'], [0.6, '5'], [0.75, '3']] };
const FEED = { 1: [[0.85, '2']], 2: [[0.8, '3'], [0.9, '1']] };

/**
 * e: item do treino { reps, prog, warm, feed, tech }
 * work: séries de trabalho já montadas (do esquema %RM/RPE) ou null para gerar n séries
 * opts: { n, deload, workKg (carga sugerida), step }
 */
export function expandSets(e, work, { n = 3, deload = false, workKg = null, step = 2.5 } = {}) {
  let sets = work ? work.map((x) => ({ ...x })) : Array.from({ length: n }, (_, i) => blank({
    kind: e.prog === 'topset' && n >= 2 ? (i === 0 ? 'top' : 'backoff') : 'work',
  }));
  const ref = sets.find((x) => x.kind !== 'warmup')?.kg ?? workKg ?? null;
  const tech = deload ? null : e.tech;
  const range = parseRepRange(e.reps);
  const main = sets.filter((x) => x.kind !== 'warmup' && x.kind !== 'top');
  const last = sets[sets.length - 1];
  switch (tech) {
    case 'piramide':
      if (range && main.length > 1) main.forEach((x, i) => { x.tReps = String(Math.round(range.max - ((range.max - range.min) * i) / (main.length - 1))); });
      break;
    case 'cluster': main.forEach((x) => { x.kind = 'cluster'; }); break;
    case 'falha': if (last) last.kind = 'failure'; break;
    case 'negativa': if (last) last.kind = 'negative'; break;
    case 'myo':
      sets = [blank({ tReps: '12-20' }), ...Array.from({ length: Math.max(3, sets.length) }, () => blank({ kind: 'myo', tReps: '3-5' }))];
      break;
    case 'drop': sets.push(blank({ kind: 'drop', tReps: 'falha', kg: roundTo(ref ? ref * 0.8 : null, step) })); break;
    case 'restpause': sets.push(blank({ kind: 'restpause', tReps: '2-4', kg: ref }), blank({ kind: 'restpause', tReps: '2-4', kg: ref })); break;
    default: break;
  }
  const w = Math.min(3, Math.max(0, deload ? Math.min(1, e.warm ?? 0) : e.warm ?? 0));
  const f = deload ? 0 : Math.min(2, Math.max(0, e.feed ?? 0));
  const pre = [
    ...(WARM[w] ?? []).map(([fr, reps]) => blank({ kind: 'warmup', tReps: reps, kg: roundTo(ref ? ref * fr : null, step) })),
    ...(FEED[f] ?? []).map(([fr, reps]) => blank({ kind: 'feeder', tReps: reps, kg: roundTo(ref ? ref * fr : null, step) })),
  ];
  return [...pre, ...sets];
}
