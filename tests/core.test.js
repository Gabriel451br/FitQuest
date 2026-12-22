import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bfNavy, bfRfm, macroTargets, e1rm, loadForPct, bmr } from '../js/calc.js';
import { sumMacros, searchFoods } from '../js/foods.js';
import { computeGame } from '../js/game.js';
import { computePRs, sessionPrFlags, weeklySets, suggestNext } from '../js/training.js';
import { emptyState } from '../js/selectors.js';
import { dateKey, addDays, weekStart } from '../js/util.js';

test('BF Marinha e RFM em faixas plausíveis', () => {
  const m = bfNavy({ sex: 'M', height: 178, neck: 38, waist: 85 });
  assert.ok(m > 12 && m < 20, `navy M ${m}`);
  const f = bfNavy({ sex: 'F', height: 165, neck: 32, waist: 72, hip: 98 });
  assert.ok(f > 22 && f < 32, `navy F ${f}`);
  assert.equal(bfNavy({ sex: 'F', height: 165, neck: 32, waist: 72 }), null);
  assert.ok(bfRfm({ sex: 'M', height: 178, waist: 85 }) > 15);
});

test('TMB Mifflin e Katch', () => {
  assert.equal(bmr({ sex: 'M', kg: 80, height: 180, ageYears: 30 }), 1780);
  assert.equal(bmr({ sex: 'M', kg: 80, bf: 20 }), Math.round(370 + 21.6 * 64));
});

test('metas de macros fecham as calorias', () => {
  const t = macroTargets({ sex: 'M', kg: 80, height: 178, ageYears: 30, bf: null, activity: 'moderado', goal: 'cut' });
  const k = t.protein * 4 + t.carbs * 4 + t.fat * 9;
  assert.ok(Math.abs(k - t.kcal) < 15, `${k} vs ${t.kcal}`);
  assert.ok(t.kcal < t.tdee);
});

test('1RM e %RM', () => {
  assert.equal(e1rm(100, 1), 100);
  assert.equal(e1rm(100, 10), 133.3);
  assert.equal(e1rm(100, 8, 8), e1rm(100, 10));
  assert.equal(loadForPct(80, 100), 80);
});

test('busca ignora acentos', () => {
  assert.ok(searchFoods('feijao preto cozido')[0].name.startsWith('Feijão, preto'));
});

function sessionState() {
  const s = emptyState();
  const today = dateKey();
  s.profile = { name: 'T', sex: 'M', birthYear: 1990, height: 180, activity: 'moderado', goal: 'maintain', trainDays: 3, startWeight: 80, createdAt: Date.now() - 3 * 86400000 };
  const mk = (d, kg) => ({ id: d, date: d, name: 'A', startedAt: 1, finishedAt: 2, exercises: [{ exId: 'supino-reto', sets: [{ kg, reps: 8, done: true }, { kg, reps: 8, done: true }] }] });
  s.sessions = [mk(addDays(today, -2), 80), mk(addDays(today, -1), 85)];
  return { s, today };
}

test('PR detectado só quando supera o melhor anterior', () => {
  const { s } = sessionState();
  const prs = computePRs(s);
  assert.equal(prs.length, 1);
  assert.equal(prs[0].exId, 'supino-reto');
});

test('repetir a mesma marca não é PR de novo', () => {
  const { s, today } = sessionState();
  const at = (n, ...sets) => ({ id: `n${n}`, date: addDays(today, n), name: 'A', startedAt: 1, finishedAt: 2, exercises: [{ exId: 'rosca-direta', sets: sets.map(([kg, reps, rpe]) => ({ kg, reps, rpe, done: true })) }] });
  s.sessions = [at(-5, [45, 20]), at(-4, [50, 20, 9], [50, 20, 9], [50, 20, 8]), at(-3, [50, 20, 7]), at(-2, [50, 18, 6]), at(-1, [52, 20, 9], [55, 20, 9])];
  assert.deepEqual(computePRs(s).map((p) => p.sessionId), ['n-4', 'n-1']);
  assert.deepEqual(sessionPrFlags(s, s.sessions[1]), [[true, false, false]]);
  assert.deepEqual(sessionPrFlags(s, s.sessions[4]), [[true, true]]);
  assert.deepEqual(sessionPrFlags(s, s.sessions[0]), [[false]]);
  // mesmo exercício em dois blocos do treino: um PR só
  const two = structuredClone(s.sessions[1]); two.exercises.push(structuredClone(two.exercises[0]));
  assert.deepEqual(sessionPrFlags({ ...s, sessions: [s.sessions[0], two] }, two), [[true, false, false], [false, false, false]]);
  assert.equal(computePRs({ ...s, sessions: [s.sessions[0], two] }).length, 1);
});

test('volume semanal conta secundários pela metade', () => {
  const { s, today } = sessionState();
  const w = weeklySets(s, today);
  const inWeek = s.sessions.filter((x) => weekStart(x.date) === weekStart(today)).length;
  assert.equal(w.peito, 2 * inWeek);
  assert.equal(w.triceps, 1 * inWeek);
});

test('dupla progressão sugere subir carga ao bater o topo', () => {
  const last = { topKg: 60, sets: [{ kg: 60, reps: 12 }, { kg: 60, reps: 12 }] };
  assert.equal(suggestNext(last, '8-12').kg, 62.5);
  assert.equal(suggestNext({ topKg: 60, sets: [{ kg: 60, reps: 10 }] }, '8-12').kg, 60);
});

test('pontos derivados: treino conta e é estável', () => {
  const { s, today } = sessionState();
  const g = computeGame(s, today);
  assert.ok(g.totalXp >= 40);
  assert.equal(computeGame(structuredClone(s), today).totalXp, g.totalXp);
  assert.equal(g.streak, 2);
});

