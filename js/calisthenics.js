// Calistenia: teste de nível em escada, escolha da variação por padrão de movimento e
// montagem do programa conforme equipamentos, objetivo, dias e tempo. Puro (sem DOM).
//
// Teste: começa numa variação de referência (ex.: flexão). Passou do limite → testa a mais
// difícil; ficou abaixo do mínimo → testa a mais fácil. O nível é a variação mais difícil em
// que você fez reps suficientes para o objetivo.
// Progressão no treino ('cali'): bateu o topo da faixa em todas as séries → a próxima sessão
// já vem com a variação seguinte da escada; ficou muito abaixo → volta um degrau.
import { VAR, LADDERS, TEST_ORDER, CALI_GOALS } from './data/calisthenics.js';
import { parseRepRange } from './training.js';

export const hasEq = (v, eq = []) => !!v && (!v.eq.length || v.eq.some((e) => eq.includes(e))) && (v.needs ?? []).every((e) => eq.includes(e));
export const ladderSteps = (fam, eq) => (LADDERS[fam]?.steps ?? []).filter((id) => hasEq(VAR[id], eq));
export const familyOf = (exId) => Object.keys(LADDERS).find((f) => LADDERS[f].steps.includes(exId)) ?? null;

// Padrões que fazem sentido com esse equipamento (barra fixa só com barra; mergulho com cadeira ou paralelas).
export function families(eq) {
  return TEST_ORDER.filter((f) => {
    if (f === 'pullV') return eq.includes('barra');
    return ladderSteps(f, eq).length > 0;
  });
}

export function entryStep(fam, eq) {
  const steps = ladderSteps(fam, eq);
  return LADDERS[fam].entry.find((id) => steps.includes(id)) ?? steps[Math.min(1, steps.length - 1)] ?? null;
}

const goalOf = (goal) => CALI_GOALS[goal] ?? CALI_GOALS.hipertrofia;

// Limites do teste para uma variação: acima de `pass` testa a mais difícil; abaixo de `accept`
// a variação é difícil demais para treinar nesse objetivo.
export function thresholds(goal, exId) {
  const g = goalOf(goal);
  const v = VAR[exId];
  const fam = familyOf(exId);
  const bonus = LADDERS[fam]?.passBonus ?? 0;
  if (v?.iso) return { pass: g.iso[1] + 15, accept: g.iso[0], unit: 's' };
  return { pass: g.reps[1] + 3 + bonus, accept: Math.max(3, g.reps[0] - 2), unit: 'reps' };
}

const MAX_TESTS = 4;

// Próxima variação a testar (ou null se o teste desse padrão acabou).
export function testNext(fam, eq, goal, results = []) {
  const steps = ladderSteps(fam, eq);
  if (!steps.length) return null;
  if (!results.length) return entryStep(fam, eq);
  if (results.length >= MAX_TESTS) return null;
  const last = results[results.length - 1];
  const i = steps.indexOf(last.id);
  const tested = new Set(results.map((r) => r.id));
  const { pass, accept } = thresholds(goal, last.id);
  if (last.value >= pass && i + 1 < steps.length && !tested.has(steps[i + 1])) return steps[i + 1];
  if (last.value < accept && i > 0 && !tested.has(steps[i - 1])) return steps[i - 1];
  return null;
}

// Variação de treino a partir dos resultados do teste.
export function chooseLevel(fam, eq, goal, results = []) {
  const steps = ladderSteps(fam, eq);
  if (!steps.length) return null;
  const valid = results.filter((r) => steps.includes(r.id));
  if (!valid.length) {
    // sem teste: um degrau abaixo da referência (mais seguro para começar)
    const e = steps.indexOf(entryStep(fam, eq));
    return steps[Math.max(0, e - 1)];
  }
  const ok = valid.filter((r) => r.value >= thresholds(goal, r.id).accept).sort((a, b) => steps.indexOf(b.id) - steps.indexOf(a.id));
  if (ok.length) return ok[0].id;
  const easiest = Math.min(...valid.map((r) => steps.indexOf(r.id)));
  return steps[Math.max(0, easiest - 1)];
}

export function stepFrom(exId, eq, delta) {
  const fam = familyOf(exId);
  if (!fam) return null;
  const steps = ladderSteps(fam, eq);
  const i = steps.indexOf(exId);
  if (i < 0) return null;
  return steps[i + delta] ?? null;
}

// Carga aproximada da variação em kg (só informativo).
export const approxLoad = (exId, bw) => (VAR[exId]?.l && bw ? Math.round(VAR[exId].l * bw) : null);

// --- Montagem do programa -------------------------------------------------------------------

const SLOT_ORDER = {
  A: ['push', 'pull', 'squat', 'hinge', 'core', 'dip', 'calf', 'arms'],
  B: ['pushV', 'pull2', 'squat', 'hinge', 'core', 'push', 'calf', 'arms'],
  C: ['dip', 'pull', 'squat', 'hinge', 'pushV', 'core', 'calf', 'arms'],
  UA: ['push', 'pull', 'pushV', 'pull2', 'dip', 'arms', 'core'],
  LA: ['squat', 'hinge', 'calf', 'core', 'squat2', 'hinge2'],
  UB: ['pushV', 'pull', 'dip', 'pull2', 'push', 'arms', 'core'],
  LB: ['squat', 'hinge', 'core', 'calf', 'hinge2', 'squat2'],
};
const SPLITS = {
  2: [['A', 'Corpo todo A'], ['B', 'Corpo todo B']],
  3: [['A', 'Corpo todo A'], ['B', 'Corpo todo B'], ['C', 'Corpo todo C']],
  4: [['UA', 'Superior A'], ['LA', 'Inferior A'], ['UB', 'Superior B'], ['LB', 'Inferior B']],
};
const SECTION = { push: 'Empurrar', pushV: 'Empurrar', dip: 'Empurrar', pull: 'Puxar', pull2: 'Puxar', squat: 'Pernas', squat2: 'Pernas', hinge: 'Pernas', hinge2: 'Pernas', calf: 'Pernas', core: 'Core', arms: 'Braços' };

export const exercisesPerSession = (minutes) => (minutes <= 20 ? 4 : minutes <= 30 ? 5 : minutes <= 45 ? 6 : 7);

// Resolve um "slot" no exercício concreto, conforme níveis e equipamento.
function resolveSlot(slot, { eq, goal, levels }) {
  const lv = (f) => levels[f] ?? chooseLevel(f, eq, goal, []);
  switch (slot) {
    case 'pull': return eq.includes('barra') ? lv('pullV') : lv('pullH');
    case 'pull2': {
      if (eq.includes('barra') && ladderSteps('pullH', eq).length > 1) return lv('pullH');
      if (eq.includes('mochila')) return 'remada-mochila';
      if (eq.includes('elastico')) return 'remada-elastico';
      const main = lv('pullH');
      return main === 'ytw' ? null : 'ytw';
    }
    case 'squat2': return stepFrom(lv('squat'), eq, -1);
    case 'hinge2': return stepFrom(lv('hinge'), eq, -1);
    case 'calf': {
      const steps = ladderSteps('squat', eq);
      const strong = steps.indexOf(lv('squat')) >= steps.indexOf('afundo-pc');
      return strong ? 'panturrilha-unilateral' : 'panturrilha-degrau';
    }
    case 'arms': {
      if (goal !== 'hipertrofia') return null;
      if (eq.includes('mochila')) return 'rosca-mochila';
      if (eq.includes('elastico')) return 'rosca-elastico';
      if (eq.includes('barra')) return 'barra-supinada';
      return eq.includes('moveis') ? 'triceps-mesa' : 'flexao-diamante';
    }
    case 'dip': return families(eq).includes('dip') ? lv('dip') : lv('push');
    default: return families(eq).includes(slot) || slot === 'push' || slot === 'squat' || slot === 'hinge' || slot === 'core' ? lv(slot) : null;
  }
}

const repsText = (goal, exId, slot) => {
  const g = goalOf(goal);
  if (VAR[exId]?.iso) return `${g.iso[0]}-${g.iso[1]}s`;
  if (slot === 'calf' || slot === 'core' || slot === 'squat2' || slot === 'hinge2') return `${Math.max(g.reps[0], 10)}-${Math.max(g.reps[1], 15)}`;
  return `${g.reps[0]}-${g.reps[1]}`;
};

const WEEK_PLAN = (goal) => [
  { from: 1, to: 1, rpe: '7', text: 'Adaptação: reps limpas, 2–3 na reserva. Aprenda cada variação.' },
  { from: 2, to: 3, rpe: '8', text: '+1 rep por série até o topo da faixa. Bateu o topo em todas → o app sobe a variação na próxima.' },
  { from: 4, to: 6, rpe: goal === 'resistencia' ? '8' : '8-9', text: 'Última série perto da falha (1 rep na reserva). Descanso cronometrado.' },
  { from: 7, to: 7, rpe: '9', text: 'Semana mais dura: última série de cada exercício até a falha técnica.' },
  { from: 8, to: 8, rpe: '6', deload: true, test: true, text: 'Deload + reteste: metade das séries e refaça o teste de nível para montar o próximo ciclo.' },
];

/**
 * Monta o modelo de programa (formato de PROGRAM_TEMPLATES) a partir das respostas.
 * cfg: { eq, goal, days (2–4), minutes, bw, levels: { fam: exId } }
 */
export function buildCaliTemplate(cfg) {
  const { eq = [], goal = 'hipertrofia', days = 3, minutes = 30, bw = null } = cfg;
  const levels = cfg.levels ?? {};
  const g = goalOf(goal);
  const n = exercisesPerSession(minutes);
  const short = minutes <= 30;
  const split = SPLITS[Math.min(4, Math.max(2, days))];
  const ctx = { eq, goal, levels };
  const workouts = split.map(([code, title], wi) => {
    const used = new Set();
    const list = [];
    for (const slot of SLOT_ORDER[code]) {
      if (list.length >= n) break;
      const id = resolveSlot(slot, ctx);
      if (!id || used.has(id) || !VAR[id]) continue;
      used.add(id);
      list.push({ slot, id });
    }
    const exercises = list.map(({ slot, id }, i) => {
      const main = i < 2 && !['core', 'calf', 'arms'].includes(slot);
      const sets = Math.max(2, (main && minutes >= 45 && goal !== 'resistencia' ? g.sets + 1 : g.sets) - (minutes <= 20 && !main ? 1 : 0));
      // treino curto: empurrar + puxar em superset (descanso só depois do par)
      const pair = short && i < 4 ? `S${Math.floor(i / 2) + 1}` : null;
      const load = approxLoad(id, bw);
      const v = VAR[id];
      return {
        exId: id, sets, reps: repsText(goal, id, slot), rest: pair && i % 2 === 0 ? 20 : g.rest, prog: 'cali', fam: familyOf(id),
        section: SECTION[slot], note: `${v.cue ?? ''}${load ? ` Carga ≈ ${load} kg.` : ''}`.trim(),
        ...(pair ? { superset: pair } : {}), ...(slot === 'squat2' || slot === 'hinge2' ? { optional: true } : {}),
      };
    });
    return {
      name: `${String.fromCharCode(65 + wi)} — ${title}`,
      sessionMin: minutes,
      warmup: WARMUP[code[0] === 'L' ? 'L' : code[0] === 'U' ? 'U' : 'F'],
      ...(short ? { short: 'Sem tempo: faça só os supersets S1 e S2.' } : {}),
      exercises,
    };
  });
  return {
    version: 1,
    name: `Calistenia — ${g.label}`,
    author: 'FitQuest', tagline: 'Em casa, no seu nível, sem desculpa.', cover: '#2f8f6a',
    level: 'Personalizado', days: split.length, sessionMin: minutes, goals: [goal], equipment: eqText(eq),
    desc: `Programa de calistenia montado pelo seu teste de nível: ${split.length} treinos de ~${minutes} min, ${g.hint.toLowerCase()}. Cada exercício está na variação certa para você e sobe de nível sozinho quando você bate o topo da faixa.`,
    rules: [
      `Faixa de reps: ${g.reps[0]}–${g.reps[1]} (isometrias ${g.iso[0]}–${g.iso[1]} s). Descanso ${g.rest} s${short ? ', supersets com 20 s entre os dois exercícios' : ''}.`,
      'Progressão: +1 rep por série a cada treino. Fez o topo da faixa em todas as séries → a próxima sessão já vem com a variação mais difícil.',
      'Ficou 3+ reps abaixo do mínimo → o app volta um degrau. Técnica limpa vale mais que reps.',
      'No topo da escada: coloque peso na mochila (~5% do peso corporal) e anote em kg.',
      'Unilaterais (arqueiro, búlgaro, pistol…): as reps são por lado.',
      'Semana 8: deload e reteste — refaça o teste para montar o próximo ciclo.',
    ],
    sections: [],
    blocks: [{
      name: `Ciclo 1 — ${g.label}`, goal: goal === 'forca' ? 'forca' : goal === 'resistencia' ? 'resistencia' : 'hipertrofia', weeks: 8, progression: 'cali',
      weekPlan: WEEK_PLAN(goal),
      objective: `Evoluir as variações de cada padrão (empurrar, puxar, pernas, posterior e core) com ${g.label.toLowerCase()} como foco.`,
      criteria: 'Refaça o teste de nível na semana 8 e gere o próximo ciclo.',
      workouts,
    }],
  };
}

const WARMUP = {
  F: ['2 min de polichinelo ou marcha no lugar', 'Rotação de ombros e punhos 10× cada', 'Gato-camelo 8× e agachamento lento 8×', '1 série leve do primeiro exercício'],
  U: ['2 min de polichinelo', 'Rotação de ombros, punhos e escápulas 10× cada', 'Flexão inclinada leve 8×'],
  L: ['2 min de marcha no lugar', 'Mobilidade de quadril e tornozelo 8× cada lado', 'Agachamento lento 10× e ponte 10×'],
};

export function eqText(eq = []) {
  const names = { moveis: 'móveis', porta: 'porta', mochila: 'mochila', elastico: 'elástico', barra: 'barra fixa', paralelas: 'paralelas', argolas: 'argolas' };
  return eq.length ? `Peso corporal + ${eq.map((e) => names[e] ?? e).join(', ')}` : 'Só peso corporal';
}

// --- Progressão de variação ---------------------------------------------------------------

/**
 * Decide se a próxima sessão muda de variação. last = { sets } (séries válidas da última vez).
 * Retorna { exId, dir: +1 | -1, reason } ou null.
 */
export function caliAdvance(exId, last, reps, sets, eq) {
  if (!last?.sets?.length) return null;
  const range = parseRepRange(reps);
  if (!range) return null;
  const r = last.sets.map((x) => Number(x.reps) || 0);
  const added = Math.max(0, ...last.sets.map((x) => Number(x.kg) || 0));
  if (last.sets.length >= Math.min(sets, 2) && r.every((x) => x >= range.max)) {
    const next = stepFrom(exId, eq, 1);
    if (next && !added) return { exId: next, dir: 1, reason: `Bateu ${range.max} em todas as séries` };
    return null;
  }
  if (Math.max(...r) <= range.min - 3) {
    const prev = stepFrom(exId, eq, -1);
    if (prev) return { exId: prev, dir: -1, reason: `Ficou abaixo de ${range.min} reps` };
  }
  return null;
}

// Texto de sugestão para a sessão (progressão 'cali').
export function caliSuggestion(last, reps, { next = null, bw = null } = {}) {
  if (!last?.sets?.length) return null;
  const range = parseRepRange(reps);
  const r = last.sets.map((x) => Number(x.reps) || 0);
  const added = Math.max(0, ...last.sets.map((x) => Number(x.kg) || 0));
  const unit = /s$/.test(String(reps)) ? 's' : ' reps';
  if (!range) return { kg: added || null, reps: Math.max(...r) + 1, text: `Busque +1 rep` };
  if (r.every((x) => x >= range.max)) {
    if (next && !added) return { kg: null, reps: range.min, text: `Topo da faixa em todas: próxima sessão sobe para ${next}` };
    const kg = added ? added + 2 : Math.max(2, Math.round(((bw || 80) * 0.05) / 2) * 2);
    return { kg, reps: range.min, text: added ? `Topo da faixa: suba o peso para ${kg} kg` : `Topo da escada: coloque ~${kg} kg na mochila` };
  }
  const minR = Math.min(...r);
  return { kg: added || null, reps: Math.min(range.max, minR + 1), text: `Busque ${Math.min(range.max, minR + 1)}${unit} em todas as séries (topo ${range.max}${unit.trim() === 's' ? 's' : ''} → próxima variação)` };
}

// Faixa de reps ao trocar de variação (isometria ↔ reps).
export function repsFor(goal, newId, oldId, oldReps) {
  if (!!VAR[newId]?.iso === !!VAR[oldId]?.iso) return oldReps;
  const g = goalOf(goal);
  return VAR[newId]?.iso ? `${g.iso[0]}-${g.iso[1]}s` : `${g.reps[0]}-${g.reps[1]}`;
}

// Programa de calistenia ao qual um treino pertence.
export const caliProgramOf = (s, workoutId) => (s.programs ?? []).find((p) => p.kind === 'cali' && p.blocks.some((b) => b.workoutIds.includes(workoutId))) ?? null;
export const isCaliWorkout = (s, w) => !!w && (w.kind === 'cali' || !!caliProgramOf(s, w.id));
export const varName = (id) => VAR[id]?.name ?? null;
