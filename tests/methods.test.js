import { test } from 'node:test';
import assert from 'node:assert/strict';
import { METHODS } from '../js/data/methods.js';
import { BASE_EXERCISES } from '../js/data/exercises.js';
import { GEN_META, SPLITS, LANDMARKS, EQUIP_PRESETS, FOCUS_LIFTS } from '../js/data/gendb.js';
import { methodCfg, methodDays, buildPlan, toTemplate, available, planVolume, defaultCfg, weekPlan, fitToTime, itemSummary } from '../js/generator.js';
import { prescribe } from '../js/periodization.js';

const EX = Object.fromEntries(BASE_EXERCISES.map((e) => [e.id, e]));
const each = (fn) => { for (const k of Object.keys(METHODS)) for (const days of methodDays(k)) fn(k, days, methodCfg(k, { days })); };

test('métodos: todos os exercícios existem e têm metadados', () => {
  for (const [k, M] of Object.entries(METHODS)) for (const plan of Object.values(M.plans)) for (const d of plan) for (const it of d.items) for (const id of it.ids) {
    assert.ok(EX[id], `${k}: ${id} fora do catálogo`);
    assert.ok(GEN_META[id], `${k}: ${id} sem metadados`);
  }
  for (const M of Object.values(METHODS)) for (const l of M.lifts) assert.ok(EX[l], l);
});

test('métodos: academia completa não troca nada, sem repetir no dia, com a agenda certa', () => {
  each((k, days, cfg) => {
    const p = buildPlan(cfg);
    assert.equal(p.days.length, days, k);
    assert.equal(cfg.weekdays.length, days, k);
    assert.ok(!p.warnings.some((w) => /equipamento/.test(w)), `${k}: ${p.warnings}`);
    for (const d of p.days) {
      const ids = d.exercises.map((e) => e.exId);
      assert.equal(new Set(ids).size, ids.length, `${k} ${d.code}: repetido ${ids}`);
      assert.equal(d.exercises.length, METHODS[k].plans[days][p.days.indexOf(d)].items.length, `${k} ${d.code}`);
    }
    const max = Math.max(...p.minutes);
    assert.ok(max <= 115, `${k} ${days}d: ${p.minutes}`);
    const t = toTemplate(cfg, p.days);
    assert.equal(t.schedule.filter((x) => x !== 'off').length, days);
    assert.equal(t.blocks[0].weekPlan.at(-1).to, cfg.weeks, `${k}: semanas`);
    assert.ok(!JSON.stringify(t).includes('undefined'));
  });
});

test('métodos: em casa usam só o que existe', () => {
  const equip = [...EQUIP_PRESETS.casa];
  each((k, days) => {
    const p = buildPlan(methodCfg(k, { days, equip }));
    for (const d of p.days) for (const e of d.exercises) { assert.ok(available(e.exId, equip), `${k}: ${e.exId}`); assert.ok(!e.wk && e.prog !== 'w531' && e.prog !== 'jugg', `${k}: ${e.exId} em %RM sem barra`); }
  });
});

test('métodos: semanas escritas têm o tamanho do ciclo e cargas plausíveis', () => {
  each((k, days, cfg) => {
    for (const d of buildPlan(cfg).days) for (const e of d.exercises) {
      assert.ok(itemSummary(e, 'rpe').length > 2);
      if (!e.wk) continue;
      assert.equal(cfg.weeks % e.wk.length === 0 || e.wk.length === 1, true, `${k} ${e.exId}: ${e.wk.length} semanas`);
      for (let week = 1; week <= cfg.weeks; week++) for (const g of prescribe(e, { week, oneRm: 100 }).groups) assert.ok(g.pct >= 40 && g.pct <= 106, `${k} ${e.exId} S${week}: ${g.pct}`);
    }
  });
});

test('ciclo russo de agachamento: 6×6 com 80% na semana 3 e 105% no fim, sem somar 2,5% por semana', () => {
  const p = buildPlan(methodCfg('russosq'));
  const sq = (i) => p.days[i].exercises.find((e) => e.exId === 'agachamento');
  assert.deepEqual(prescribe(sq(1), { week: 3 }).groups.map((g) => [g.sets, g.reps, g.pct]), [[6, '6', 80]]);
  assert.deepEqual(prescribe(sq(2), { week: 6 }).groups.map((g) => [g.sets, g.reps, g.pct]), [[1, '1', 105]]);
});

test('Juggernaut automático: ondas de 10, 8, 5 e 3', () => {
  const it = { exId: 'agachamento', prog: 'jugg', wave: 'auto' };
  assert.deepEqual([1, 5, 9, 13].map((week) => prescribe(it, { week, oneRm: 100 }).groups[0].reps), ['10', '8', '5', '3']);
});

test('prioridades mexem nos acessórios e preservam os principais', () => {
  const base = buildPlan(methodCfg('phat'));
  const mains = (p) => p.days.flatMap((d) => d.exercises.filter((e) => e.role === 'main' || e.role === 'var').map((e) => e.exId)).join();
  const foco = buildPlan(methodCfg('phat', { bodyFocus: ['panturrilha', 'biceps'] }));
  assert.ok(foco.volume.biceps > base.volume.biceps + 1, `${base.volume.biceps} → ${foco.volume.biceps}`);
  assert.ok(foco.volume.biceps <= LANDMARKS.biceps.mrv + 1);
  assert.equal(mains(foco), mains(base));
  const cfg = methodCfg('phat');
  cfg.prio = { ...cfg.prio, panturrilha: 'off' };
  assert.equal(buildPlan(cfg).volume.panturrilha, 0);
  const less = { ...methodCfg('phat'), sets: { biceps: 6 } };
  // o que sobra é o volume indireto das costas, que não se corta por aqui
  assert.ok(buildPlan(less).volume.biceps <= base.volume.costas / 2 + 3, `${buildPlan(less).volume.biceps}`);
});

test('método cabe no tempo pedido quando ajustado', () => {
  const cfg = { ...methodCfg('pplul'), minutes: 45 };
  assert.ok(Math.max(...buildPlan({ ...cfg, sets: fitToTime(cfg) }).minutes) < Math.max(...buildPlan(cfg).minutes));
});

test('divisões novas geram planos completos', () => {
  for (const [k, sp] of Object.entries(SPLITS)) {
    assert.equal(sp.d.length, sp.days, k);
    const p = buildPlan({ ...defaultCfg('hipertrofia', { days: sp.days }), split: k });
    for (const d of p.days) assert.ok(d.exercises.length >= 3, `${k} ${d.code}: ${d.exercises.length}`);
    for (const m of ['peito', 'costas', 'quadriceps', 'posterior']) assert.ok(planVolume(p.days)[m] >= LANDMARKS[m].mev - 2, `${k}: ${m} ${planVolume(p.days)[m]}`);
  }
  assert.ok(FOCUS_LIFTS.agachamento && weekPlan(methodCfg('w531')).filter((w) => w.deload).length === 3);
});
