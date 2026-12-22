import { test } from 'node:test';
import assert from 'node:assert/strict';
import { solveMeal, mealStatus, mealTargets, newDiet, solveDiet, foodRole, portionBounds, mealHints, suggestions, reshapeDiet } from '../js/mealsolver.js';
import { getFood } from '../js/foods.js';

const day = { kcal: 2540, protein: 176, carbs: 288, fat: 76 };

test('papéis dos alimentos', () => {
  assert.equal(foodRole(getFood(410)), 'p'); // frango
  assert.equal(foodRole(getFood(3)), 'c'); // arroz
  assert.equal(foodRole(getFood(260)), 'f'); // azeite
  assert.equal(foodRole(getFood(78)), 'free'); // alface
  assert.equal(foodRole(getFood(488)), 'p'); // ovo
  const az = portionBounds(getFood(260));
  assert.ok(az.max <= 20);
});

test('almoço escolhido pelo usuário bate a meta da refeição', () => {
  const tg = { p: 50, c: 85, f: 20 };
  const items = [3, 561, 410, 260, 78].map((foodId) => ({ foodId }));
  const r = solveMeal(items, { ...tg, kcal: 0 }, 'almoco');
  const st = mealStatus(r, { ...tg, kcal: tg.p * 4 + tg.c * 4 + tg.f * 9 });
  assert.ok(st.ok, JSON.stringify({ r, d: st.diff }));
  assert.equal(r.find((x) => x.foodId === 78).g, 100, 'salada fica na porção padrão');
  assert.ok(r.find((x) => x.foodId === 260).g <= 20);
});

test('café com ovos, pão e banana em unidades inteiras', () => {
  const tg = { p: 30, c: 60, f: 15 };
  const r = solveMeal([488, 53, 182, 9006].map((foodId) => ({ foodId })), tg, 'cafe');
  assert.equal(r.find((x) => x.foodId === 488).g % 50, 0, 'ovos inteiros');
  assert.equal(r.find((x) => x.foodId === 53).g % 50, 0, 'pães inteiros');
  const st = mealStatus(r, { ...tg, kcal: tg.p * 4 + tg.c * 4 + tg.f * 9 });
  assert.ok(Math.abs(st.diff.kcal) < 80, JSON.stringify(st.diff));
});

test('item travado fica fixo e os outros compensam', () => {
  const tg = { p: 50, c: 85, f: 20 };
  const free = solveMeal([{ foodId: 3 }, { foodId: 410 }, { foodId: 260 }], tg, 'almoco');
  const locked = solveMeal([{ foodId: 3, g: 100, lock: true }, { foodId: 410 }, { foodId: 260 }, { foodId: 88 }], tg, 'almoco');
  assert.equal(locked[0].g, 100);
  assert.ok(free[0].g > 100, 'sem trava o arroz seria maior');
  assert.ok(locked[3].g > 0, 'batata-doce completa o carboidrato');
});

test('metas por refeição somam o dia e o treino puxa carboidrato', () => {
  const d = newDiet({ count: 5, trainTime: 'noite' });
  const tg = mealTargets(d, day);
  const sum = (k) => Object.values(tg).reduce((a, m) => a + m[k], 0);
  assert.ok(Math.abs(sum('p') - day.protein) <= 3);
  assert.ok(Math.abs(sum('c') - day.carbs) <= 3);
  assert.ok(Math.abs(sum('f') - day.fat) <= 3);
  assert.ok(tg.jantar.c / tg.jantar.kcal > tg.cafe.c / tg.cafe.kcal, 'jantar (pós-treino) com mais carbo');
});

test('dieta inteira: todas as refeições dentro da meta', () => {
  const d = newDiet({ count: 4, trainTime: 'tarde' });
  const pick = { cafe: [488, 53, 182, 9006], almoco: [3, 561, 410, 260, 78], lanche2: [9003, 7, 182, 9004], jantar: [1, 377, 88, 260, 100] };
  d.meals.forEach((m) => { m.items = pick[m.key].map((foodId) => ({ foodId })); });
  const solved = solveDiet(d, day);
  const tg = mealTargets(solved, day);
  for (const m of solved.meals) {
    const st = mealStatus(m.items, tg[m.key]);
    assert.ok(Math.abs(st.diff.kcal) <= Math.max(60, tg[m.key].kcal * 0.1), `${m.key}: ${JSON.stringify(st.diff)}`);
  }
});

test('assistente indica o que falta e sugere alimentos', () => {
  const tg = { p: 40, c: 70, f: 15, kcal: 575 };
  assert.equal(mealHints([], tg, 'almoco')[0].need, 'start');
  assert.equal(mealHints([{ foodId: 3, g: 150 }], tg, 'almoco')[0].need, 'p');
  assert.ok(suggestions('almoco', 'p').includes(410));
  assert.ok(suggestions('cafe', 'c').includes(53));
  const d = reshapeDiet({ ...newDiet({ count: 4 }), meals: newDiet({ count: 4 }).meals.map((m) => ({ ...m, items: [{ foodId: 3, g: 100 }] })) }, 6);
  assert.equal(d.meals.length, 6);
  assert.equal(d.meals.find((m) => m.key === 'almoco').items.length, 1);
  assert.equal(d.meals.find((m) => m.key === 'ceia').items.length, 0);
});
