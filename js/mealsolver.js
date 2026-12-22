// Nutricionista assistido: calcula as quantidades dos alimentos que VOCÊ escolheu para
// bater as metas de cada refeição. Puro (sem DOM).
//
// - Mínimos quadrados ponderados pelo erro relativo de P, C e G (cada macro conta pelo seu %).
// - Cada alimento tem limites plausíveis (não sugere 600 g de frango nem 80 g de azeite).
// - Itens travados (o usuário mexeu na quantidade) ficam fixos; os outros compensam.
// - Folhas/legumes de poucas calorias ficam na porção escolhida (não servem para fechar macro).
// - Alimentos com medida caseira preferida (ovo, pão, banana, scoop) viram unidades inteiras.
import { getFood, sumMacros } from './foods.js';
import { unitsFor } from './data/units.js';
import { MEALS } from './selectors.js';
import { traitOf } from './data/foodtraits.js';

// Divisão das calorias por refeição conforme o número de refeições.
export const LAYOUTS = {
  3: [['cafe', 0.3], ['almoco', 0.4], ['jantar', 0.3]],
  4: [['cafe', 0.25], ['almoco', 0.35], ['lanche2', 0.15], ['jantar', 0.25]],
  5: [['cafe', 0.22], ['lanche1', 0.1], ['almoco', 0.3], ['lanche2', 0.13], ['jantar', 0.25]],
  6: [['cafe', 0.2], ['lanche1', 0.1], ['almoco', 0.28], ['lanche2', 0.12], ['jantar', 0.22], ['ceia', 0.08]],
};
export const TRAIN_TIMES = { manha: 'Manhã', tarde: 'Tarde', noite: 'Noite', nao: 'Não treino' };
// Refeições perto do treino recebem mais carboidrato.
const NEAR_TRAINING = { manha: ['cafe', 'lanche1', 'almoco'], tarde: ['almoco', 'lanche2'], noite: ['lanche2', 'jantar'], nao: [] };

export const mealLabel = (key) => MEALS.find((m) => m.key === key)?.label ?? key;
export const isMainMeal = (key) => key === 'almoco' || key === 'jantar';

export function newDiet({ count = 4, trainTime = 'noite' } = {}) {
  return { count, trainTime, meals: LAYOUTS[count].map(([key, share]) => ({ key, share, items: [] })), createdAt: Date.now() };
}

/**
 * Metas de cada refeição a partir das metas do dia. Proteína e gordura seguem a fatia de
 * calorias; o carboidrato pesa 30% a mais nas refeições perto do treino.
 */
export function mealTargets(diet, day) {
  const meals = diet.meals;
  const tot = meals.reduce((a, m) => a + m.share, 0) || 1;
  const near = new Set(NEAR_TRAINING[diet.trainTime] ?? []);
  const cw = meals.map((m) => (m.share / tot) * (near.has(m.key) ? 1.3 : 1));
  const cwTot = cw.reduce((a, b) => a + b, 0) || 1;
  return Object.fromEntries(meals.map((m, i) => {
    const sh = m.share / tot;
    const p = day.protein * sh;
    const c = (day.carbs * cw[i]) / cwTot;
    const f = day.fat * sh;
    return [m.key, { p: Math.round(p), c: Math.round(c), f: Math.round(f), kcal: Math.round(p * 4 + c * 4 + f * 9) }];
  }));
}

// Papel do alimento pela origem das calorias.
export function foodRole(food) {
  if (!food || !food.kcal) return 'free';
  if (food.kcal < 45 && food.p < 5 && food.cat !== 3) return 'free'; // folhas e legumes (fruta conta)
  const kp = (food.p * 4) / food.kcal;
  const kc = (food.c * 4) / food.kcal;
  const kf = (food.f * 9) / food.kcal;
  if (kp >= 0.33) return 'p';
  if (kf >= 0.6) return 'f';
  if (kc >= 0.5) return 'c';
  return kp >= kc && kp >= kf ? 'p' : kc >= kf ? 'c' : 'f';
}

// Limites (g) e porção "natural" de cada alimento numa refeição.
// scale > 1 em refeições muito calóricas (quem come 3.800 kcal em 3 refeições come pratos maiores).
export function portionBounds(food, mealKey = 'almoco', scale = 1) {
  const role = foodRole(food);
  const big = isMainMeal(mealKey);
  const { units, preferred } = unitsFor(food);
  const u = preferred ? units[0] : null;
  if (role === 'free') return { min: 0, max: 400, base: u ? u.g : 100, free: true };
  // alimentos conhecidos: porção que alguém de fato come (nada de 15 g de morango)
  const t = traitOf(food.id);
  if (t) {
    const max = Math.round(Math.max(t.min, big ? t.maxM : t.maxL) * scale);
    return { min: t.min, max, base: Math.min(max, Math.max(t.min, Math.round((t.min + max) / 2 / (u?.g ?? 5)) * (u?.g ?? 5))), unit: u };
  }
  if (food.kcal >= 500) return { min: 0, max: food.kcal >= 800 ? 20 : 40, base: u ? u.g : 10 };
  // máximo ~700 kcal do alimento, entre 60 e 400 g; proteínas magras até 300 g
  let max = Math.min(400, Math.max(60, (700 / food.kcal) * 100));
  if (role === 'p' && food.kcal < 300) max = Math.min(max, big ? 300 : 250);
  if (food.kcal >= 300) max = Math.min(max, 150); // secos: aveia, pão, whey, macarrão cru
  else if (role === 'c') max = Math.min(big ? 500 : 300, Math.max(60, ((big ? 600 : 350) / food.kcal) * 100)); // arroz, batata, frutas
  const legume = food.cat === 14 && food.kcal < 200; // feijão, lentilha, grão-de-bico cozidos
  if (legume) max = Math.min(max, big ? 250 : 150);
  const base = u ? u.g * (role === 'p' && u.g <= 60 ? 2 : 1) : legume ? (big ? 140 : 80) : role === 'c' && food.kcal < 300 ? (big ? 150 : 80) : big ? 120 : 60;
  return { min: Math.min(15, max), max, base: Math.min(max, base), unit: u };
}

const FLOOR = [8, 8, 4];

function lsSolve(rows, x, lo, hi, base, lam, goal, W) {
  const cur = [0, 0, 0];
  rows.forEach((r, i) => r.forEach((v, k) => (cur[k] += v * x[i])));
  for (let iter = 0; iter < 4000; iter++) {
    let moved = 0;
    for (let i = 0; i < x.length; i++) {
      if (lo[i] === hi[i]) continue;
      const r = rows[i];
      let num = lam[i] * base[i];
      let den = lam[i];
      for (let k = 0; k < 3; k++) {
        num += W[k] * r[k] * (goal[k] - (cur[k] - r[k] * x[i]));
        den += W[k] * r[k] * r[k];
      }
      if (den <= 0) continue;
      const nx = Math.min(hi[i], Math.max(lo[i], num / den));
      const d = nx - x[i];
      if (Math.abs(d) > 1e-7) {
        for (let k = 0; k < 3; k++) cur[k] += r[k] * d;
        x[i] = nx;
        moved += Math.abs(d);
      }
    }
    if (moved < 1e-4) break;
  }
  return cur;
}

/**
 * Quantidades para uma refeição. items: [{ foodId, g, lock? }]; target: { p, c, f }.
 * Retorna novos itens (mesma ordem) com g recalculado nos não travados.
 */
export function solveMeal(items, target, mealKey = 'almoco') {
  if (!items.length) return [];
  const goal = [target.p, target.c, target.f];
  const W = goal.map((g, k) => 1 / Math.max(g, FLOOR[k]) ** 2);
  const foods = items.map((it) => getFood(it.foodId));
  const rows = foods.map((fd) => (fd ? [fd.p / 100, fd.c / 100, fd.f / 100] : [0, 0, 0]));
  const kcalGoal = target.p * 4 + target.c * 4 + target.f * 9;
  const appetite = Math.min(1.6, Math.max(1, kcalGoal / (isMainMeal(mealKey) ? 850 : 520)));
  const bounds = foods.map((fd) => (fd ? portionBounds(fd, mealKey, appetite) : { min: 0, max: 0, base: 0 }));
  const lo = [];
  const hi = [];
  const base = [];
  items.forEach((it, i) => {
    const b = bounds[i];
    if (it.lock || b.free || !foods[i]) {
      const g = it.g ?? b.base;
      lo.push(g); hi.push(g); base.push(g);
    } else {
      lo.push(b.min); hi.push(b.max); base.push(b.base);
    }
  });
  // Macro sem nenhuma fonte de verdade na refeição (ex.: gordura num prato de frango, arroz e
  // feijão) não deve inflar as outras porções só para raspar alguns gramas: peso quase zero.
  const kcal = [4, 4, 9];
  for (let k = 0; k < 3; k++) {
    const cap = rows.reduce((acc, r, i) => {
      const fd = foods[i];
      const share = fd?.kcal ? (r[k] * 100 * kcal[k]) / fd.kcal : 0;
      return acc + (share >= 0.25 ? hi[i] * r[k] : 0);
    }, 0);
    if (cap < goal[k] * 0.5) W[k] *= 0.02;
  }
  // ponto de partida natural: as porções-base escaladas juntas (mantém a proporção do prato)
  const fb = [0, 0, 0];
  const fx = [0, 0, 0];
  rows.forEach((r, i) => r.forEach((v, k) => { if (lo[i] === hi[i]) fx[k] += v * lo[i]; else fb[k] += v * base[i]; }));
  let num0 = 0;
  let den0 = 0;
  for (let k = 0; k < 3; k++) { num0 += W[k] * fb[k] * (goal[k] - fx[k]); den0 += W[k] * fb[k] * fb[k]; }
  const scale = den0 > 0 ? Math.min(4, Math.max(0.25, num0 / den0)) : 1;
  items.forEach((_, i) => { if (lo[i] !== hi[i]) base[i] = Math.min(hi[i], Math.max(lo[i], base[i] * scale)); });
  const lam = rows.map((r) => 0.08 * r.reduce((acc, v, k) => acc + W[k] * v * v, 0) + 1e-12);
  const x = base.map((b, i) => Math.min(hi[i], Math.max(lo[i], b)));
  lsSolve(rows, x, lo, hi, base, lam, goal, W);
  // medidas caseiras preferidas → unidades inteiras (mínimo 1); os outros se reajustam
  let units = false;
  items.forEach((it, i) => {
    const u = bounds[i].unit;
    if (!u || lo[i] === hi[i]) return;
    const n = Math.max(1, Math.ceil(bounds[i].min / u.g), Math.min(Math.round(x[i] / u.g), Math.floor(Math.max(u.g, bounds[i].max) / u.g)));
    lo[i] = hi[i] = x[i] = n * u.g;
    units = true;
  });
  if (units) lsSolve(rows, x, lo, hi, base, lam, goal, W);
  return items.map((it, i) => {
    if (it.lock || bounds[i].free || !foods[i]) return { ...it, g: it.g ?? Math.round(base[i]) };
    const u = bounds[i].unit;
    const step = hi[i] <= 40 ? 1 : hi[i] <= 160 ? 5 : 10;
    const g = u ? x[i] : Math.round(x[i] / step) * step;
    return { ...it, g: Math.max(0, Math.round(g)) };
  });
}

// Totais e quanto está dentro da meta (|erro| ≤ 10% ou poucos gramas).
export function mealStatus(items, target) {
  const t = sumMacros(items);
  const diff = { p: t.p - target.p, c: t.c - target.c, f: t.f - target.f, kcal: t.kcal - target.kcal };
  const ok = (d, g, abs) => Math.abs(d) <= Math.max(abs, g * 0.1);
  const within = { p: ok(diff.p, target.p, 4), c: ok(diff.c, target.c, 6), f: ok(diff.f, target.f, 3), kcal: ok(diff.kcal, target.kcal, 40) };
  return { totals: t, diff, within, ok: within.p && within.c && within.f && within.kcal };
}

// Dica do assistente: o que falta na refeição e sugestões de alimentos para isso.
export function mealHints(items, target, mealKey) {
  const roles = new Set(items.map((it) => foodRole(getFood(it.foodId))));
  const st = mealStatus(items, target);
  const hints = [];
  if (!items.length) return [{ need: 'start', text: `O que você quer comer no ${mealLabel(mealKey).toLowerCase()}? Escolha uma proteína, um carboidrato e, se quiser, uma gordura ou fruta — eu calculo as quantidades.` }];
  if (!roles.has('p') && target.p >= 12) hints.push({ need: 'p', text: 'Falta uma fonte de proteína para fechar a meta.' });
  if (!roles.has('c') && target.c >= 15) hints.push({ need: 'c', text: 'Falta uma fonte de carboidrato.' });
  if (!hints.length && !roles.has('f') && target.f >= 10 && st.totals.f < target.f * 0.6) hints.push({ need: 'f', text: `Falta gordura (${Math.round(target.f - st.totals.f)} g). Um fio de azeite, abacate ou castanhas fecham a meta.` });
  if (!hints.length && !st.ok) {
    const worst = ['p', 'c', 'f'].map((k) => [k, st.diff[k] / Math.max(target[k], FLOOR[['p', 'c', 'f'].indexOf(k)])]).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))[0];
    const name = { p: 'proteína', c: 'carboidrato', f: 'gordura' }[worst[0]];
    if (worst[1] < 0) hints.push({ need: worst[0], text: `Mesmo no limite das porções, faltam ${Math.round(-st.diff[worst[0]])} g de ${name}. Adicione outra fonte ou destrave um item.` });
    else hints.push({ need: null, text: `Passou ${Math.round(st.diff[worst[0]])} g de ${name}. Tire um item ou destrave quantidades.` });
  }
  return hints;
}

// Sugestões rápidas por refeição e por papel (ids da TACO / rótulos médios).
const LIGHT = { p: [488, 9006, 449, 469, 9003, 9008, 9014], c: [53, 52, 7, 9005, 533, 182, 222, 225], f: [9004, 589, 163], free: [471, 239, 214] };
const MAIN = { p: [410, 377, 346, 398, 301, 488, 584], c: [3, 1, 561, 567, 88, 91, 129, 40], f: [260, 163], free: [78, 157, 100, 109, 70] };
export function suggestions(mealKey, need) {
  const set = isMainMeal(mealKey) ? MAIN : LIGHT;
  const ids = need && set[need] ? set[need] : [...set.p.slice(0, 3), ...set.c.slice(0, 3), ...set.f.slice(0, 1), ...set.free.slice(0, 1)];
  return ids.filter((id) => getFood(id));
}

// Resolve a dieta inteira (cada refeição para a sua meta).
export function solveDiet(diet, day) {
  const tg = mealTargets(diet, day);
  return { ...diet, meals: diet.meals.map((m) => ({ ...m, items: solveMeal(m.items, tg[m.key], m.key) })) };
}

// Muda o número de refeições mantendo os alimentos das refeições que continuam.
export function reshapeDiet(diet, count, trainTime = diet.trainTime) {
  const fresh = newDiet({ count, trainTime });
  return { ...diet, count, trainTime, meals: fresh.meals.map((m) => ({ ...m, items: diet.meals.find((x) => x.key === m.key)?.items ?? [] })) };
}

// --- Ideias de cardápio e trocas -----------------------------------------------------------

// Quão longe da meta (0 = perfeito): soma dos erros relativos de P, C, G e kcal.
export function fitScore(items, target) {
  const st = mealStatus(items, target);
  const rel = (k, fl) => Math.abs(st.diff[k]) / Math.max(target[k], fl);
  return { st, fit: rel('p', 8) + rel('c', 8) + rel('f', 4) + rel('kcal', 80) };
}

// Ideias para a refeição com as quantidades já calculadas, das que melhor batem a meta
// (preferências marcadas pesam a favor).
export function rankIdeas(ideas, target, mealKey, prefs = []) {
  return ideas
    .map((idea) => {
      const items = solveMeal(idea.items.map((x) => ({ ...x })), target, mealKey).filter((x) => x.g > 0);
      const { st, fit } = fitScore(items, target);
      const likes = prefs.filter((t) => idea.tags.includes(t)).length;
      return { idea, items, st, fit, rank: fit - 0.25 * likes };
    })
    .sort((a, b) => a.rank - b.rank);
}

// Troca um item por outro alimento e recalcula (o novo item entra destravado).
export function swapItem(items, index, foodId, target, mealKey) {
  return solveMeal(items.map((it, i) => (i === index ? { foodId } : it)), target, mealKey);
}
