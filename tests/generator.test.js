import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BASE_EXERCISES } from '../js/data/exercises.js';
import { GEN_META, LANDMARKS, MUSCLE_ORDER, EQUIP_PRESETS } from '../js/data/gendb.js';
import { defaultCfg, buildPlan, fitToTime, toTemplate, available, volumeZone, alternatives } from '../js/generator.js';
import { expandSets } from '../js/setplan.js';
import { isWarmup } from '../js/training.js';

const IDS = new Set(BASE_EXERCISES.map((e) => e.id));
const all = (p) => p.days.flatMap((d) => d.exercises);
const SCENARIOS = [
  ['hipertrofia', 2], ['hipertrofia', 3], ['hipertrofia', 4], ['hipertrofia', 5], ['hipertrofia', 6],
  ['forca', 3], ['forca', 4], ['powerbuilding', 4], ['especifico', 3], ['resistencia', 2],
];

test('metadados do montador apontam para exercícios do catálogo', () => {
  for (const id of Object.keys(GEN_META)) assert.ok(IDS.has(id), id);
});

test('planos usam só exercícios existentes, sem repetir no dia e com no máx. 5 séries de trabalho', () => {
  for (const [g, d] of SCENARIOS) {
    const p = buildPlan(defaultCfg(g, { days: d }));
    assert.equal(p.days.length, d, `${g} ${d}`);
    for (const day of p.days) {
      const ids = day.exercises.map((e) => e.exId);
      assert.equal(new Set(ids).size, ids.length, `${g} ${d} ${day.code}: exercício repetido`);
      for (const e of day.exercises) {
        assert.ok(IDS.has(e.exId), e.exId);
        if (!e.groups) assert.ok(e.sets >= 1 && e.sets <= 5, `${e.exId}: ${e.sets} séries`);
      }
    }
  }
});

test('equipamento em casa (halteres + peso do corpo) é respeitado', () => {
  const equip = [...EQUIP_PRESETS.casa];
  for (const g of ['hipertrofia', 'resistencia']) {
    const p = buildPlan(defaultCfg(g, { days: 3, equip }));
    for (const e of all(p)) assert.ok(available(e.exId, equip), `${g}: ${e.exId}`);
  }
  for (const id of alternatives('supino-reto', equip)) assert.ok(available(id, equip), id);
});

test('volume semanal fica perto da meta de cada grupo e nunca acima do máximo recuperável', () => {
  const p = buildPlan(defaultCfg('hipertrofia', { days: 4 }));
  for (const m of MUSCLE_ORDER) {
    const t = p.targets[m];
    if (!t) continue;
    assert.ok(p.volume[m] >= Math.min(t, LANDMARKS[m].mev) - 1, `${m}: ${p.volume[m]} de ${t}`);
    assert.ok(p.volume[m] <= LANDMARKS[m].mrv, `${m}: ${p.volume[m]} > MRV`);
  }
  assert.equal(volumeZone('peito', 0), 'off');
  assert.equal(volumeZone('peito', LANDMARKS.peito.mrv + 1), 'excesso');
});

test('grupo desligado não recebe trabalho direto', () => {
  const cfg = defaultCfg('hipertrofia', { days: 4 });
  cfg.prio = { ...cfg.prio, panturrilha: 'off' };
  const p = buildPlan(cfg);
  assert.ok(!all(p).some((e) => BASE_EXERCISES.find((x) => x.id === e.exId).primary === 'panturrilha'));
});

test('força: cada levantamento foco aparece pesado e variante, sem agachamento e terra pesados no mesmo dia', () => {
  const cfg = defaultCfg('forca', { days: 4 });
  const p = buildPlan(cfg);
  for (const lift of cfg.focusLifts) assert.ok(all(p).some((e) => e.exId === lift && e.role === 'main'), lift);
  assert.ok(all(p).some((e) => e.role === 'var'), 'variante');
  for (const d of p.days) {
    const heavy = d.exercises.filter((e) => e.role === 'main').map((e) => e.exId);
    assert.ok(!(heavy.includes('agachamento') && heavy.includes('levantamento-terra')), d.code);
  }
});

test('ajustar ao tempo reduz a duração do treino mais longo', () => {
  const cfg = defaultCfg('hipertrofia', { days: 3, minutes: 45 });
  const before = Math.max(...buildPlan(cfg).minutes);
  const after = Math.max(...buildPlan({ ...cfg, sets: fitToTime(cfg) }).minutes);
  assert.ok(after < before, `${before} → ${after}`);
});

test('técnicas: no máx. uma técnica de intensidade por músculo em cada dia', () => {
  const cfg = defaultCfg('hipertrofia', { days: 3, techOn: true, techs: ['drop', 'restpause', 'myo'] });
  cfg.prio = { ...cfg.prio, panturrilha: 'foco', biceps: 'foco' };
  const p = buildPlan(cfg);
  assert.ok(all(p).some((e) => e.tech));
  for (const d of p.days) {
    const mus = d.exercises.filter((e) => ['drop', 'restpause', 'myo'].includes(e.tech)).map((e) => BASE_EXERCISES.find((x) => x.id === e.exId).primary);
    assert.equal(new Set(mus).size, mus.length, `${d.code}: ${mus}`);
  }
});

test('modelo do programa: semanas com deload e agenda pelos dias escolhidos', () => {
  const cfg = defaultCfg('hipertrofia', { days: 3 });
  const p = buildPlan(cfg);
  const t = toTemplate(cfg, p.days);
  const wp = t.blocks[0].weekPlan;
  assert.equal(wp.at(-1).deload, true);
  assert.equal(wp.at(-1).from, cfg.weeks);
  assert.equal(t.schedule.filter((x) => x !== 'off').length, 3);
  assert.equal(t.blocks[0].workouts.length, 3);
  const noDeload = toTemplate({ ...cfg, deload: false }, p.days).blocks[0].weekPlan;
  assert.ok(!noDeload.some((w) => w.deload));
});

test('séries da sessão: aquecimento e feeder antes do trabalho, com cargas proporcionais', () => {
  const s = expandSets({ reps: '6-10', warm: 2, feed: 2 }, null, { n: 3, workKg: 100 });
  assert.deepEqual(s.map((x) => x.kind), ['warmup', 'warmup', 'feeder', 'feeder', 'work', 'work', 'work']);
  assert.deepEqual(s.slice(0, 4).map((x) => x.kg), [50, 70, 80, 90]);
  assert.ok(isWarmup(s[2]), 'feeder não conta como série de trabalho');
  const top = expandSets({ reps: '3-5', prog: 'topset' }, null, { n: 3 });
  assert.deepEqual(top.map((x) => x.kind), ['top', 'backoff', 'backoff']);
});

test('séries da sessão: técnicas avançadas e deload', () => {
  const kinds = (tech, o = {}) => expandSets({ reps: '8-12', tech }, null, { n: 3, workKg: 50, ...o }).map((x) => x.kind);
  assert.deepEqual(kinds('drop'), ['work', 'work', 'work', 'drop']);
  assert.equal(expandSets({ reps: '8-12', tech: 'drop' }, null, { n: 3, workKg: 50 }).at(-1).kg, 40);
  assert.deepEqual(kinds('restpause'), ['work', 'work', 'work', 'restpause', 'restpause']);
  assert.deepEqual(kinds('falha'), ['work', 'work', 'failure']);
  assert.deepEqual(kinds('myo'), ['work', 'myo', 'myo', 'myo']);
  assert.deepEqual(kinds('drop', { deload: true }), ['work', 'work', 'work']);
  const pyr = expandSets({ reps: '8-12', tech: 'piramide' }, null, { n: 3 });
  assert.deepEqual(pyr.map((x) => x.tReps), ['12', '10', '8']);
  const dl = expandSets({ reps: '5', warm: 3, feed: 2 }, null, { n: 3, deload: true });
  assert.deepEqual(dl.map((x) => x.kind), ['warmup', 'work', 'work', 'work']);
});
