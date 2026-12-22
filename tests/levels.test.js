import { test } from 'node:test';
import assert from 'node:assert/strict';
import { athleteLevel, LEVELS, levelByName, startContract, contractStatus } from '../js/levels.js';
import { computeGame } from '../js/game.js';
import { emptyState } from '../js/selectors.js';
import { addDays, dateKey, weekStart } from '../js/util.js';

const today = dateKey();
const full = (v) => Object.fromEntries(['forca', 'forma', 'medidas', 'nutricao', 'constancia'].map((k) => [k, { score: v, weeks: v * 2, hint: '' }]));
const lifter = (kg, weeks, { days = 3, reps = 5 } = {}) => {
  const s = emptyState();
  s.profile = { name: 'T', sex: 'M', birthYear: 1994, height: 178, activity: 'moderado', goal: 'maintain', trainDays: 3, startWeight: 80, createdAt: Date.now() - weeks * 7 * 864e5 };
  s.weights = [{ date: addDays(today, -weeks * 7), kg: 80 }];
  const ws0 = weekStart(today);
  for (let w = weeks; w >= 1; w--) for (let d = 0; d < days; d++) {
    const date = addDays(ws0, -7 * w + d * 2);
    s.sessions.push({ id: `${w}-${d}`, date, name: 'A', startedAt: 1, finishedAt: 2, exercises: ['agachamento', 'supino-reto', 'levantamento-terra'].map((exId, i) => ({ exId, sets: [{ kg: kg[i], reps, done: true }] })) });
  }
  return s;
};

test('requisitos e pontos crescem de nível em nível', () => {
  for (let i = 1; i < LEVELS.length; i++) {
    assert.ok(LEVELS[i].points > LEVELS[i - 1].points);
    for (const [k, v] of Object.entries(LEVELS[i - 1].req)) assert.ok(LEVELS[i].req[k] >= v, `${LEVELS[i].name} ${k}`);
  }
});

test('só pontos ou só resultado não sobem de nível', () => {
  assert.equal(athleteLevel(999999, full(0)).level, 1);
  assert.equal(athleteLevel(0, full(5)).level, 1);
  assert.equal(athleteLevel(999999, full(5)).name, 'Lenda');
  const L = athleteLevel(999999, { ...full(5), forca: { score: 1.5, hint: '' } });
  assert.equal(L.name, 'Competidor');
  assert.deepEqual(L.reqs.filter((r) => !r.ok).map((r) => r.key), ['forca']);
});

test('nível alcançado não cai', () => {
  assert.equal(athleteLevel(0, full(0), 5).name, 'Gladiador');
  assert.equal(levelByName('Faixa Azul'), null);
  assert.equal(levelByName('Titânio').level, 4);
  assert.equal(levelByName('Campeã').level, 7);
  assert.equal(athleteLevel(0, full(0), 7, 'F').name, 'Campeã');
});

test('disciplina sem força para no nível baixo; força muda o teto', () => {
  const weak = computeGame(lifter([40, 30, 50], 30), today);
  assert.equal(weak.pillars.constancia.score, 5);
  assert.ok(weak.totalXp > 2500);
  assert.equal(weak.level.name, 'Desafiante');
  const strong = computeGame(lifter([140, 100, 170], 30), today);
  assert.equal(strong.level.name, 'Competidor');
  assert.ok(strong.level.reqs.some((r) => r.key === 'forma' && !r.ok));
});

test('1RM digitado à mão não conta para a força', () => {
  const s = lifter([40, 30, 50], 4);
  const a = computeGame(s, today).pillars.forca.score;
  s.exerciseSettings = { agachamento: { oneRm: 300 } };
  assert.equal(computeGame(structuredClone(s), today).pillars.forca.score, a);
});

test('vários treinos no mesmo dia pontuam uma vez', () => {
  const s = lifter([40, 30, 50], 4);
  const a = computeGame(s, today).totalXp;
  const b = structuredClone(s);
  b.sessions.push({ ...b.sessions.at(-1), id: 'x' });
  assert.equal(computeGame(b, today).totalXp, a);
});

test('semana de dieta exige registro, calorias e proteína', () => {
  const s = lifter([40, 30, 50], 4);
  s.manualTargets = { kcal: 2000, protein: 150, carbs: 200, fat: 66, water: 3000 };
  const ws = addDays(weekStart(today), -14);
  const inl = (kcal, p) => ({ water: 0, meals: { almoco: [{ id: 'a', inl: { name: 'x', kcal, p, c: 0, f: 0 } }] } });
  for (let i = 0; i < 5; i++) s.diary[addDays(ws, i)] = inl(2050, 150);
  assert.equal(computeGame(structuredClone(s), today).weeks[ws].dietOk, true);
  const lowP = structuredClone(s); for (let i = 0; i < 5; i++) lowP.diary[addDays(ws, i)] = inl(2050, 90);
  assert.equal(computeGame(lowP, today).weeks[ws].dietOk, false);
  const few = structuredClone(s); delete few.diary[ws];
  assert.equal(computeGame(few, today).weeks[ws].dietOk, false);
});

test('desafio de força parte do 1RM atual e só conta depois de assinado', () => {
  const s = lifter([100, 80, 120], 6);
  const c = startContract(s, 'forca', today, 'agachamento');
  assert.ok(c.target > c.base * 1.049);
  const g = { days: {}, weeks: {} };
  assert.equal(contractStatus(s, c, g, today).met, false);
  assert.equal(contractStatus(s, c, g, today).pct, 0);
  const later = addDays(today, 14);
  s.sessions.push({ id: 'n', date: later, startedAt: 1, finishedAt: 2, exercises: [{ exId: 'agachamento', sets: [{ kg: 110, reps: 5, done: true }] }] });
  assert.equal(contractStatus(s, c, g, later).met, true);
  assert.equal(startContract(s, 'cintura', today), null);
});
