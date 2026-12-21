import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MICROS, PHASES, FOCUS, DIETS, MACRO_GOALS, buildMacro, macroWeeks, macroWeek, macroStatus, nextChange, sessionMods, dietMismatch, weekPlanFromMicros, microsFor, totalWeeks, endDate, weeksUntil, defaultStart, valenceCounts, newMeso } from '../js/macro.js';
import { defaultCfg, toTemplate, buildPlan } from '../js/generator.js';
import { GOALS as DIET_GOALS } from '../js/calc.js';
import { weekGuide } from '../js/programs.js';

const START = '2026-12-21'; // segunda-feira

test('todos os objetivos geram planos válidos para várias durações', () => {
  for (const goal of Object.keys(MACRO_GOALS)) for (const weeks of [8, 12, 16, 20, 24, 36, 52]) {
    const m = buildMacro({ goal, weeks, start: START });
    assert.equal(totalWeeks(m), weeks, `${goal} ${weeks}`);
    for (const ms of m.mesos) {
      assert.ok(PHASES[ms.phase] && FOCUS[ms.focus], `${goal} ${ms.code}`);
      assert.ok(ms.micros.length >= 1 && ms.micros.length <= 8, `${goal} ${weeks} ${ms.code}: ${ms.micros.length} semanas`);
      for (const k of ms.micros) assert.ok(MICROS[k], k);
      if (ms.diet) assert.ok(DIETS[ms.diet] && DIET_GOALS[ms.diet], 'fase da dieta usa as metas do nutricionista');
    }
    assert.equal(new Set(m.mesos.map((x) => x.code)).size, m.mesos.length, 'códigos únicos');
  }
});

test('modelo da planilha (hipertrofia 20 semanas): força básica → hipertrofia (bulking) → definição (cutting)', () => {
  const m = buildMacro({ goal: 'hipertrofia', weeks: 20, start: START });
  assert.deepEqual(m.mesos.map((x) => [x.phase, x.focus, x.diet, x.micros.length]), [
    ['basica', 'forca', 'bulk', 4], ['especifica', 'hipertrofia', 'bulk', 8], ['especifica', 'definicao', 'cut', 8],
  ]);
  const ws = macroWeeks(m);
  assert.equal(ws[0].period, 'preparatorio');
  assert.equal(ws[3].objective, 'Deload');
  assert.ok(ws.filter((w) => w.micro === 'CHO').length >= 2, 'tem semanas de choque');
  assert.equal(ws[19].start, '2027-05-03');
  assert.equal(endDate(m), '2027-05-09');
});

test('com data de prova: termina na semana da prova com polimento antes', () => {
  const m = buildMacro({ goal: 'forca', start: START, event: { name: 'Meet', date: '2027-04-10' } });
  assert.equal(totalWeeks(m), weeksUntil(START, '2027-04-10'));
  const ws = macroWeeks(m);
  assert.equal(ws.at(-1).micro, 'COMP');
  assert.equal(ws.at(-2).micro, 'POL');
  assert.ok(ws.at(-1).start <= '2027-04-10' && '2027-04-10' <= endDate(m));
  const sp = buildMacro({ goal: 'esporte', sport: 'luta', start: START, event: { date: '2027-05-15' } });
  assert.equal(macroWeeks(sp).at(-1).micro, 'COMP');
  assert.ok(sp.mesos.every((x) => x.targets.sport === 3), 'metas do esporte');
});

test('microciclos: carga termina em recuperação; pico termina em prova', () => {
  for (let n = 2; n <= 8; n++) {
    assert.ok(MICROS[microsFor(n, 'load').at(-1)].deload, `load ${n}`);
    assert.ok(MICROS[microsFor(n, 'steady').at(-1)].deload, `steady ${n}`);
    assert.equal(microsFor(n, 'peak').at(-1), 'COMP');
    assert.ok(!microsFor(n, 'steady').includes('CHO'));
  }
  assert.ok(microsFor(6, 'load').filter((x) => x === 'CHO').length === 2);
});

test('semana atual, situação e próxima mudança', () => {
  const m = buildMacro({ goal: 'hipertrofia', weeks: 20, start: START });
  assert.equal(macroStatus(m, '2026-12-20'), 'before');
  assert.equal(macroWeek(m, '2026-12-20'), null);
  assert.equal(macroStatus(m, '2027-01-01'), 'running');
  const w = macroWeek(m, '2027-01-01'); // sexta da 2ª semana
  assert.equal(w.n, 2);
  assert.equal(w.meso.code, 'FOR1');
  const nx = nextChange(m, '2027-01-01');
  assert.equal(nx.meso.code, 'HIP1');
  assert.equal(nx.inWeeks, 3);
  assert.equal(macroStatus(m, '2027-05-10'), 'done');
  assert.equal(nextChange(m, '2027-05-05'), null);
  assert.ok(['2026-12-21', '2026-12-28'].includes(defaultStart('2026-12-23')));
  assert.equal(defaultStart('2026-12-25'), '2026-12-28');
});

test('ajustes da sessão pela semana: choque, deload, polimento, prova', () => {
  const m = buildMacro({ goal: 'forca', weeks: 16, start: START });
  const ws = macroWeeks(m);
  const at = (k) => ws.find((w) => w.micro === k).start;
  assert.equal(sessionMods(m, at('CHO')).shock, true);
  assert.equal(sessionMods(m, at('REG')).deload, true);
  assert.equal(sessionMods(m, at('EST')).deload, true);
  assert.equal(sessionMods(m, at('POL')).taper, true);
  assert.equal(sessionMods(m, at('COMP')).test, true);
  const mods = sessionMods(m, at('ORD'));
  assert.ok(!mods.deload && !mods.shock && !mods.taper);
  assert.equal(sessionMods(m, '2026-01-01'), null);
});

test('fase da dieta x meta do nutricionista', () => {
  const m = buildMacro({ goal: 'hipertrofia', weeks: 20, start: START });
  assert.deepEqual(dietMismatch(m, 'maintain', START), { want: 'bulk', have: 'maintain' });
  assert.equal(dietMismatch(m, 'bulk', START), null);
  assert.deepEqual(dietMismatch(m, 'bulk', '2027-03-15'), { want: 'cut', have: 'bulk' });
  const noDiet = buildMacro({ goal: 'hipertrofia', weeks: 20, start: START, diet: false });
  assert.equal(dietMismatch(noDiet, 'maintain', START), null);
});

test('treino do mesociclo: semanas do programa seguem os microciclos', () => {
  const micros = ['ORD', 'ORD', 'CHO', 'REG'];
  const wp = weekPlanFromMicros(micros);
  assert.equal(weekGuide({ weekPlan: wp }, 1).deload, false);
  assert.equal(weekGuide({ weekPlan: wp }, 3).rpe, '9');
  assert.equal(weekGuide({ weekPlan: wp }, 4).deload, true);
  const cfg = defaultCfg('hipertrofia', { days: 3, micros, mesoCode: 'HIP1', weeks: 4, deload: true });
  const t = toTemplate(cfg, buildPlan(cfg).days);
  assert.deepEqual(t.blocks[0].weekPlan, wp);
  assert.ok(t.rules.some((r) => r.includes('HIP1')));
});

test('contagem de sessões por valência e mesociclo novo', () => {
  assert.deepEqual(valenceCounts([{ type: 'strength' }, {}, { type: 'run' }, { type: 'bike' }, { type: 'sport' }, { type: 'other' }]), { strength: 2, cardio: 2, sport: 1, mobility: 1 });
  const m = buildMacro({ goal: 'hipertrofia', weeks: 12, start: START });
  const n = newMeso(m);
  assert.equal(n.focus, m.mesos.at(-1).focus);
  assert.ok(!m.mesos.some((x) => x.code === n.code));
});
