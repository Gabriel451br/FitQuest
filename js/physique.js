// Leitura do físico (pura): cruza medidas, força, volume e simetria por grupo muscular.
// Alimenta o mapa do Corpo, a Evolução, o montador de treino e os pré-requisitos de nível.
import { MUSCLES } from './data/exercises.js';
import { LANDMARKS, MUSCLE_ORDER } from './data/gendb.js';
import { finishedSessions, exerciseById, latestWeight, latestAssessment } from './selectors.js';
import { isWorking, setE1rm } from './training.js';
import { e1rm, composition } from './calc.js';
import { addDays, diffDays, dateKey, num } from './util.js';

// --- Medidas --------------------------------------------------------------------------------

// top = campo direto da avaliação (compatível com as antigas); os demais ficam em `m`.
export const MEASURES = {
  neck: { label: 'Pescoço', top: true, hint: 'Logo abaixo do pomo de Adão, fita levemente inclinada para a frente.', muscles: ['pescoco', 'trapezio'] },
  shoulders: { label: 'Ombros', hint: 'Volta completa pelo ponto mais largo dos deltoides, braços soltos.', muscles: ['ombros', 'trapezio'] },
  chest: { label: 'Peitoral', hint: 'Na linha dos mamilos, no fim de uma expiração normal.', muscles: ['peito', 'costas'] },
  armR: { label: 'Braço direito', hint: 'Contraído, no ponto mais alto do bíceps.', muscles: ['biceps', 'triceps'], pair: 'armL', std: 'arm' },
  armL: { label: 'Braço esquerdo', hint: 'Contraído, no ponto mais alto do bíceps.', muscles: ['biceps', 'triceps'], pair: 'armR', std: 'arm' },
  foreR: { label: 'Antebraço direito', hint: 'Na parte mais grossa, punho cerrado.', muscles: ['antebraco'], pair: 'foreL', std: 'fore' },
  foreL: { label: 'Antebraço esquerdo', hint: 'Na parte mais grossa, punho cerrado.', muscles: ['antebraco'], pair: 'foreR', std: 'fore' },
  waist: { label: 'Cintura', top: true, less: true, hint: 'Na altura do umbigo, relaxado, sem prender a respiração.', muscles: ['abdomen'] },
  hip: { label: 'Quadril', top: true, hint: 'Na parte mais larga do glúteo, pés juntos.', muscles: ['gluteos'] },
  thighR: { label: 'Coxa direita', hint: 'No meio da coxa, em pé, peso dividido nas duas pernas.', muscles: ['quadriceps', 'posterior'], pair: 'thighL', std: 'thigh' },
  thighL: { label: 'Coxa esquerda', hint: 'No meio da coxa, em pé, peso dividido nas duas pernas.', muscles: ['quadriceps', 'posterior'], pair: 'thighR', std: 'thigh' },
  calfR: { label: 'Panturrilha direita', hint: 'Na parte mais grossa, em pé.', muscles: ['panturrilha'], pair: 'calfL', std: 'calf' },
  calfL: { label: 'Panturrilha esquerda', hint: 'Na parte mais grossa, em pé.', muscles: ['panturrilha'], pair: 'calfR', std: 'calf' },
};
export const measureOf = (a, k) => { const v = MEASURES[k]?.top ? a?.[k] : a?.m?.[k]; return Number(v) > 0 ? Number(v) : null; };

// Perímetro ÷ altura: marcos de desenvolvimento (referências práticas, não diagnóstico).
const STD = {
  M: { shoulders: [0.62, 0.66, 0.69, 0.72, 0.75], chest: [0.5, 0.545, 0.58, 0.61, 0.64], arm: [0.175, 0.195, 0.21, 0.225, 0.24], fore: [0.145, 0.157, 0.167, 0.177, 0.187], waist: [0.55, 0.51, 0.48, 0.455, 0.43], hip: [0.51, 0.54, 0.56, 0.58, 0.6], thigh: [0.28, 0.31, 0.33, 0.35, 0.37], calf: [0.195, 0.21, 0.222, 0.234, 0.246], neck: [0.2, 0.212, 0.223, 0.234, 0.245] },
  F: { shoulders: [0.57, 0.6, 0.625, 0.65, 0.675], chest: [0.48, 0.51, 0.535, 0.56, 0.585], arm: [0.155, 0.168, 0.18, 0.192, 0.205], fore: [0.13, 0.139, 0.147, 0.155, 0.163], waist: [0.53, 0.49, 0.46, 0.435, 0.415], hip: [0.54, 0.575, 0.6, 0.625, 0.65], thigh: [0.29, 0.32, 0.34, 0.36, 0.38], calf: [0.19, 0.205, 0.217, 0.229, 0.241], neck: [0.175, 0.187, 0.197, 0.207, 0.217] },
};
// Proporção entre as partes, em relação ao peitoral (McCallum para homens; aproximação para mulheres).
const PROP = {
  M: { shoulders: 1.18, chest: 1, arm: 0.36, fore: 0.29, thigh: 0.53, calf: 0.34, neck: 0.37, hip: 0.85 },
  F: { shoulders: 1.12, chest: 1, arm: 0.31, fore: 0.265, thigh: 0.61, calf: 0.385, neck: 0.35, hip: 1.06 },
};
export const GRADES = ['Início', 'Base', 'Bom', 'Forte', 'Destaque', 'Elite'];
export const gradeOf = (score) => (score == null ? null : Math.min(5, Math.floor(score + 1e-9)));

// Nota contínua 0–5: cada marco vale 1 ponto. Serve para "maior é melhor" e "menor é melhor".
export function scoreOn(t, v) {
  if (v == null || !t) return null;
  const s = t[1] > t[0] ? 1 : -1;
  const x = v * s;
  const T = t.map((n) => n * s);
  if (x < T[0]) return Math.max(0, 1 - (T[0] - x) / (T[1] - T[0]));
  for (let i = 1; i < T.length; i++) if (x < T[i]) return i + (x - T[i - 1]) / (T[i] - T[i - 1]);
  return T.length;
}

const sexOf = (s) => (s.profile?.sex === 'F' ? 'F' : 'M');
export const assessmentsAsc = (s) => [...(s.assessments ?? [])].sort((a, b) => a.date.localeCompare(b.date));

/** Última leitura de cada medida, com a anterior, a primeira e a nota pela altura. */
export function measureReport(s, until = '9999') {
  const list = assessmentsAsc(s).filter((a) => a.date <= until);
  const h = s.profile?.height;
  const out = {};
  for (const [k, M] of Object.entries(MEASURES)) {
    const pts = list.map((a) => ({ date: a.date, y: measureOf(a, k) })).filter((p) => p.y != null);
    if (!pts.length) continue;
    const last = pts[pts.length - 1];
    const std = STD[sexOf(s)][M.std ?? k];
    const score = h ? scoreOn(std, last.y / h) : null;
    const g = gradeOf(score);
    out[k] = {
      key: k, value: last.y, date: last.date, points: pts,
      prev: pts.length > 1 ? pts[pts.length - 2].y : null, first: pts[0].y,
      delta: pts.length > 1 ? last.y - pts[pts.length - 2].y : null, total: pts.length > 1 ? last.y - pts[0].y : null,
      score, grade: g, next: g != null && g < 5 && h ? { grade: g + 1, cm: Math.round(std[g] * h * 10) / 10 } : null,
    };
  }
  return out;
}

/** Diferença entre os lados (%). Até 2,5% é variação normal de medida. */
export function symmetry(rep) {
  return [['armR', 'armL', 'Braços'], ['foreR', 'foreL', 'Antebraços'], ['thighR', 'thighL', 'Coxas'], ['calfR', 'calfL', 'Panturrilhas']]
    .filter(([a, b]) => rep[a] && rep[b])
    .map(([a, b, label]) => { const A = rep[a].value, B = rep[b].value; const pct = (Math.abs(A - B) / Math.max(A, B)) * 100; return { label, right: A, left: B, pct, ok: pct <= 2.5, weak: A < B ? 'direito' : 'esquerdo' }; });
}

/** Equilíbrio: tamanho relativo de cada parte frente à mediana do próprio corpo (%). */
export function balance(s, rep = measureReport(s)) {
  const P = PROP[sexOf(s)];
  const avg = (...k) => { const v = k.map((x) => rep[x]?.value).filter(Boolean); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
  const val = { shoulders: avg('shoulders'), chest: avg('chest'), arm: avg('armR', 'armL'), fore: avg('foreR', 'foreL'), thigh: avg('thighR', 'thighL'), calf: avg('calfR', 'calfL'), neck: avg('neck'), hip: avg('hip') };
  const scale = Object.entries(val).filter(([, v]) => v).map(([k, v]) => [k, v / P[k]]);
  if (scale.length < 4) return null;
  const sorted = scale.map(([, v]) => v).sort((a, b) => a - b);
  const mid = sorted.length % 2 ? sorted[(sorted.length - 1) / 2] : (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2;
  return Object.fromEntries(scale.map(([k, v]) => { const pct = (v / mid - 1) * 100; return [k, { pct, state: pct < -4 ? 'atras' : pct > 4 ? 'frente' : 'ok', ideal: Math.round(mid * P[k] * 10) / 10, value: val[k] }]; }));
}
const BAL_OF = { peito: 'chest', costas: 'chest', ombros: 'shoulders', trapezio: 'neck', biceps: 'arm', triceps: 'arm', antebraco: 'fore', quadriceps: 'thigh', posterior: 'thigh', gluteos: 'hip', panturrilha: 'calf', pescoco: 'neck' };

// --- Composição -----------------------------------------------------------------------------

const FFMI_T = { M: [17.5, 19, 20.5, 22, 23.5], F: [14, 15.2, 16.4, 17.6, 18.8] };
/** FFMI: massa magra pela altura² (corrigido para 1,80 m nos homens). */
export function ffmi(kg, bf, height, sex) {
  const c = composition(kg, bf);
  if (!c || !height) return null;
  const h = height / 100;
  const lean = kg * (1 - bf / 100);
  const v = lean / (h * h) + (sex === 'F' ? 0 : 6.1 * (1.8 - h));
  const score = scoreOn(FFMI_T[sex === 'F' ? 'F' : 'M'], v);
  return { value: Math.round(v * 10) / 10, score, grade: gradeOf(score) };
}
// % de gordura: nota (menor é melhor até a faixa atlética; abaixo disso não pontua mais).
const BF_T = { M: [28, 22, 18, 14, 11], F: [36, 30, 26, 22, 19] };
export const bfScore = (bf, sex) => (bf == null ? null : scoreOn(BF_T[sex === 'F' ? 'F' : 'M'], bf));

/** Índices de forma: cintura/altura e ombro/cintura. */
export function shapeIndex(s, rep = measureReport(s)) {
  const h = s.profile?.height;
  const w = rep.waist?.value;
  return {
    whtr: w && h ? { value: w / h, risk: w / h >= 0.5, score: scoreOn(STD[sexOf(s)].waist, w / h) } : null,
    vtaper: w && rep.shoulders ? { value: rep.shoulders.value / w, target: sexOf(s) === 'F' ? 1.45 : 1.61 } : null,
  };
}

// --- Dobras cutâneas (Jackson & Pollock + Siri) ------------------------------------------------

export const FOLDS = {
  chest: { label: 'Peitoral', hint: 'Diagonal, entre a axila e o mamilo.' },
  axilla: { label: 'Axilar média', hint: 'Vertical, na linha da axila, altura do apêndice xifoide.' },
  triceps: { label: 'Tríceps', hint: 'Vertical, no meio da parte de trás do braço.' },
  subscap: { label: 'Subescapular', hint: 'Diagonal, logo abaixo da ponta da escápula.' },
  abdomen: { label: 'Abdominal', hint: 'Vertical, 2 cm ao lado do umbigo.' },
  supra: { label: 'Suprailíaca', hint: 'Diagonal, logo acima da crista do quadril.' },
  thigh: { label: 'Coxa', hint: 'Vertical, no meio da parte da frente da coxa.' },
};
export const FOLD_SETS = { jp3: { M: ['chest', 'abdomen', 'thigh'], F: ['triceps', 'supra', 'thigh'] }, jp7: { M: Object.keys(FOLDS), F: Object.keys(FOLDS) } };

export function bfFolds({ protocol, sex, ageYears, folds }) {
  const x = sex === 'F' ? 'F' : 'M';
  const vals = FOLD_SETS[protocol]?.[x]?.map((k) => Number(folds?.[k]) || 0) ?? [];
  if (!vals.length || vals.some((v) => v <= 0)) return null;
  const S = vals.reduce((a, b) => a + b, 0);
  const [a, b, c, d] = { jp3M: [1.10938, 0.0008267, 0.0000016, 0.0002574], jp3F: [1.0994921, 0.0009929, 0.0000023, 0.0001392], jp7M: [1.112, 0.00043499, 0.00000055, 0.00028826], jp7F: [1.097, 0.00046971, 0.00000056, 0.00012828] }[protocol + x];
  const D = a - b * S + c * S * S - d * ageYears;
  return Math.round(Math.min(60, Math.max(3, 495 / D - 450)) * 10) / 10;
}
export const METHOD_LABEL = { navy: 'Fita (Marinha)', rfm: 'Fita (RFM)', jp3: '3 dobras', jp7: '7 dobras', manual: 'Exame' };

// --- Força ------------------------------------------------------------------------------------

// 1RM estimado ÷ peso corporal, em 5 marcos.
export const LIFTS = {
  agachamento: { label: 'Agachamento', muscles: ['quadriceps', 'gluteos'], M: [0.75, 1.25, 1.6, 2, 2.5], F: [0.5, 0.85, 1.15, 1.5, 1.9], from: { agachamento: 1, 'agachamento-pausado': 0.93, 'agachamento-frontal': 0.82 } },
  supino: { label: 'Supino', muscles: ['peito', 'triceps'], M: [0.5, 0.85, 1.15, 1.5, 1.85], F: [0.25, 0.5, 0.7, 0.9, 1.15], from: { 'supino-reto': 1, 'supino-pausado': 0.95, 'supino-spoto': 0.93, 'supino-fechado': 0.9, 'supino-inclinado': 0.82 } },
  terra: { label: 'Levantamento terra', muscles: ['posterior', 'gluteos', 'costas', 'trapezio'], M: [1, 1.5, 2, 2.4, 2.9], F: [0.6, 1, 1.4, 1.8, 2.25], from: { 'levantamento-terra': 1, 'terra-pausado': 0.92, 'terra-deficit': 0.93, rdl: 0.8 } },
  desenvolvimento: { label: 'Desenvolvimento', muscles: ['ombros', 'triceps'], M: [0.35, 0.55, 0.75, 0.95, 1.15], F: [0.2, 0.35, 0.5, 0.65, 0.8], from: { desenvolvimento: 1, 'push-press': 1.2 } },
  remada: { label: 'Remada', muscles: ['costas', 'biceps'], M: [0.45, 0.75, 1, 1.25, 1.5], F: [0.25, 0.45, 0.65, 0.85, 1.05], from: { 'remada-curvada': 1, 'remada-pendlay': 0.95 } },
  barra: { label: 'Barra fixa', muscles: ['costas', 'biceps'], body: true, M: [1, 1.17, 1.33, 1.5, 1.7], F: [0.95, 1.03, 1.15, 1.3, 1.45], from: { 'barra-fixa': 1, 'barra-supinada': 1.03, 'barra-neutra': 1.03 } },
  rosca: { label: 'Rosca direta', minor: true, muscles: ['biceps'], M: [0.2, 0.35, 0.5, 0.62, 0.75], F: [0.12, 0.2, 0.3, 0.4, 0.5], from: { 'rosca-direta': 1 } },
  hipthrust: { label: 'Elevação pélvica', minor: true, muscles: ['gluteos'], M: [0.8, 1.4, 2, 2.5, 3.1], F: [0.7, 1.2, 1.7, 2.2, 2.8], from: { 'hip-thrust': 1 } },
};
const LIFT_OF = Object.fromEntries(Object.entries(LIFTS).flatMap(([k, L]) => Object.entries(L.from).map(([id, f]) => [id, [k, f]])));

export function weightAt(s, date) {
  let kg = null;
  for (const w of s.weights ?? []) if (w.date <= date) kg = w.kg;
  return kg ?? s.weights?.[0]?.kg ?? s.profile?.startWeight ?? null;
}

/** Melhor marca de cada levantamento de referência, em múltiplos do peso do dia. Séries de até 10 reps. */
export function strengthReport(s, { from = '0000', until = '9999' } = {}) {
  const sex = sexOf(s);
  const out = {};
  for (const ses of finishedSessions(s)) {
    if (ses.date < from || ses.date > until) continue;
    for (const ex of ses.exercises ?? []) {
      const hit = LIFT_OF[ex.exId];
      if (!hit) continue;
      const [k, f] = hit;
      const bw = weightAt(s, ses.date);
      if (!bw) continue;
      for (const st of ex.sets) {
        if (!isWorking(st)) continue;
        const kg = Number(st.kg) || 0;
        const reps = Number(st.reps) || 0;
        let rm;
        if (LIFTS[k].body) { if (reps > 15) continue; rm = e1rm(kg >= bw * 0.7 ? kg : bw + kg, reps, Number(st.rpe) || null) / f; }
        else { if (!kg || reps > 10) continue; rm = setE1rm(st) / f; }
        const ratio = rm / bw;
        if (!out[k] || ratio > out[k].ratio) out[k] = { key: k, rm: Math.round(rm * 10) / 10, ratio, bw, date: ses.date, exId: ex.exId };
      }
    }
  }
  for (const [k, v] of Object.entries(out)) {
    const T = LIFTS[k][sex];
    v.score = scoreOn(T, v.ratio);
    v.grade = gradeOf(v.score);
    const kgNow = latestWeight(s) ?? v.bw;
    v.next = v.grade < 5 ? { grade: v.grade + 1, ratio: T[v.grade], kg: Math.ceil((T[v.grade] * kgNow) / 2.5) * 2.5 } : null;
  }
  return out;
}

/** Evolução de carga por grupo (%): melhor 1RM estimado no fim × no início do período. */
export function strengthTrend(s, { days = 56, today = dateKey() } = {}) {
  const start = addDays(today, -days);
  const win = Math.max(14, Math.round(days / 3));
  const cutA = addDays(start, win);
  const cutB = addDays(today, -win);
  const by = {};
  for (const ses of finishedSessions(s)) {
    if (ses.date < start || ses.date > today) continue;
    for (const ex of ses.exercises ?? []) {
      const sets = ex.sets.filter((x) => isWorking(x) && Number(x.kg) > 0);
      if (!sets.length) continue;
      const v = Math.max(...sets.map(setE1rm));
      const b = (by[ex.exId] ??= { a: 0, b: 0, n: 0 });
      b.n++;
      if (ses.date <= cutA) b.a = Math.max(b.a, v);
      if (ses.date >= cutB) b.b = Math.max(b.b, v);
    }
  }
  const out = {};
  for (const [id, x] of Object.entries(by)) {
    if (!x.a || !x.b || x.n < 3) continue;
    const m = exerciseById(s, id).primary;
    const o = (out[m] ??= { list: [] });
    o.list.push({ exId: id, from: x.a, to: x.b, pct: (x.b / x.a - 1) * 100, n: x.n });
  }
  for (const o of Object.values(out)) {
    const n = o.list.reduce((a, x) => a + x.n, 0);
    o.pct = o.list.reduce((a, x) => a + x.pct * x.n, 0) / n;
    o.list.sort((a, b) => b.pct - a.pct);
  }
  return out;
}

/** Média de séries por semana em cada grupo nas últimas `weeks` semanas (contando de hoje para trás). */
export function volumeAverage(s, { weeks = 4, today = dateKey() } = {}) {
  const start = addDays(today, -weeks * 7 + 1);
  const list = finishedSessions(s).filter((x) => x.date >= start && x.date <= today);
  const out = Object.fromEntries(MUSCLE_ORDER.map((m) => [m, 0]));
  if (!list.length) return out;
  // quem começou agora não é penalizado pelas semanas em que ainda não treinava
  const first = finishedSessions(s)[0].date;
  const w = Math.max(1, Math.min(weeks, (diffDays(today, first > start ? first : start) + 1) / 7));
  for (const ses of list) for (const ex of ses.exercises ?? []) {
    const n = ex.sets.filter(isWorking).length;
    if (!n) continue;
    const d = exerciseById(s, ex.exId);
    if (out[d.primary] != null) out[d.primary] += n;
    for (const m of d.secondary ?? []) if (out[m] != null) out[m] += n * 0.5;
  }
  for (const m of MUSCLE_ORDER) out[m] = Math.round((out[m] / w) * 10) / 10;
  return out;
}

// --- Tudo por grupo muscular --------------------------------------------------------------------

export function muscleReport(s, today = dateKey()) {
  const rep = measureReport(s, today);
  const str = strengthReport(s, { from: addDays(today, -180), until: today });
  const vol = volumeAverage(s, { today });
  const trend = strengthTrend(s, { today });
  const bal = balance(s, rep);
  const out = {};
  for (const m of MUSCLE_ORDER) {
    const ms = Object.values(rep).filter((r) => MEASURES[r.key].muscles[0] === m || MEASURES[r.key].muscles.includes(m));
    const sc = ms.map((r) => r.score).filter((x) => x != null);
    const lifts = Object.values(str).filter((l) => LIFTS[l.key].muscles.includes(m)).sort((a, b) => LIFTS[a.key].muscles.indexOf(m) - LIFTS[b.key].muscles.indexOf(m) || b.score - a.score);
    const size = sc.length ? sc.reduce((a, b) => a + b, 0) / sc.length : null;
    out[m] = { m, label: MUSCLES[m], measures: ms, size, sizeGrade: gradeOf(size), lifts, strength: lifts[0]?.score ?? null, strengthGrade: lifts[0]?.grade ?? null, volume: vol[m], trend: trend[m] ?? null, balance: bal?.[BAL_OF[m]] ?? null };
  }
  return out;
}

/** Grupos que merecem foco agora, com o motivo. No máximo 3. */
export function suggestFocus(rep) {
  const rows = [];
  for (const r of Object.values(rep)) {
    if (r.m === 'pescoco' || r.m === 'abdomen') continue;
    const why = [];
    let pts = 0;
    if (r.balance?.state === 'atras') { pts += Math.min(4, -r.balance.pct / 3); why.push(`${num(-r.balance.pct, 0)}% atrás do resto do corpo`); }
    if (r.trend && r.trend.pct < 0.5 && r.volume > 0) { pts += 1; why.push('carga parada nas últimas 8 semanas'); }
    if (r.volume > 0 && r.volume < LANDMARKS[r.m].mev && r.m !== 'antebraco' && r.m !== 'trapezio') { pts += 1.2; why.push(`${num(r.volume, 0)} séries por semana, abaixo do mínimo de ${LANDMARKS[r.m].mev}`); }
    if (r.strength != null && r.size != null && r.strength < r.size - 1.2) { pts += 0.8; why.push('força abaixo do tamanho'); }
    if (pts >= 1) rows.push({ m: r.m, label: r.label, pts, why });
  }
  return rows.sort((a, b) => b.pts - a.pts).slice(0, 3);
}

// --- Comparação entre avaliações -------------------------------------------------------------------

/** O que mudou entre duas avaliações: composição, medidas e leitura em texto. */
export function compareAssessments(s, a, b) {
  const cA = composition(a.kg, a.bf);
  const cB = composition(b.kg, b.bf);
  const days = diffDays(b.date, a.date);
  const rows = Object.keys(MEASURES).map((k) => ({ key: k, from: measureOf(a, k), to: measureOf(b, k) })).filter((r) => r.from != null && r.to != null).map((r) => ({ ...r, delta: Math.round((r.to - r.from) * 10) / 10 }));
  const lean = cA && cB ? Math.round((cB.leanKg - cA.leanKg) * 10) / 10 : null;
  const fat = cA && cB ? Math.round((cB.fatKg - cA.fatKg) * 10) / 10 : null;
  const sameMethod = a.method === b.method;
  const waist = rows.find((r) => r.key === 'waist')?.delta ?? null;
  const limbs = rows.filter((r) => !['waist', 'neck', 'hip'].includes(r.key));
  const grew = limbs.length ? limbs.reduce((x, r) => x + (r.delta / r.from) * 100, 0) / limbs.length : null;
  let verdict;
  if (days < 7) verdict = `Só ${days} ${days === 1 ? 'dia' : 'dias'} entre as avaliações: água e erro de medida pesam mais que a mudança real. Compare com uma mais antiga.`;
  else if (lean == null) verdict = waist == null ? 'Sem medidas suficientes para comparar.' : `Cintura ${waist < 0 ? 'caiu' : waist > 0 ? 'subiu' : 'ficou igual'}${waist ? ` ${num(Math.abs(waist), 1)} cm` : ''}.`;
  else if (fat < -0.4 && lean > 0.3) verdict = 'Recomposição: menos gordura e mais massa magra no mesmo período.';
  else if (fat < -0.4 && lean >= -0.4) verdict = 'Perda de gordura com a massa magra preservada.';
  else if (fat < -0.4) { const share = Math.round((-lean / (-lean - fat)) * 100); verdict = share > 35 ? `${share}% do peso perdido foi massa magra. Desacelere o déficit e confira a proteína.` : `Perda de peso com ${share}% de massa magra, dentro do esperado num déficit.`; }
  else if (lean > 0.3 && fat <= lean) verdict = 'Ganho de massa com pouca gordura junto.';
  else if (lean > 0.3) verdict = 'Ganhou massa, mas a gordura subiu mais. Reduza o superávit.';
  else if (fat > 0.4) verdict = 'A gordura subiu sem ganho de massa magra. Revise calorias e treino.';
  else verdict = 'Composição estável no período.';
  return { days, rows, lean, fat, bf: a.bf != null && b.bf != null ? Math.round((b.bf - a.bf) * 10) / 10 : null, kg: Math.round((b.kg - a.kg) * 10) / 10, waist, grew, sameMethod, verdict };
}

/** Dias desde a última avaliação (null = nunca). */
export const daysSinceAssessment = (s, today = dateKey()) => { const a = latestAssessment(s); return a ? diffDays(today, a.date) : null; };
