import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generatePlan, planTotals, rotationDay, defaultGen, mealOptions, resolvePlan, selectOption } from '../js/dietgen.js';
import { DIET_RULES, TRAITS, has } from '../js/data/foodtraits.js';
import { getFood } from '../js/foods.js';
import { nutritionTargets, cycleTargets, formulaExpenditure } from '../js/energy.js';
import { bmrBy, recommendFormula, trainingKcalDay, recommendProtein } from '../js/calc.js';
import { foodHistory, lastMeal, defaultPortion, remaining } from '../js/foodlog.js';
import { emptyState, targetsFor } from '../js/selectors.js';
import { sumMacros } from '../js/foods.js';

const day = nutritionTargets({ sex: 'M', kg: 85, bf: 18, goal: 'cut', expenditure: 2800 });

test('plano: 3 opções por refeição e qualquer combinação fecha o dia', () => {
  for (const count of [3, 4, 5]) for (const restrictions of [[], ['vegetariano'], ['semlactose'], ['semgluten']]) {
    const p = generatePlan({ count, trainTime: 'noite', day, gen: { ...defaultGen(), restrictions } });
    for (const m of p.meals) {
      assert.equal(m.opts.length, 3, m.key);
      assert.equal(new Set(m.opts.map((o) => o.name)).size, 3);
    }
    for (let i = 0; i < 3; i++) {
      const t = planTotals(rotationDay(p, i));
      assert.ok(Math.abs(t.kcal / day.kcal - 1) < 0.07, `${count} ${restrictions} kcal ${t.kcal}`);
      assert.ok(t.p / day.protein > 0.88, `${count} ${restrictions} prot ${t.p}`);
    }
  }
});

test('plano respeita restrições, alimentos recusados e porções reais', () => {
  for (const [k, r] of Object.entries(DIET_RULES)) {
    const p = generatePlan({ count: 5, day, gen: { ...defaultGen(), restrictions: [k], avoid: [410, 3] } });
    for (const m of p.meals) for (const o of m.opts) for (const it of o.items) {
      assert.ok(!has(it.foodId, r.no), `${k}: ${getFood(it.foodId).name}`);
      assert.ok(it.foodId !== 410 && it.foodId !== 3);
      const t = TRAITS.get(it.foodId);
      if (t && getFood(it.foodId).kcal >= 45) assert.ok(it.g >= t.min * 0.8, `${t.name} ${it.g} g`);
    }
  }
});

test('mudar a semente muda o plano; mesma semente repete', () => {
  const names = (seed) => generatePlan({ count: 4, day, gen: { ...defaultGen(), seed } }).meals.flatMap((m) => m.opts.map((o) => o.name)).join('|');
  assert.equal(names(1), names(1));
  assert.notEqual(names(1), names(2));
});

test('recalcular o plano para outra meta mantém as opções', () => {
  const p = generatePlan({ count: 4, day });
  const more = resolvePlan(p, { ...day, carbs: day.carbs + 100, kcal: day.kcal + 400 });
  assert.ok(planTotals(more).kcal > planTotals(p).kcal + 200);
  assert.deepEqual(more.meals[0].opts.map((o) => o.name), p.meals[0].opts.map((o) => o.name));
  assert.equal(selectOption(p.meals[0], 2).sel, 2);
});

test('fórmulas de TMB: planilha de referência e indicação por perfil', () => {
  const d = { sex: 'M', kg: 80, height: 180, ageYears: 30, bf: 15 };
  assert.equal(bmrBy('cunningham', d), Math.round(22 * 68 + 500));
  assert.equal(bmrBy('tinsleyFfm', d), Math.round(25.9 * 68 + 284));
  assert.equal(bmrBy('harris', d), Math.round(66.473 + 13.7516 * 80 + 5.0033 * 180 - 6.755 * 30));
  assert.equal(bmrBy('cunningham', { ...d, bf: null }), null);
  assert.ok(bmrBy('harris', { ...d, sex: 'F' }) < bmrBy('harris', d), 'mulher usa constantes próprias');
  assert.equal(recommendFormula({ ...d, trainDays: 4 }).key, 'media');
  assert.equal(recommendFormula({ ...d, bf: 32 }).key, 'mifflin');
});

test('gasto detalhado soma repouso, rotina e treino', () => {
  const training = [{ kind: 'musculacao', days: 4, min: 60 }];
  assert.equal(trainingKcalDay(training, 80), Math.round((4 * 80 * 4) / 7));
  const f = formulaExpenditure({ sex: 'M', kg: 80, height: 180, ageYears: 30, bf: 15, routine: 'leve', training, trainDays: 4 });
  assert.equal(f.tdee, f.bmr + f.routineKcal + f.trainKcal);
  assert.ok(f.factor > 1.4 && f.factor < 1.6);
});

test('objetivo em % do gasto e proteína por massa magra', () => {
  const t = nutritionTargets({ sex: 'M', kg: 80, bf: 20, goal: 'cut', expenditure: 2700, kcalPct: -0.2, proteinPerKg: 2.5, proteinBase: 'lean', fatPerKg: 0.8 });
  assert.equal(t.kcal, 2160);
  assert.equal(t.protein, 160);
  assert.equal(t.fat, 64);
  assert.ok(Math.abs(t.protein * 4 + t.carbs * 4 + t.fat * 9 - t.kcal) <= 4);
  assert.ok(recommendProtein({ goal: 'cut', bf: 12, sex: 'M' }).perKg > recommendProtein({ goal: 'bulk', bf: 12, sex: 'M' }).perKg);
});

test('ciclagem treino × descanso mantém a média da semana', () => {
  const c = { on: true, boost: 0.2, dows: [1, 3, 5] };
  const w = [0, 1, 2, 3, 4, 5, 6].map((d) => cycleTargets(day, c, d));
  assert.ok(Math.abs(w.reduce((a, x) => a + x.kcal, 0) / 7 - day.kcal) < 10);
  assert.ok(w[1].carbs > w[0].carbs);
  assert.equal(w[1].protein, w[0].protein);
  assert.equal(w[1].dayType, 'treino');
});

test('diário: histórico por refeição, repetir e adição rápida', () => {
  const s = emptyState();
  s.profile = { sex: 'M', birthYear: 1990, height: 180, activity: 'moderado', goal: 'cut', trainDays: 4, startWeight: 85 };
  s.diary = { '2026-01-01': { meals: { cafe: [{ id: '1', foodId: 488, g: 150, u: 'ovo', q: 3 }], almoco: [{ id: '2', foodId: 3, g: 200 }] } }, '2026-01-02': { meals: { cafe: [{ id: '3', foodId: 488, g: 100, u: 'ovo', q: 2 }, { id: '4', foodId: 'quick', g: 0, inl: { name: 'X', kcal: 200, p: 10, c: 20, f: 8 } }] } } };
  const h = foodHistory(s, 'cafe', '2026-01-03');
  assert.equal(h[0].foodId, 488);
  assert.equal(h[0].item.q, 2, 'porção mais recente');
  assert.equal(defaultPortion(3, h).g, 200);
  const l = lastMeal(s, 'cafe', '2026-01-03');
  assert.equal(l.items.length, 2);
  assert.ok(Math.round(sumMacros(l.items).kcal) === 346);
  assert.ok(remaining(targetsFor(s, '2026-01-02'), l.totals).p > 0);
});

test('opções para o que falta no dia', () => {
  const t = { p: 45, c: 40, f: 12, kcal: 448 };
  const o = mealOptions('lanche2', t, defaultGen(), { count: 5 });
  assert.equal(o.length, 5);
  assert.ok(o[0].st.within.kcal);
});
