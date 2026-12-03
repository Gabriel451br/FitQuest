import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MEAL_IDEAS, SWAP_GROUPS, ideasFor, swapOptions } from '../js/data/mealideas.js';
import { rankIdeas, swapItem, mealTargets, newDiet, mealStatus } from '../js/mealsolver.js';
import { getFood } from '../js/foods.js';

test('ideias e trocas só usam alimentos existentes', () => {
  for (const x of MEAL_IDEAS) for (const it of x.items) assert.ok(getFood(it.foodId), `${x.id} ${it.foodId}`);
  for (const g of SWAP_GROUPS) for (const id of g.ids) assert.ok(getFood(id), `${g.label} ${id}`);
  assert.equal(new Set(MEAL_IDEAS.map((x) => x.id)).size, MEAL_IDEAS.length);
});

test('cada refeição tem várias ideias e restrições filtram', () => {
  for (const k of ['cafe', 'lanche1', 'almoco', 'jantar', 'ceia']) assert.ok(ideasFor(k).length >= 4, k);
  const veg = ideasFor('almoco', ['vegetariano']);
  assert.ok(veg.length >= 3);
  const meat = new Set([410, 9018, 346, 9009, 317, 351, 318, 432, 370, 284, 363, 277, 9010]);
  for (const x of veg) assert.ok(x.items.every((i) => !meat.has(i.foodId)), x.id);
  for (const x of ideasFor('cafe', ['semlactose'])) assert.ok(x.tags.includes('semlactose'));
});

test('melhores ideias do almoço batem a meta', () => {
  const day = { kcal: 2300, protein: 199, carbs: 221, fat: 69 };
  const t = mealTargets(newDiet({ count: 4, trainTime: 'noite' }), day).almoco;
  const top = rankIdeas(ideasFor('almoco'), t, 'almoco').slice(0, 5);
  for (const r of top) assert.ok(r.st.ok, `${r.idea.id} ${JSON.stringify(r.st.totals)}`);
});

test('troca: alternativas do mesmo grupo e recálculo', () => {
  const opts = swapOptions(410, [3]);
  assert.ok(opts.includes(9009) && opts.includes(377) && !opts.includes(410));
  const t = { p: 50, c: 60, f: 18, kcal: 602 };
  const items = [{ foodId: 410, g: 150 }, { foodId: 3, g: 200 }, { foodId: 260, g: 10 }];
  const sw = swapItem(items, 0, 9009, t, 'almoco');
  assert.equal(sw[0].foodId, 9009);
  assert.ok(mealStatus(sw, t).ok, JSON.stringify(mealStatus(sw, t).totals));
});
