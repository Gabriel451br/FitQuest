// Registro alimentar rápido. Puro (sem DOM): aprende com o diário o que você costuma comer
// em cada refeição e com que porção, para lançar um prato inteiro em poucos toques.
import { addDays, diffDays } from './util.js';
import { getFood, sumMacros } from './foods.js';
import { unitsFor } from './data/units.js';
import { traitOf } from './data/foodtraits.js';

const portionOf = (it) => ({ foodId: it.foodId, g: it.g, ...(it.u ? { u: it.u, q: it.q } : {}) });

/**
 * Alimentos mais prováveis para a refeição: frequência nos últimos 90 dias com peso maior
 * para registros recentes e para a mesma refeição. Traz a última porção usada.
 */
export function foodHistory(s, mealKey, today, limit = 30) {
  const map = new Map();
  for (const [date, d] of Object.entries(s.diary ?? {})) {
    const ago = diffDays(today, date);
    if (ago < 0 || ago > 90) continue;
    for (const [k, items] of Object.entries(d.meals ?? {})) for (const it of items) {
      if (it.inl || !getFood(it.foodId)) continue;
      const same = k === mealKey;
      const h = map.get(it.foodId) ?? { score: 0, n: 0, rank: -Infinity, item: null };
      h.score += 0.97 ** ago * (same ? 3 : 1);
      h.n++;
      const rank = (same ? 1000 : 0) - ago; // porção mais recente, de preferência na mesma refeição
      if (rank > h.rank) { h.rank = rank; h.item = portionOf(it); }
      map.set(it.foodId, h);
    }
  }
  return [...map.entries()].sort((a, b) => b[1].score - a[1].score).slice(0, limit).map(([foodId, h]) => ({ foodId, n: h.n, item: h.item }));
}

// Porção para o toque rápido: a última usada; senão a medida caseira; senão uma porção típica.
export function defaultPortion(foodId, history = []) {
  const h = history.find((x) => x.foodId === foodId);
  if (h) return { ...h.item };
  const f = getFood(foodId);
  const { units, preferred } = unitsFor(f);
  if (preferred && units[0]) return { foodId, g: units[0].g, u: units[0].label, q: 1 };
  const t = traitOf(foodId);
  return { foodId, g: t ? Math.round((t.min + t.maxM) / 2 / 10) * 10 || t.min : 100 };
}

// Última vez que a refeição foi registrada (para "repetir").
export function lastMeal(s, mealKey, date, back = 14) {
  for (let i = 1; i <= back; i++) {
    const d = addDays(date, -i);
    const items = s.diary?.[d]?.meals?.[mealKey];
    if (items?.length) return { date: d, items: items.map(({ id, ...x }) => x), totals: sumMacros(items) };
  }
  return null;
}

// Refeição que costuma vir agora, pela hora.
export function mealByHour(h) {
  return h < 9 ? 'cafe' : h < 11 ? 'lanche1' : h < 15 ? 'almoco' : h < 18 ? 'lanche2' : h < 22 ? 'jantar' : 'ceia';
}

// O que falta para fechar o dia, no formato de meta de refeição.
export function remaining(t, tot) {
  const r = { p: Math.max(0, Math.round(t.protein - tot.p)), c: Math.max(0, Math.round(t.carbs - tot.c)), f: Math.max(0, Math.round(t.fat - tot.f)) };
  return { ...r, kcal: Math.round(r.p * 4 + r.c * 4 + r.f * 9), kcalLeft: Math.round(t.kcal - tot.kcal) };
}

// Média da semana (só dias registrados e completos) contra a meta média.
export function weekIntake(s, days, tOf) {
  const rows = days.map((d) => ({ d, tot: sumMacros(Object.values(s.diary?.[d]?.meals ?? {}).flat()), partial: s.diary?.[d]?.partial }))
    .filter((r) => r.tot.kcal > 0 && !r.partial);
  if (!rows.length) return null;
  const avg = (f) => rows.reduce((a, r) => a + f(r), 0) / rows.length;
  return { n: rows.length, kcal: avg((r) => r.tot.kcal), p: avg((r) => r.tot.p), c: avg((r) => r.tot.c), f: avg((r) => r.tot.f), tKcal: avg((r) => tOf(r.d)?.kcal ?? 0), tP: avg((r) => tOf(r.d)?.protein ?? 0) };
}
