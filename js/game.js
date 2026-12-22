// Pontos, nível, semanas e troféus, sempre derivados dos registros: editar ou apagar
// algo recalcula tudo. Só pontua o que é resultado ou semana cumprida, nunca tarefa avulsa.
import { POINTS, pillarReport, athleteLevel, gradePoints, contractStatus } from './levels.js';
import { strengthReport, measureReport, assessmentsAsc, compareAssessments } from './physique.js';
import { sumMacros } from './foods.js';
import { targets, targetsFor, finishedSessions, MEALS } from './selectors.js';
import { computePRs, sessionStats } from './training.js';
import { cardioPRs, cardioSessions, cardioTotals } from './cardio.js';

export const allPRs = (s) => [...computePRs(s), ...cardioPRs(s)];
import { dateKey, addDays, weekStart, diffDays } from './util.js';

// --- Por dia ----------------------------------------------------------------------

function indexByDate(s) {
  const sessions = {};
  for (const x of finishedSessions(s)) (sessions[x.date] ??= []).push(x);
  const weights = new Set(s.weights.map((w) => w.date));
  const assessments = {};
  for (const a of s.assessments) (assessments[a.date] ??= []).push(a);
  const prs = {};
  for (const p of allPRs(s)) (prs[p.date] ??= []).push(p);
  return { sessions, weights, assessments, prs };
}

export function dayStatus(s, date, idx = indexByDate(s), t = targetsFor(s, date)) {
  const entry = s.diary[date] ?? { meals: {}, water: 0 };
  const items = MEALS.flatMap((m) => entry.meals?.[m.key] ?? []);
  const mealsLogged = MEALS.filter((m) => (entry.meals?.[m.key] ?? []).length).length;
  const tot = sumMacros(items);
  const sessions = idx.sessions[date] ?? [];
  const q = {
    meals: mealsLogged >= 3,
    protein: !!t && t.protein > 0 && tot.p >= t.protein * 0.9,
    kcal: !!t && items.length > 0 && Math.abs(tot.kcal - t.kcal) <= t.kcal * 0.1,
    water: !!t && (entry.water || 0) >= t.water,
    train: sessions.length > 0,
    weigh: idx.weights.has(date),
  };
  const active = mealsLogged > 0 || q.train || q.weigh || (entry.water || 0) > 0;
  const perfect = q.meals && q.protein && q.kcal && q.water;
  const prs = idx.prs[date] ?? [];
  const assessments = idx.assessments[date] ?? [];
  return { date, q, tot, mealsLogged, active, perfect, prs, assessments, sessions, water: entry.water || 0 };
}

// --- Por semana -------------------------------------------------------------------

export function weekStatus(s, anyDay, days, today = '9999') {
  const ws = weekStart(anyDay);
  const list = Array.from({ length: 7 }, (_, i) => days[addDays(ws, i)]).filter(Boolean);
  const trainTarget = s.profile?.trainDays ?? 3;
  const trained = list.filter((d) => d.q.train).map((d) => d.date);
  const past = addDays(ws, 6) < today;
  // dieta: 5+ dias registrados, média de calorias a até 8% da meta e proteína acima de 90%
  const log = list.filter((d) => d.tot.kcal >= 800 && d.t?.kcal);
  const avg = (f) => (log.length ? log.reduce((a, d) => a + f(d), 0) / log.length : 0);
  const kcalDiff = log.length ? avg((d) => d.tot.kcal) / avg((d) => d.t.kcal) - 1 : null;
  const protein = log.length ? avg((d) => d.tot.p) / avg((d) => d.t.protein || 1) : 0;
  const dietOn = log.length >= 5 && Math.abs(kcalDiff) <= 0.08 && protein >= 0.9;
  return {
    weekStart: ws, past, trainTarget, trainCount: trained.length, trainOk: trained.length >= trainTarget,
    closedAt: trained.length >= trainTarget ? trained[trainTarget - 1] : null,
    logged: log.length, kcalDiff, protein, dietOn, dietOk: past && dietOn,
  };
}

// --- Troféus ---------------------------------------------------------------------------
// Resultados que ficam registrados para sempre no perfil. pillar agrupa na tela.

const x1 = (x, k, n) => (x.ratio[k] ?? 0) >= n;
export const ACHIEVEMENTS = [
  { id: 'sup1', pillar: 'forca', icon: '1×', name: 'Supino do próprio peso', desc: 'Supino com 1RM igual ao seu peso', test: (x) => x1(x, 'supino', 1) },
  { id: 'sup15', pillar: 'forca', icon: '1,5×', name: 'Supino 1,5×', desc: 'Uma vez e meia o seu peso', test: (x) => x1(x, 'supino', 1.5) },
  { id: 'ag15', pillar: 'forca', icon: '1,5×', name: 'Agachamento 1,5×', desc: 'Uma vez e meia o seu peso', test: (x) => x1(x, 'agachamento', 1.5) },
  { id: 'ag2', pillar: 'forca', icon: '2×', name: 'Agachamento 2×', desc: 'O dobro do seu peso nas costas', test: (x) => x1(x, 'agachamento', 2) },
  { id: 'te2', pillar: 'forca', icon: '2×', name: 'Terra 2×', desc: 'O dobro do seu peso do chão', test: (x) => x1(x, 'terra', 2) },
  { id: 'te25', pillar: 'forca', icon: '2,5×', name: 'Terra 2,5×', desc: 'Duas vezes e meia o seu peso', test: (x) => x1(x, 'terra', 2.5) },
  { id: 'bf25', pillar: 'forca', icon: '+25%', name: 'Barra com carga', desc: 'Barra fixa com 25% do seu peso preso', test: (x) => x1(x, 'barra', 1.25) },
  { id: 't300', pillar: 'forca', icon: '300', name: 'Total de 300 kg', desc: 'Agachamento, supino e terra somados', test: (x) => x.total >= 300 },
  { id: 't400', pillar: 'forca', icon: '400', name: 'Total de 400 kg', desc: 'Agachamento, supino e terra somados', test: (x) => x.total >= 400 },
  { id: 't500', pillar: 'forca', icon: '500', name: 'Total de 500 kg', desc: 'Agachamento, supino e terra somados', test: (x) => x.total >= 500 },
  { id: 'recomp', pillar: 'forma', icon: '⇅', name: 'Recomposição', desc: 'Menos 1 kg de gordura e mais 0,5 kg de massa magra entre avaliações', test: (x) => x.recomp },
  { id: 'cint5', pillar: 'forma', icon: '−5', name: 'Cintura −5 cm', desc: '5 cm a menos que na sua maior medida', test: (x) => x.waistDrop >= 5 },
  { id: 'cint10', pillar: 'forma', icon: '−10', name: 'Cintura −10 cm', desc: '10 cm a menos que na sua maior medida', test: (x) => x.waistDrop >= 10 },
  { id: 'half', pillar: 'forma', icon: '½', name: 'Cintura abaixo da metade', desc: 'Cintura menor que metade da altura', test: (x) => x.whtr > 0 && x.whtr < 0.5 },
  { id: 'arm1', pillar: 'medidas', icon: '+1', name: 'Braço +1 cm', desc: 'Um centímetro a mais que na primeira avaliação', test: (x) => x.armGain >= 1 },
  { id: 'arm3', pillar: 'medidas', icon: '+3', name: 'Braço +3 cm', desc: 'Três centímetros a mais que na primeira avaliação', test: (x) => x.armGain >= 3 },
  { id: 'ph', pillar: 'medidas', icon: 'A/D', name: 'Antes e depois', desc: 'Fotos em avaliações com 8 semanas de distância', test: (x) => x.photoSpan >= 56 },
  { id: 'dw4', pillar: 'nutricao', icon: '4S', name: 'Um mês na meta', desc: '4 semanas de dieta na meta, seguidas', test: (x) => x.dietRun >= 4 },
  { id: 'dw12', pillar: 'nutricao', icon: '12S', name: 'Três meses na meta', desc: '12 semanas de dieta na meta, no total', test: (x) => x.dietWeeks >= 12 },
  { id: 'tw4', pillar: 'constancia', icon: '4S', name: 'Bloco completo', desc: '4 semanas de treino completas, seguidas', test: (x) => x.trainRun >= 4 },
  { id: 'tw12', pillar: 'constancia', icon: '12S', name: 'Trimestre completo', desc: '12 semanas de treino completas, seguidas', test: (x) => x.trainRun >= 12 },
  { id: 'tw52', pillar: 'constancia', icon: '52', name: 'Um ano de semanas', desc: '52 semanas de treino completas, no total', test: (x) => x.trainWeeks >= 52 },
  { id: 'w100', pillar: 'constancia', icon: '100', name: '100 treinos', desc: 'Cem treinos concluídos', test: (x) => x.workouts >= 100 },
  { id: 'w300', pillar: 'constancia', icon: '300', name: '300 treinos', desc: 'Trezentos treinos concluídos', test: (x) => x.workouts >= 300 },
  { id: 'v1000', pillar: 'constancia', icon: '1KT', name: 'Mil toneladas', desc: '1.000.000 kg levantados no total', test: (x) => x.volume >= 1000000 },
  { id: 'r5', pillar: 'cardio', icon: '5K', name: '5 km', desc: 'Corra 5 km numa atividade', test: (x) => x.longestRun >= 5 },
  { id: 'r10', pillar: 'cardio', icon: '10K', name: '10 km', desc: 'Corra 10 km numa atividade', test: (x) => x.longestRun >= 10 },
  { id: 'r21', pillar: 'cardio', icon: '21K', name: 'Meia maratona', desc: 'Corra 21,1 km numa atividade', test: (x) => x.longestRun >= 21.0975 },
  { id: 'k100', pillar: 'cardio', icon: '100K', name: '100 km', desc: 'Somando corrida, bike e outras', test: (x) => x.cardioKm >= 100 },
  { id: 'c3', pillar: 'contratos', icon: '3', name: 'Palavra cumprida', desc: '3 desafios cumpridos', test: (x) => x.contracts >= 3 },
];

// --- Agregado -----------------------------------------------------------------------

const cache = new WeakMap();

export function computeGame(s, today = dateKey()) {
  const hit = cache.get(s);
  if (hit && hit.today === today) return hit.result;

  const idx = indexByDate(s);
  const t = targets(s);
  const dates = [
    s.profile?.createdAt ? dateKey(new Date(s.profile.createdAt)) : today,
    ...Object.keys(s.diary),
    ...Object.keys(idx.sessions),
    ...s.weights.map((w) => w.date),
    ...s.assessments.map((a) => a.date),
  ].filter((d) => d <= today);
  const start = dates.sort()[0] ?? today;

  const days = {};
  let streak = 0;
  let bestStreak = 0;
  const n = diffDays(today, start);
  for (let i = 0; i <= n; i++) {
    const date = addDays(start, i);
    const tt = targetsFor(s, date, t);
    const d = dayStatus(s, date, idx, tt);
    d.t = tt;
    streak = d.active ? streak + 1 : 0;
    bestStreak = Math.max(bestStreak, streak);
    d.streak = streak;
    days[date] = d;
  }
  // Sequência atual: hoje ainda não registrado não quebra a sequência de ontem.
  const currentStreak = days[today]?.active ? days[today].streak : days[addDays(today, -1)]?.streak ?? 0;

  // Semanas completas (treino e dieta) e a maior sequência de cada
  const weeks = {};
  const run = { train: 0, trainMax: 0, diet: 0, dietMax: 0, trainAll: 0, dietAll: 0 };
  for (let ws = weekStart(start); ws <= today; ws = addDays(ws, 7)) {
    const w = weekStatus(s, ws, days, today);
    weeks[ws] = w;
    if (w.trainOk) { run.train++; run.trainAll++; } else if (w.past) run.train = 0;
    if (w.dietOk) { run.diet++; run.dietAll++; } else if (w.past) run.diet = 0;
    run.trainMax = Math.max(run.trainMax, run.train);
    run.dietMax = Math.max(run.dietMax, run.diet);
  }
  const from12 = addDays(weekStart(today), -7 * 11);
  const w12 = Object.values(weeks).filter((w) => w.weekStart >= from12);
  const pillars = pillarReport(s, { trainWeeks: w12.filter((w) => w.trainOk).length, dietWeeks: w12.filter((w) => w.dietOk).length });

  // Extrato de pontos
  const events = [];
  const add = (date, pts, label, pillar) => events.push({ date, pts, label, pillar });
  for (const date of Object.keys(idx.sessions)) if (date <= today) add(date, POINTS.train, 'Treino concluído', 'constancia');
  const prWeek = {};
  for (const p of allPRs(s).sort((a, b) => a.date.localeCompare(b.date))) {
    const ws = weekStart(p.date);
    if ((prWeek[ws] = (prWeek[ws] ?? 0) + 1) <= POINTS.prWeekCap) add(p.date, POINTS.pr, 'Recorde pessoal', 'forca');
  }
  for (const w of Object.values(weeks)) {
    if (w.trainOk) add(w.closedAt, POINTS.trainWeek, 'Semana de treino completa', 'constancia');
    if (w.dietOk) add(addDays(w.weekStart, 6), POINTS.dietWeek, 'Semana de dieta na meta', 'nutricao');
  }
  let lastA = null;
  for (const a of assessmentsAsc(s)) if (a.date <= today && (!lastA || diffDays(a.date, lastA) >= POINTS.assessmentGap)) { add(a.date, POINTS.assessment, 'Avaliação física', 'medidas'); lastA = a.date; }
  for (const g of s.goals) if (g.completedAt && g.type !== 'custom') add(dateKey(new Date(g.completedAt)), POINTS.goal, 'Meta batida', 'forma');
  for (const c of s.contractsDone ?? []) add(c.date, c.pts, `Desafio: ${c.label}`, c.pillar);
  events.push(...gradePoints(s));
  events.sort((a, b) => b.date.localeCompare(a.date));
  const totalXp = events.reduce((a, e) => a + e.pts, 0);
  const xpByDay = {};
  for (const e of events) xpByDay[e.date] = (xpByDay[e.date] ?? 0) + e.pts;

  const level = athleteLevel(totalXp, pillars, s.density?.level, s.profile?.sex);
  const contract = s.contract ? contractStatus(s, s.contract, { days, weeks }, today) : null;

  // Fatos para os troféus
  const fs = finishedSessions(s);
  const str = strengthReport(s);
  const rep = measureReport(s);
  const as = assessmentsAsc(s);
  const photos = as.filter((a) => a.photos?.length);
  const waists = rep.waist?.points.map((p) => p.y) ?? [];
  const facts = {
    workouts: fs.length,
    prs: allPRs(s).length,
    volume: fs.reduce((a, x) => a + sessionStats(s, x).volume, 0),
    ratio: Object.fromEntries(Object.entries(str).map(([k, v]) => [k, v.ratio])),
    total: ['agachamento', 'supino', 'terra'].every((k) => str[k]) ? ['agachamento', 'supino', 'terra'].reduce((a, k) => a + str[k].rm, 0) : 0,
    recomp: as.some((b, i) => i > 0 && as.slice(0, i).some((a) => { if (a.bf == null || b.bf == null || a.method !== b.method || diffDays(b.date, a.date) < 21) return false; const c = compareAssessments(s, a, b); return c.fat <= -1 && c.lean >= 0.5; })),
    waistDrop: waists.length ? Math.max(...waists) - waists[waists.length - 1] : 0,
    whtr: rep.waist && s.profile?.height ? rep.waist.value / s.profile.height : 0,
    armGain: Math.max(rep.armR?.total ?? 0, rep.armL?.total ?? 0),
    photoSpan: photos.length > 1 ? diffDays(photos[photos.length - 1].date, photos[0].date) : 0,
    trainWeeks: run.trainAll, dietWeeks: run.dietAll, trainRun: run.trainMax, dietRun: run.dietMax, curTrainRun: run.train,
    contracts: (s.contractsDone ?? []).length,
    cardioKm: cardioTotals(cardioSessions(s)).km,
    longestRun: Math.max(0, ...cardioSessions(s, 'run').map((x) => Number(x.cardio?.distance) || 0)),
  };
  const achievements = ACHIEVEMENTS.map((a) => ({ ...a, unlocked: !!a.test(facts) }));

  const result = { totalXp, level, pillars, contract, events, streak: currentStreak, bestStreak, days, xpByDay, weeks, today: days[today], thisWeek: weeks[weekStart(today)], achievements, facts };
  cache.set(s, { today, result });
  return result;
}
