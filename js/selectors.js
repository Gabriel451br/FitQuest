// Estado inicial, migração e seletores puros (sem DOM/Preact — testável no Node).
import { age } from './calc.js';
import { weightTrend, nutritionTargets, formulaExpenditure, expenditureFromData, checkInProposal, CHECKIN_DAYS } from './energy.js';
import { sumMacros } from './foods.js';
import { BASE_EXERCISES } from './data/exercises.js';
import { dateKey, addDays } from './util.js';
import { upgradePrograms } from './data/programs.js';

export const MEALS = [
  { key: 'cafe', label: 'Café da manhã' },
  { key: 'lanche1', label: 'Lanche da manhã' },
  { key: 'almoco', label: 'Almoço' },
  { key: 'lanche2', label: 'Lanche da tarde' },
  { key: 'jantar', label: 'Jantar' },
  { key: 'ceia', label: 'Ceia' },
];

export function emptyState() {
  return {
    version: 2,
    profile: null, // { name, sex, birthYear, height, activity, goal, trainDays, startWeight, createdAt }
    manualTargets: null, // { kcal, protein, carbs, fat, water } quando o usuário sobrescreve
    customFoods: [],
    savedMeals: [], // [{ id, name, items: [{ foodId, g }] }]
    recentFoods: [],
    diary: {}, // { [date]: { meals: { [meal]: [{ id, foodId, g }] }, water: ml } }
    dietPlan: null, // legado (plano pronto antigo); substituído por myDiet
    myDiet: null, // { meals: [{ key, label, share, items: [{ foodId, g, lock? }] }], trainTime }
    nutrition: null, // { expenditure, rate, split, proteinPerKg, lastCheckIn, checkIns: [] }
    weights: [], // [{ date, kg }]
    assessments: [], // [{ id, date, kg, neck, waist, hip, bf, method, photos: [{ id, pose }] }]
    customExercises: [],
    workouts: [], // [{ id, name, folderId?, exercises: [{ exId, sets, reps, rest, note, prog }] }]
    workoutFolders: [], // [{ id, name }] — pastas para organizar/arquivar treinos ('archive' = Arquivo)
    programs: [], // programas em blocos (ver programs.js)
    activeProgramId: null,
    macro: null, // periodização (macrociclo) opcional — ver macro.js
    sessions: [], // [{ id, date, workoutId, name, startedAt, finishedAt, exercises: [{ exId, sets: [...] }] }]
    activeSessionId: null,
    goals: [], // [{ id, type, title, target, exId, createdAt, completedAt }]
    // intensity: coluna padrão nas séries ('rpe' | 'pct' | 'none'); cada exercício pode sobrescrever.
    settings: { theme: 'auto', intensity: 'rpe' },
    exerciseSettings: {}, // { [exId]: { intensity, oneRm } }
  };
}

export function migrate(s) {
  const base = emptyState();
  const out = { ...base, ...s, settings: { ...base.settings, ...(s.settings || {}) } };
  // versões antigas tinham duas chaves (showRpe/showPct) em vez de "intensity"
  if (!s.settings?.intensity && s.settings) {
    out.settings.intensity = s.settings.showPct ? 'pct' : s.settings.showRpe === false ? 'none' : 'rpe';
  }
  delete out.settings.showRpe;
  delete out.settings.showPct;
  out.version = 2;
  // programas instalados de modelos embutidos acompanham a versão nova do modelo,
  // mantendo ids, bloco/semana atuais e histórico (não mexe em updatedAt: a próxima
  // alteração local é que grava, para não sobrescrever dados mais novos de outro aparelho)
  try { if (Array.isArray(out.programs) && Array.isArray(out.workouts)) upgradePrograms(out); } catch (e) { console.warn('upgradePrograms', e); }
  return out;
}

// Coluna de intensidade de um exercício: configuração própria ou padrão global.
export function intensityFor(s, exId) {
  return s.exerciseSettings?.[exId]?.intensity ?? s.settings.intensity ?? 'rpe';
}

// --- Seletores ----------------------------------------------------------------

export function latestWeight(s) {
  const w = [...s.weights].sort((a, b) => a.date.localeCompare(b.date)).pop();
  return w?.kg ?? s.profile?.startWeight ?? null;
}

export function latestAssessment(s) {
  return [...s.assessments].sort((a, b) => a.date.localeCompare(b.date)).pop() ?? null;
}

export function currentBf(s) {
  return latestAssessment(s)?.bf ?? null;
}

// Peso tendência atual (média móvel do peso; cai para o último peso se houver só um).
export function trendWeight(s, today = dateKey()) {
  const t = weightTrend(s.weights, today);
  return t.length ? t[t.length - 1].trend : latestWeight(s);
}

// kcal registradas num dia do diário.
export function kcalOfDay(s, date) {
  const d = s.diary?.[date];
  if (!d) return 0;
  return Object.values(d.meals ?? {}).reduce((a, l) => a + sumMacros(l).kcal, 0);
}

/**
 * Metas automáticas (estilo MacroFactor): gasto estimado — começa pela fórmula e passa a
 * vir dos dados a cada check-in de 14 dias — + ritmo desejado de ganho/perda.
 */
export function autoTargets(s) {
  const p = s.profile;
  if (!p) return null;
  const kg = trendWeight(s);
  const bf = currentBf(s);
  const f = formulaExpenditure({ sex: p.sex, kg, height: p.height, ageYears: age(p.birthYear), bf, activity: p.activity });
  if (!f.tdee) return null;
  const n = s.nutrition ?? {};
  const expenditure = n.expenditure ?? f.tdee;
  return {
    ...nutritionTargets({ sex: p.sex, kg, bf, goal: p.goal, expenditure, rate: n.rate, proteinPerKg: n.proteinPerKg, split: n.split }),
    bmr: f.bmr, tdee: f.tdee, kg, adaptive: n.expenditure != null,
  };
}

/**
 * Check-in de 14 dias: estimativa do gasto pela janela que terminou ontem. Sem check-in
 * anterior e sem dados recentes, usa a última janela com dados dos últimos 60 dias.
 */
export function nutritionCheckIn(s, today = dateKey()) {
  const auto = autoTargets(s);
  if (!auto) return { ok: false };
  const prev = s.nutrition?.expenditure ?? auto.tdee;
  const kOf = (d) => kcalOfDay(s, d);
  const run = (end) => expenditureFromData({ weights: s.weights, kcalOfDay: kOf, end, days: CHECKIN_DAYS });
  let end = addDays(today, -1);
  let data = run(end);
  if (!data.ok && !s.nutrition?.lastCheckIn) {
    for (let d = end, i = 0; i < 60; i++, d = addDays(d, -1)) {
      if (kOf(d) >= 1000) {
        const alt = run(d);
        if (alt.ok) { data = { ...alt, historical: true }; end = d; }
        break;
      }
    }
  }
  return { ...checkInProposal({ prev, data }), end };
}

export function targets(s) {
  const auto = autoTargets(s);
  if (!s.manualTargets) return auto;
  return { ...auto, ...s.manualTargets, manual: true };
}

export function dayEntry(s, date = dateKey()) {
  return s.diary[date] ?? { meals: {}, water: 0 };
}

export function allExercises(s) {
  return [...BASE_EXERCISES, ...s.customExercises];
}

export function exerciseById(s, id) {
  return allExercises(s).find((e) => e.id === id) ?? { id, name: id, primary: 'peito', secondary: [] };
}

export function finishedSessions(s) {
  return s.sessions.filter((x) => x.finishedAt).sort((a, b) => a.date.localeCompare(b.date) || a.startedAt - b.startedAt);
}
