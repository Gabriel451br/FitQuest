import { test } from 'node:test';
import assert from 'node:assert/strict';
import { VAR, LADDERS, CALI_RAW } from '../js/data/calisthenics.js';
import { BASE_EXERCISES } from '../js/data/exercises.js';
import { families, ladderSteps, testNext, chooseLevel, buildCaliTemplate, caliAdvance, caliSuggestion, stepFrom, repsFor, hasEq } from '../js/calisthenics.js';
import { suggestProgression } from '../js/programs.js';

const NO_BAR = ['moveis'];

test('todas as variações das escadas existem e estão no catálogo, sem duplicar ids', () => {
  for (const [f, l] of Object.entries(LADDERS)) {
    for (const id of l.steps) assert.ok(VAR[id], `${f}: ${id}`);
    for (const id of l.entry) assert.ok(l.steps.includes(id), `entry ${f}: ${id}`);
  }
  const ids = BASE_EXERCISES.map((e) => e.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const [id] of CALI_RAW) assert.ok(ids.includes(id), id);
});

test('sem barra fixa: nenhum exercício de barra no teste nem no programa', () => {
  assert.ok(!families(NO_BAR).includes('pullV'));
  assert.ok(families(NO_BAR).includes('pullH'));
  for (const days of [2, 3, 4]) for (const minutes of [20, 30, 45, 60]) for (const goal of ['hipertrofia', 'forca', 'resistencia']) {
    const t = buildCaliTemplate({ eq: NO_BAR, goal, days, minutes, bw: 80, levels: {} });
    assert.equal(t.blocks[0].workouts.length, days);
    for (const w of t.blocks[0].workouts) {
      assert.ok(w.exercises.length >= 4, `${days}d ${minutes}min ${w.name}`);
      for (const e of w.exercises) assert.ok(hasEq(VAR[e.exId], NO_BAR), `${e.exId} exige equipamento ausente`);
      assert.equal(new Set(w.exercises.map((e) => e.exId)).size, w.exercises.length);
    }
  }
});

test('só peso corporal também monta um programa completo', () => {
  const t = buildCaliTemplate({ eq: [], goal: 'hipertrofia', days: 3, minutes: 30, levels: {} });
  for (const w of t.blocks[0].workouts) for (const e of w.exercises) assert.ok(hasEq(VAR[e.exId], []), e.exId);
});

test('teste em escada: muitas reps sobe, poucas desce, e escolhe o nível', () => {
  const eq = NO_BAR;
  assert.equal(testNext('push', eq, 'hipertrofia', []), 'flexao');
  // 20 flexões → testa diamante; 9 na diamante → fica nela
  let r = [{ id: 'flexao', value: 20 }];
  assert.equal(testNext('push', eq, 'hipertrofia', r), 'flexao-diamante');
  r.push({ id: 'flexao-diamante', value: 9 });
  assert.equal(testNext('push', eq, 'hipertrofia', r), null);
  assert.equal(chooseLevel('push', eq, 'hipertrofia', r), 'flexao-diamante');
  // 2 flexões → testa de joelhos; 12 → nível = joelhos
  r = [{ id: 'flexao', value: 2 }];
  assert.equal(testNext('push', eq, 'hipertrofia', r), 'flexao-joelhos');
  r.push({ id: 'flexao-joelhos', value: 12 });
  assert.equal(chooseLevel('push', eq, 'hipertrofia', r), 'flexao-joelhos');
  // não consegue nenhuma em nada testado → um degrau abaixo do mais fácil
  r = [{ id: 'flexao', value: 0 }, { id: 'flexao-joelhos', value: 0 }, { id: 'flexao-inclinada', value: 0 }, { id: 'flexao-parede', value: 0 }];
  assert.equal(chooseLevel('push', eq, 'hipertrofia', r), 'flexao-parede');
  // no máximo 4 testes por padrão
  assert.equal(testNext('push', eq, 'hipertrofia', [1, 2, 3, 4].map(() => ({ id: 'flexao', value: 99 }))), null);
});

test('variações que exigem equipamento ausente são puladas na escada', () => {
  const steps = ladderSteps('push', []);
  assert.ok(!steps.includes('flexao-inclinada') && !steps.includes('flexao-declinada'));
  assert.equal(stepFrom('flexao-diamante', [], 1), 'flexao-arqueiro');
});

test('progressão cali: topo da faixa em todas → próxima variação; muito abaixo → volta', () => {
  const sets = (...r) => ({ sets: r.map((reps) => ({ kg: 0, reps, done: true })) });
  assert.deepEqual(caliAdvance('flexao', sets(12, 12, 12), '8-12', 3, NO_BAR)?.exId, 'flexao-diamante');
  assert.equal(caliAdvance('flexao', sets(12, 11, 10), '8-12', 3, NO_BAR), null);
  assert.equal(caliAdvance('flexao', sets(4, 3, 3), '8-12', 3, NO_BAR)?.exId, 'flexao-joelhos');
  // no topo da escada não sobe (vira mochila)
  assert.equal(caliAdvance('flexao-um-braco', sets(12, 12, 12), '8-12', 3, NO_BAR), null);
  const sug = caliSuggestion(sets(12, 12, 12), '8-12', { next: null, bw: 80 });
  assert.match(sug.text, /mochila/);
  assert.equal(suggestProgression('cali', sets(10, 9, 8), '8-12', { next: 'Flexão diamante' }).reps, 9);
});

test('troca entre isometria e reps ajusta a faixa', () => {
  assert.equal(repsFor('hipertrofia', 'parada-parede', 'pike-elevada', '8-12'), '30-45s');
  assert.equal(repsFor('hipertrofia', 'hspu-negativa', 'parada-parede', '30-45s'), '8-12');
  assert.equal(repsFor('hipertrofia', 'flexao-diamante', 'flexao', '8-12'), '8-12');
});

test('treinos curtos usam supersets e o programa tem deload + reteste na semana 8', () => {
  const t = buildCaliTemplate({ eq: NO_BAR, goal: 'hipertrofia', days: 3, minutes: 20, levels: {} });
  assert.ok(t.blocks[0].workouts[0].exercises.some((e) => e.superset === 'S1'));
  const w8 = t.blocks[0].weekPlan.find((x) => x.from === 8);
  assert.ok(w8.deload && w8.test);
  assert.ok(t.blocks[0].workouts.every((w) => w.exercises.every((e) => e.prog === 'cali')));
});
