// Gasto calórico adaptativo (inspirado no MacroFactor). Puro, sem DOM.
//
// Ideia: o gasto real é o que você comeu menos a energia que virou (ou saiu) do corpo.
//   gasto ≈ média de kcal registradas − (Δ peso tendência × 7.700 kcal/kg) ÷ dias
// O peso diário oscila com água, sal e intestino; por isso usamos o PESO TENDÊNCIA (média
// móvel exponencial) e só reavaliamos a cada 14 dias (check-in). A estimativa nova é
// misturada com a anterior conforme a qualidade dos dados (dias registrados e pesagens),
// e a mudança por check-in é limitada para não dar saltos.
import { macroTargets, bmr as bmrOf, tdee as tdeeOf, GOALS, BMR_FORMULAS, bmrBy, recommendFormula, ROUTINES, trainingKcalDay } from './calc.js';
import { addDays, diffDays } from './util.js';

export const KCAL_PER_KG = 7700;
export const CHECKIN_DAYS = 14;
const ALPHA = 0.1; // suavização diária do peso tendência
const MAX_STEP = 400; // mudança máxima do gasto por check-in (kcal)

// Ritmo padrão por objetivo, em fração do peso corporal por semana.
export const DEFAULT_RATE = { cut: -0.005, recomp: -0.0025, maintain: 0, bulk: 0.0025 };
export const RATE_OPTIONS = [-0.01, -0.0075, -0.005, -0.0025, 0, 0.0025, 0.005];
export const SPLITS = {
  balanced: { label: 'Equilibrada', fatPct: 0.27 },
  carbs: { label: 'Mais carboidrato', fatPct: 0.2 },
  fat: { label: 'Mais gordura', fatPct: 0.35 },
};

const round10 = (v) => Math.round(v / 10) * 10;

/**
 * Peso tendência dia a dia, do primeiro registro até `end`.
 * Dias sem pesagem usam interpolação linear entre as pesagens vizinhas (ou a última).
 * Retorna [{ date, kg (pesagem do dia ou null), trend }].
 */
export function weightTrend(weights, end) {
  const ws = [...(weights ?? [])].filter((w) => w.kg > 0).sort((a, b) => a.date.localeCompare(b.date));
  if (!ws.length) return [];
  const last = end && end > ws[ws.length - 1].date ? end : ws[ws.length - 1].date;
  const out = [];
  let j = 0;
  let trend = ws[0].kg;
  for (let d = ws[0].date; d <= last; d = addDays(d, 1)) {
    while (j + 1 < ws.length && ws[j + 1].date <= d) j++;
    const cur = ws[j];
    const next = ws[j + 1];
    const today = cur.date === d ? cur.kg : null;
    let raw = cur.kg;
    if (cur.date !== d && next) raw = cur.kg + ((next.kg - cur.kg) * diffDays(d, cur.date)) / diffDays(next.date, cur.date);
    trend += ALPHA * (raw - trend);
    out.push({ date: d, kg: today, trend: Math.round(trend * 100) / 100 });
  }
  return out;
}

export const trendAt = (trend, date) => trend.find((t) => t.date === date)?.trend ?? null;

/**
 * Estimativa do gasto pelos dados de uma janela [end − days, end].
 * kcalOfDay(date) → kcal registradas no dia (0 se nada). Um dia conta como "registrado"
 * se tiver pelo menos `minKcal` (evita dias com só o café anotado puxarem o gasto para baixo).
 */
export function expenditureFromData({ weights, kcalOfDay, end, days = CHECKIN_DAYS, minKcal = 1000 }) {
  const trend = weightTrend(weights, end);
  if (!trend.length) return { ok: false, reason: 'Registre seu peso para o app estimar o gasto.' };
  let start = addDays(end, -days);
  if (start < trend[0].date) start = trend[0].date;
  const span = diffDays(end, start);
  const inWin = (d) => d > start && d <= end;
  const intakes = [];
  for (let d = addDays(start, 1); d <= end; d = addDays(d, 1)) {
    const k = kcalOfDay(d) || 0;
    if (k >= minKcal) intakes.push(k);
  }
  const weighIns = (weights ?? []).filter((w) => inWin(w.date) || w.date === start).length;
  const tStart = trendAt(trend, start);
  const tEnd = trendAt(trend, end);
  const base = { start, end, span, logged: intakes.length, weighIns, trendStart: tStart, trendEnd: tEnd };
  if (span < 10) return { ...base, ok: false, reason: `Precisa de pelo menos 10 dias de dados (tem ${span}).` };
  if (intakes.length < 7) return { ...base, ok: false, reason: `Registre a alimentação completa em pelo menos 7 dias da janela (tem ${intakes.length}).` };
  if (weighIns < 3) return { ...base, ok: false, reason: `Pese-se pelo menos 3 vezes na janela (tem ${weighIns}).` };
  const intake = intakes.reduce((a, b) => a + b, 0) / intakes.length;
  const dTrend = tEnd - tStart;
  const estimate = intake - (dTrend * KCAL_PER_KG) / span;
  const confidence = Math.min(1, intakes.length / 11) * Math.min(1, weighIns / 7);
  return { ...base, ok: true, intake: Math.round(intake), dTrend: Math.round(dTrend * 100) / 100, estimate: Math.round(estimate), confidence: Math.round(confidence * 100) / 100 };
}

/**
 * Check-in: mistura a estimativa dos dados com o gasto atual pela confiança dos dados e
 * limita o passo. prev = gasto em uso (estimado antes ou pela fórmula).
 */
export function checkInProposal({ prev, data }) {
  if (!data?.ok) return { ok: false, prev, data };
  const raw = (data.estimate - prev) * (0.35 + 0.65 * data.confidence);
  const step = Math.max(-MAX_STEP, Math.min(MAX_STEP, raw));
  return { ok: true, prev, data, expenditure: round10(prev + step), change: round10(step) };
}

// Dias até o próximo check-in (0 = disponível).
export function daysToCheckIn(nutrition, today) {
  if (!nutrition?.lastCheckIn) return 0;
  return Math.max(0, CHECKIN_DAYS - diffDays(today, nutrition.lastCheckIn));
}

/**
 * Metas do dia a partir do gasto e do objetivo, que pode vir de dois jeitos:
 *  - rate: fração do peso por semana (ex.: −0,005); ou
 *  - kcalPct: % sobre o gasto (ex.: −0,15), como na planilha de planejamento dietético.
 * Proteína em g/kg do peso (limitada pela massa magra em quem tem % de gordura alto) ou
 * g/kg de massa magra; gordura em % das kcal ou g/kg, com piso de 0,6 g/kg; carboidrato
 * é o que sobra.
 */
export function nutritionTargets({ sex, kg, bf, goal, expenditure, rate, kcalPct, proteinPerKg, proteinBase: pBase = 'kg', fatPerKg, split = 'balanced' }) {
  const g = GOALS[goal] ?? GOALS.maintain;
  let r = rate ?? DEFAULT_RATE[goal] ?? 0;
  let delta = (r * kg * KCAL_PER_KG) / 7;
  if (kcalPct != null) {
    delta = expenditure * kcalPct;
    r = (delta * 7) / KCAL_PER_KG / kg;
  }
  const floor = sex === 'F' ? 1200 : 1500;
  const kcal = Math.max(floor, round10(expenditure + delta));
  const lean = bf != null ? kg * (1 - bf / 100) : null;
  let base = kg;
  if (pBase === 'lean' && lean) base = lean;
  else if (lean) base = Math.min(kg, lean / (sex === 'F' ? 0.75 : 0.85));
  const protein = Math.round(base * (proteinPerKg ?? g.proteinPerKg));
  const fatPct = SPLITS[split]?.fatPct ?? 0.27;
  const fat = Math.round(fatPerKg ? Math.max(0.5, fatPerKg) * kg : Math.max(0.6 * kg, (kcal * fatPct) / 9));
  const carbs = Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4));
  return {
    kcal, protein, fat, carbs,
    water: Math.round((kg * 35) / 50) * 50,
    fiber: Math.round((kcal / 1000) * 14),
    fiberRange: [Math.round(kcal / 100), Math.round((kcal * 15) / 1000)],
    expenditure: Math.round(expenditure), rate: r, rateKgWeek: Math.round(r * kg * 100) / 100, deltaKcal: Math.round(delta),
    floored: expenditure + delta < floor,
  };
}

/**
 * Gasto pela fórmula (ponto de partida antes de ter dados). Com a rotina e os treinos
 * detalhados: TMB × rotina + kcal dos treinos. Sem eles: TMB × fator de atividade geral.
 */
export function formulaExpenditure({ sex, kg, height, ageYears, bf, activity, formula, routine, training, trainDays }) {
  const d = { sex, kg, height, ageYears, bf };
  if (!routine) {
    const b = (formula && bmrBy(formula, d)) || bmrOf(d);
    return { bmr: b, tdee: tdeeOf(b, activity), formula: formula && bmrBy(formula, d) ? formula : bf != null ? 'katch' : 'mifflin', detailed: false };
  }
  const key = formula && bmrBy(formula, d) ? formula : recommendFormula({ sex, kg, height, bf, trainDays }).key;
  const b = bmrBy(key, d);
  if (!b) return { bmr: null, tdee: null };
  const factor = ROUTINES[routine]?.factor ?? 1.4;
  const train = trainingKcalDay(training, kg);
  const total = Math.round(b * factor + train);
  return { bmr: b, tdee: total, formula: key, detailed: true, routineKcal: Math.round(b * factor) - b, trainKcal: train, factor: Math.round((total / b) * 100) / 100 };
}

export const formulaLabel = (k) => BMR_FORMULAS[k]?.label ?? 'Mifflin-St Jeor';

/**
 * Dias de treino × descanso: move carboidrato para os dias de treino mantendo a média
 * semanal. boost = diferença (fração das kcal) entre o dia de treino e o de descanso.
 * dows: dias de treino (0 = domingo … 6 = sábado).
 */
export function cycleTargets(t, cycle, dow) {
  const n = cycle?.dows?.length ?? 0;
  if (!t || !cycle?.on || !cycle.boost || !n || n === 7) return t ? { ...t, dayType: null } : t;
  const train = cycle.dows.includes(dow);
  // descanso não pode ficar com menos de 50 g de carboidrato: o corte máximo é o que sobra
  const maxCut = Math.max(0, (t.carbs - 50) * 4);
  const cut = Math.min(maxCut, (t.kcal * cycle.boost * n) / 7);
  const add = (cut * (7 - n)) / n;
  const carbs = Math.round(t.carbs + (train ? add : -cut) / 4);
  return { ...t, carbs, kcal: Math.round(t.kcal + (carbs - t.carbs) * 4), dayType: train ? 'treino' : 'descanso' };
}

export { macroTargets };
