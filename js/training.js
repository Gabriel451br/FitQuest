// Análises de treino (puras): histórico, PRs, volume por grupo e sugestão de progressão.
import { e1rm, setVolume } from './calc.js';
import { MUSCLES } from './data/exercises.js';
import { exerciseById, finishedSessions } from './selectors.js';
import { weekStart } from './util.js';

// Tipos de série. Aquecimento não conta para volume/PR; os demais contam como série válida.
export const SET_KINDS = {
  work: { label: 'Trabalho', short: '', hint: 'Série válida normal' },
  warmup: { label: 'Aquecimento', short: 'W', hint: 'Não conta no volume nem em recordes' },
  feeder: { label: 'Feeder / aproximação', short: 'AP', hint: 'Séries de aproximação (~80–90%, poucas reps) antes da série pesada. Não contam no volume' },
  top: { label: 'Top set', short: 'T', hint: 'Série principal mais pesada' },
  backoff: { label: 'Back-off', short: 'B', hint: 'Série mais leve após a top set' },
  amrap: { label: 'AMRAP', short: 'A+', hint: 'Máximo de reps com boa técnica (as many reps as possible)' },
  speed: { label: 'Speed set', short: 'SP', hint: 'Carga leve, máxima velocidade na concêntrica' },
  drop: { label: 'Drop set', short: 'D', hint: 'Reduz a carga e continua sem descanso' },
  failure: { label: 'Até a falha', short: 'F', hint: 'Levada à falha concêntrica' },
  restpause: { label: 'Rest-pause', short: 'RP', hint: 'Mini pausas de 10–20 s dentro da série' },
  myo: { label: 'Myo-reps', short: 'MY', hint: 'Série de ativação + mini séries' },
  cluster: { label: 'Cluster', short: 'CL', hint: 'Blocos curtos com pausas intra-série' },
  negative: { label: 'Negativa', short: 'N', hint: 'Ênfase na fase excêntrica' },
};

export const setKind = (st) => st.kind ?? (st.warmup ? 'warmup' : 'work');
export const isWarmup = (st) => setKind(st) === 'warmup' || setKind(st) === 'feeder';
export const isWorking = (st) => st.done && !isWarmup(st) && Number(st.reps) > 0;

export function setE1rm(st) {
  return e1rm(Number(st.kg) || 0, Number(st.reps) || 0, Number(st.rpe) || null);
}

// Histórico por exercício, do mais antigo ao mais recente.
export function exerciseHistory(s, exId) {
  const out = [];
  for (const ses of finishedSessions(s)) {
    for (const ex of ses.exercises) {
      if (ex.exId !== exId) continue;
      const sets = ex.sets.filter(isWorking);
      if (!sets.length) continue;
      const best = Math.max(...sets.map(setE1rm));
      out.push({
        date: ses.date,
        sessionId: ses.id,
        sets,
        e1rm: best,
        topKg: Math.max(...sets.map((x) => Number(x.kg) || 0)),
        volume: sets.reduce((a, x) => a + setVolume(x), 0),
      });
    }
  }
  return out;
}

export function lastPerformance(s, exId, excludeSessionId) {
  const h = exerciseHistory(s, exId).filter((x) => x.sessionId !== excludeSessionId);
  return h[h.length - 1] ?? null;
}

export function bestE1rm(s, exId) {
  const h = exerciseHistory(s, exId);
  return h.length ? Math.max(...h.map((x) => x.e1rm)) : 0;
}

// PR: série cujo 1RM estimado supera tudo o que veio antes, incluindo as séries anteriores do mesmo
// treino. Repetir (ou fazer menos que) uma carga × repetições já feita nunca é PR, mesmo com RPE
// menor. A primeira vez que o exercício aparece também não conta.
const newBook = () => ({ best: null, done: [] });
const beats = (book, st) => {
  const kg = Number(st.kg) || 0;
  const reps = Number(st.reps) || 0;
  return setE1rm(st) > (book.best ?? 0) && !book.done.some((d) => d.kg >= kg && d.reps >= reps);
};
const record = (book, st) => {
  if (beats(book, st)) book.best = setE1rm(st);
  book.done.push({ kg: Number(st.kg) || 0, reps: Number(st.reps) || 0 });
};

/** Quais séries da lista (em ordem) bateram recorde. Avança o livro do exercício. */
function runSets(book, sets) {
  const first = book.best == null; // estreia do exercício: só cria a referência
  return sets.map((st) => {
    if (!isWorking(st)) return false;
    const pr = !first && beats(book, st);
    record(book, st);
    return pr;
  });
}

/** Recordes para mostrar durante o treino: para cada bloco de exercício, quais séries são PR. */
export function sessionPrFlags(s, ses) {
  const ids = new Set(ses.exercises.map((e) => e.exId));
  const books = {};
  for (const id of ids) books[id] = newBook();
  for (const x of finishedSessions(s)) {
    if (x.id === ses.id || x.date > ses.date) continue;
    for (const ex of x.exercises) if (ids.has(ex.exId)) ex.sets.filter(isWorking).forEach((st) => record(books[ex.exId], st));
  }
  const fresh = new Set(Object.keys(books).filter((id) => books[id].best == null));
  return ses.exercises.map((ex) => { const f = runSets(books[ex.exId], ex.sets); return fresh.has(ex.exId) ? f.map(() => false) : f; });
}

/** Um recorde por exercício em cada treino, com a melhor marca do dia. */
export function computePRs(s) {
  const books = {};
  const prs = [];
  for (const ses of finishedSessions(s)) {
    const today = {};
    const fresh = new Set();
    for (const ex of ses.exercises) {
      const book = (books[ex.exId] ??= newBook());
      if (book.best == null) fresh.add(ex.exId);
      const prev = today[ex.exId]?.prev ?? book.best;
      const hit = runSets(book, ex.sets).some(Boolean);
      if (hit && !fresh.has(ex.exId)) today[ex.exId] = { sessionId: ses.id, date: ses.date, exId: ex.exId, e1rm: book.best, prev };
    }
    prs.push(...Object.values(today));
  }
  return prs;
}

export function sessionStats(s, ses) {
  let sets = 0;
  let volume = 0;
  let reps = 0;
  for (const ex of ses.exercises) {
    for (const st of ex.sets) {
      if (!isWorking(st)) continue;
      sets++;
      reps += Number(st.reps) || 0;
      volume += setVolume(st);
    }
  }
  const minutes = ses.finishedAt && ses.startedAt ? Math.round((ses.finishedAt - ses.startedAt) / 60000) : null;
  return { sets, volume: Math.round(volume), reps, minutes };
}

// Séries válidas por grupo muscular na semana (primário = 1, secundário = 0,5).
export function weeklySets(s, anyDayOfWeek) {
  const ws = weekStart(anyDayOfWeek);
  const out = Object.fromEntries(Object.keys(MUSCLES).map((k) => [k, 0]));
  for (const ses of finishedSessions(s)) {
    if (weekStart(ses.date) !== ws) continue;
    for (const ex of ses.exercises) {
      const n = ex.sets.filter(isWorking).length;
      if (!n) continue;
      const def = exerciseById(s, ex.exId);
      out[def.primary] = (out[def.primary] ?? 0) + n;
      for (const sec of def.secondary) out[sec] = (out[sec] ?? 0) + n * 0.5;
    }
  }
  return out;
}

export function sessionsInWeek(s, anyDayOfWeek) {
  const ws = weekStart(anyDayOfWeek);
  return finishedSessions(s).filter((x) => weekStart(x.date) === ws);
}

// "8-12" → { min: 8, max: 12 }; "10" → { min: 10, max: 10 }.
export function parseRepRange(r) {
  const m = String(r ?? '').match(/(\d+)\s*(?:[-–a]\s*(\d+))?/);
  if (!m) return null;
  const min = Number(m[1]);
  return { min, max: Number(m[2] ?? m[1]) };
}

// Dupla progressão: bateu o topo da faixa em todas as séries → sobe carga.
export function suggestNext(last, repRange, step = 2.5) {
  if (!last) return null;
  const range = parseRepRange(repRange);
  const topKg = last.topKg;
  const topSets = last.sets.filter((x) => (Number(x.kg) || 0) === topKg);
  if (!range) return { kg: topKg, reps: topSets[0]?.reps, text: `Repita ${topKg} kg e tente +1 rep` };
  const allTop = topSets.every((x) => Number(x.reps) >= range.max);
  if (allTop && topKg > 0) {
    return { kg: topKg + step, reps: range.min, text: `Suba para ${topKg + step} kg × ${range.min}` };
  }
  const minReps = Math.min(...topSets.map((x) => Number(x.reps)));
  return { kg: topKg, reps: Math.min(range.max, minReps + 1), text: `Mantenha ${topKg} kg, busque ${Math.min(range.max, minReps + 1)}+ reps` };
}

// 1RM de referência para %RM: valor informado pelo usuário ou o melhor estimado.
export function oneRmRef(s, exId) {
  const manual = Number(s.exerciseSettings?.[exId]?.oneRm) || 0;
  return manual > 0 ? manual : bestE1rm(s, exId);
}

// Levantamentos básicos sugeridos para %RM.
export const MAIN_LIFTS = ['agachamento', 'supino-reto', 'levantamento-terra', 'desenvolvimento'];

// Sessão (treino livre ou do histórico) → rotina salva para repetir depois.
// Séries de aquecimento não contam no total; a faixa de repetições vem do que foi feito
// (ex.: 10, 9, 8 → "8-10"). Em sessão em andamento, usa as séries preenchidas/planejadas.
export function routineFromSession(ses) {
  return (ses.exercises ?? [])
    .map((e) => {
      const all = e.sets ?? [];
      const done = all.filter((x) => x.done);
      const base = (done.length ? done : all).filter((x) => !isWarmup(x));
      const reps = base.map((x) => Number(x.reps)).filter((n) => n > 0);
      const lo = reps.length ? Math.min(...reps) : null;
      const hi = reps.length ? Math.max(...reps) : null;
      const range = lo == null ? (e.target || '8-12') : lo === hi ? String(lo) : `${lo}-${hi}`;
      return {
        exId: e.exId,
        sets: Math.max(1, base.length || all.length || 3),
        reps: range,
        rest: e.rest ?? 90,
        ...(e.targetRpe != null ? { targetRpe: e.targetRpe } : {}),
        ...(e.targetPct != null ? { targetPct: e.targetPct } : {}),
      };
    })
    .filter((e) => e.exId);
}
