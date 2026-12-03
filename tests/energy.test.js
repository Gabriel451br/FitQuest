import { test } from 'node:test';
import assert from 'node:assert/strict';
import { weightTrend, expenditureFromData, checkInProposal, nutritionTargets, daysToCheckIn, KCAL_PER_KG } from '../js/energy.js';
import { emptyState, nutritionCheckIn, targets } from '../js/selectors.js';
import { addDays } from '../js/util.js';

// Pessoa com gasto real de 2.800 kcal comendo 2.500: perde 300/7700 kg por dia, com ruído de ±0,6 kg.
function simulate({ days = 42, tdee = 2800, intake = 2500, start = 80, noise = 0.6, skipEvery = 0 } = {}) {
  const weights = [];
  const kcal = {};
  const d0 = '2026-10-01';
  for (let i = 0; i < days; i++) {
    const d = addDays(d0, i);
    const truth = start - (i * (tdee - intake)) / KCAL_PER_KG;
    const wobble = noise * Math.sin(i * 2.3) * Math.cos(i * 0.7);
    if (!skipEvery || i % skipEvery) weights.push({ date: d, kg: Math.round((truth + wobble) * 100) / 100 });
    kcal[d] = intake + Math.round(150 * Math.sin(i));
  }
  return { weights, kcal, end: addDays(d0, days - 1) };
}

test('peso tendência suaviza a flutuação diária', () => {
  const { weights, end } = simulate({ noise: 1 });
  const t = weightTrend(weights, end);
  const rawJumps = weights.slice(1).map((w, i) => Math.abs(w.kg - weights[i].kg));
  const trendJumps = t.slice(1).map((x, i) => Math.abs(x.trend - t[i].trend));
  assert.ok(Math.max(...trendJumps) < Math.max(...rawJumps) / 4);
  // dias sem pesagem são interpolados
  const gaps = weightTrend([{ date: '2026-10-01', kg: 80 }, { date: '2026-10-05', kg: 79 }], '2026-10-07');
  assert.equal(gaps.length, 7);
  assert.equal(gaps[2].kg, null);
});

test('gasto estimado pelos dados recupera o gasto real (±120 kcal)', () => {
  for (const [tdee, intake] of [[2800, 2500], [2400, 2700], [3000, 3000]]) {
    const { weights, kcal, end } = simulate({ tdee, intake });
    const r = expenditureFromData({ weights, kcalOfDay: (d) => kcal[d] ?? 0, end });
    assert.ok(r.ok, r.reason);
    assert.ok(Math.abs(r.estimate - tdee) < 120, `${tdee}: estimou ${r.estimate}`);
    assert.equal(r.span, 14);
  }
});

test('dados insuficientes não geram estimativa', () => {
  const { weights, kcal, end } = simulate();
  const few = expenditureFromData({ weights, kcalOfDay: (d) => (d > addDays(end, -4) ? kcal[d] : 0), end });
  assert.equal(few.ok, false);
  assert.match(few.reason, /7 dias/);
  const noW = expenditureFromData({ weights: weights.slice(0, 20), kcalOfDay: (d) => kcal[d], end });
  assert.equal(noW.ok, false);
  // dia com só o café anotado (< 1000 kcal) não conta como registrado
  const partial = expenditureFromData({ weights, kcalOfDay: (d) => 400, end });
  assert.equal(partial.ok, false);
});

test('check-in mistura com o gasto anterior e limita o salto', () => {
  const { weights, kcal, end } = simulate({ tdee: 3400, intake: 2500 });
  const data = expenditureFromData({ weights, kcalOfDay: (d) => kcal[d], end });
  const p = checkInProposal({ prev: 2600, data });
  assert.ok(p.ok);
  assert.equal(p.expenditure, 3000, 'no máximo +400 por check-in');
  const small = checkInProposal({ prev: 2700, data: { ...data, estimate: 2800, confidence: 1 } });
  assert.equal(small.expenditure, 2800);
  const low = checkInProposal({ prev: 2700, data: { ...data, estimate: 2800, confidence: 0 } });
  assert.ok(low.expenditure > 2700 && low.expenditure < 2800, 'pouca confiança = passo menor');
  assert.equal(daysToCheckIn({ lastCheckIn: '2026-11-01' }, '2026-11-10'), 5);
  assert.equal(daysToCheckIn({ lastCheckIn: '2026-11-01' }, '2026-11-20'), 0);
  assert.equal(daysToCheckIn(null, '2026-11-20'), 0);
});

test('metas pelo ritmo: −0,5%/semana em 80 kg ≈ −440 kcal/dia', () => {
  const t = nutritionTargets({ sex: 'M', kg: 80, goal: 'cut', expenditure: 2800, rate: -0.005 });
  assert.equal(t.kcal, 2360);
  assert.equal(t.rateKgWeek, -0.4);
  assert.equal(t.protein, 176);
  assert.ok(Math.abs(t.protein * 4 + t.carbs * 4 + t.fat * 9 - t.kcal) < 10);
  const bulk = nutritionTargets({ sex: 'M', kg: 80, goal: 'bulk', expenditure: 2800, rate: 0.0025, split: 'carbs' });
  assert.ok(bulk.kcal > 2800 && bulk.carbs > t.carbs);
});

test('estado: metas usam gasto do check-in e o check-in usa o diário', () => {
  const s = emptyState();
  s.profile = { sex: 'M', goal: 'maintain', height: 177, activity: 'moderado', birthYear: 2000 };
  const { weights, kcal, end } = simulate({ tdee: 2900, intake: 2600, days: 35 });
  s.weights = weights;
  // diário com um alimento "de 100 kcal" repetido não existe no Node: usa alimento da TACO (arroz, id 3)
  for (const [d, k] of Object.entries(kcal)) s.diary[d] = { meals: { almoco: [{ id: d, foodId: 3, g: (k / 128) * 100 }] }, water: 0 };
  const before = targets(s);
  assert.equal(before.adaptive, false);
  const ci = nutritionCheckIn(s, addDays(end, 1));
  assert.ok(ci.ok, ci.data?.reason);
  assert.ok(Math.abs(ci.data.estimate - 2900) < 150, `estimou ${ci.data.estimate}`);
  s.nutrition = { expenditure: ci.expenditure, lastCheckIn: addDays(end, 1) };
  const after = targets(s);
  assert.equal(after.adaptive, true);
  assert.equal(after.expenditure, ci.expenditure);
  // sem dados recentes e sem check-in anterior: usa a última janela com dados
  const s2 = { ...s, nutrition: null };
  const old = nutritionCheckIn(s2, addDays(end, 30));
  assert.ok(old.ok && old.data.historical);
});
