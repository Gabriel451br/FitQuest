// Montador de treino personalizado (sem depender de periodização).
// Respostas → volume semanal por grupo (marcos MV/MEV/MAV/MRV) → divisão → seleção de exercícios
// → prescrição (RPE/RIR/%RM/híbrido, progressão, aquecimento/feeder/top set, técnicas) → tempo.
// Tudo puro (sem DOM/estado) para ser testável; a tela fica em views/builder.js.
import { LANDMARKS, MUSCLE_ORDER, BIG, LEVELS, GOALS, SPORTS, GEN_META, RANK, FOCUS_LIFTS, SPLITS, splitsFor, TECHNIQUES, REFERENCES, EQUIP_PRESETS } from './data/gendb.js';
import { METHODS } from './data/methods.js';
import { BASE_EXERCISES, MUSCLES } from './data/exercises.js';
import { PROGRESSIONS } from './programs.js';
import { SCHEMES, rpePct } from './periodization.js';
import { MICROS, weekPlanFromMicros } from './macro.js';

const EX = Object.fromEntries(BASE_EXERCISES.map((e) => [e.id, e]));
export const exName = (id) => EX[id]?.name ?? id;
export const WEEKDAYS = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];
const DEFAULT_WEEKDAYS = { 1: [0], 2: [0, 3], 3: [0, 2, 4], 4: [0, 1, 3, 4], 5: [0, 1, 2, 3, 4], 6: [0, 1, 2, 3, 4, 5] };
export const defaultWeekdays = (n) => DEFAULT_WEEKDAYS[n] ?? DEFAULT_WEEKDAYS[3];

// Exercícios por tempo/distância (reps em s ou m)
const TIMED = { prancha: '30-60s', 'prancha-lateral': '20-40s', 'dead-hang': '20-40s', 'plate-pinch': '20-40s', 'farmer-walk': '20-30m', 'pescoco-iso': '20-30s' };

export const available = (id, equip = []) => {
  const m = GEN_META[id];
  if (!m) return false;
  return !m.eq.length || m.eq.some((e) => equip.includes(e));
};

// --- Configuração padrão ------------------------------------------------------------------

export function defaultSplit(days, goal, level) {
  const opts = splitsFor(days);
  const pref = {
    2: ['fb2'],
    3: goal === 'hipertrofia' && level !== 'iniciante' ? ['ulf3', 'fb3'] : ['fb3'],
    4: ['ul4'],
    5: ['ulppl'],
    6: goal === 'hipertrofia' || goal === 'resistencia' ? ['ppl6'] : ['ul6'],
  }[days] ?? ['fb3'];
  return pref.find((k) => opts.includes(k)) ?? opts[0] ?? 'fb3';
}

export function defaultPrio(goal, sport) {
  const p = Object.fromEntries(MUSCLE_ORDER.map((m) => [m, 'normal']));
  p.pescoco = 'off';
  p.antebraco = 'manter';
  if (goal === 'especifico') Object.assign(p, SPORTS[sport ?? 'geral']?.focus ?? {});
  return p;
}

export function defaultCfg(goal = 'hipertrofia', over = {}) {
  const G = GOALS[goal];
  const days = over.days ?? 4;
  const level = over.level ?? 'intermediario';
  const sport = over.sport ?? 'luta';
  const ref = G.main ? 'hibrido' : 'rpe';
  return {
    goal, level, sport, days,
    weekdays: defaultWeekdays(days), minutes: 60, equip: [...EQUIP_PRESETS.completa],
    split: defaultSplit(days, goal, level),
    focusLifts: G.main ? (goal === 'especifico' ? SPORTS[sport].lifts : ['agachamento', 'supino-reto', 'levantamento-terra']) : [],
    oneRm: {},
    prio: defaultPrio(goal, sport), sets: {},
    ref, mainProg: ref === 'rpe' || ref === 'rir' ? 'haack' : 'pct', accProg: 'double',
    weeks: G.main ? 8 : 6, deload: true,
    warmup: true, feeder: G.main, topset: G.main,
    techOn: false, techs: goal === 'resistencia' ? ['biset'] : ['drop', 'restpause'],
    ...over,
  };
}

/** Configuração de um método pronto, mantendo dias/equipamento escolhidos quando o método permite. */
export function methodCfg(key, over = {}) {
  const M = METHODS[key];
  const opts = Object.keys(M.plans).map(Number);
  const days = opts.includes(over.days) ? over.days : opts[opts.length - 1];
  const wd = over.weekdays?.length === days ? over.weekdays : M.weekdays?.[days] ?? defaultWeekdays(days);
  const c = defaultCfg(M.goal, { level: over.level ?? M.level, days });
  const prio = Object.fromEntries(MUSCLE_ORDER.map((m) => [m, (over.bodyFocus ?? []).includes(m) ? 'foco' : 'normal']));
  return {
    ...c, ...(over.equip ? { equip: over.equip } : {}), method: key, days, weekdays: wd, minutes: M.minutes, focusLifts: [...M.lifts],
    prio: { ...prio, pescoco: 'off' }, ref: M.ref, weeks: M.weeks, deload: true, feeder: M.goal !== 'hipertrofia',
    ...(over.bodyFocus ? { bodyFocus: over.bodyFocus } : {}), ...(over.micros ? { micros: over.micros, mesoCode: over.mesoCode, weeks: over.micros.length } : {}), oneRm: over.oneRm ?? {},
  };
}
export const methodDays = (key) => Object.keys(METHODS[key]?.plans ?? {}).map(Number);

// --- Volume --------------------------------------------------------------------------------

// Séries semanais sugeridas para um grupo, pela prioridade, nível e objetivo.
export function suggestedSets(cfg, m) {
  const L = LANDMARKS[m];
  const pr = cfg.prio?.[m] ?? 'normal';
  if (pr === 'off') return 0;
  if (pr === 'manter') return L.mv;
  const lv = LEVELS[cfg.level]?.mult ?? 1;
  const g = GOALS[cfg.goal]?.volMult ?? 1;
  const base = pr === 'foco' ? L.foco : L.normal;
  const v = Math.round(base * lv * (pr === 'foco' ? Math.max(g, 0.9) : g));
  return Math.min(L.mrv, Math.max(pr === 'foco' ? L.mev + 2 : L.mev, v));
}
export function weeklyTargets(cfg) {
  if (METHODS[cfg.method]) return methodTargets(cfg);
  return freeTargets(cfg);
}
// Num método o ponto de partida é o volume dele; prioridades e ajustes manuais mexem a partir daí.
function methodTargets(cfg) {
  const base = planVolume(methodBase(cfg).days);
  return Object.fromEntries(MUSCLE_ORDER.map((m) => {
    if (cfg.sets?.[m] != null) return [m, cfg.sets[m]];
    const L = LANDMARKS[m];
    const b = Math.round(base[m]);
    const pr = cfg.prio?.[m] ?? 'normal';
    if (pr === 'off') return [m, 0];
    if (pr === 'manter') return [m, Math.min(b, Math.max(L.mv, Math.round(b * 0.6)))];
    if (pr === 'foco') return [m, Math.max(b, Math.min(L.mrv, Math.max(L.mev + 2, Math.round(b * 1.35))))];
    return [m, b];
  }));
}
const freeTargets = (cfg) => Object.fromEntries(MUSCLE_ORDER.map((m) => [m, cfg.sets?.[m] ?? suggestedSets(cfg, m)]));

// Zona de um volume frente aos marcos: 'off' | 'baixo' | 'manter' | 'ideal' | 'alto' | 'excesso'
export function volumeZone(m, v) {
  const L = LANDMARKS[m];
  if (!v) return 'off';
  if (v > L.mrv) return 'excesso';
  if (v > L.mav[1]) return 'alto';
  if (v >= L.mev) return 'ideal';
  if (v >= L.mv && L.mv > 0) return 'manter';
  return 'baixo';
}

// Volume efetivo de uma lista de dias (primário 1, secundário 0,5; aquecimento não conta).
export function planVolume(days) {
  const v = Object.fromEntries(MUSCLE_ORDER.map((m) => [m, 0]));
  for (const d of days) for (const e of d.exercises) {
    const ex = EX[e.exId];
    if (!ex) continue;
    const n = workingSets(e);
    v[ex.primary] = (v[ex.primary] ?? 0) + n;
    for (const s2 of ex.secondary ?? []) v[s2] = (v[s2] ?? 0) + n * 0.5;
  }
  for (const k of Object.keys(v)) v[k] = Math.round(v[k] * 10) / 10;
  return v;
}
const workingSets = (e) => (e.groups?.length ? e.groups.reduce((a, g) => a + (g.kind === 'warmup' ? 0 : g.sets), 0) : e.sets || 0);

// --- Seleção -------------------------------------------------------------------------------

function pick(list, equip, used, weekUse, filter = () => true) {
  const ok = list.filter((id) => available(id, equip) && !used.has(id) && filter(id));
  if (!ok.length) return null;
  // menos usado na semana primeiro (variedade entre os dias), mantendo a ordem de qualidade
  return [...ok].sort((a, b) => (weekUse[a] ?? 0) - (weekUse[b] ?? 0) || ok.indexOf(a) - ok.indexOf(b))[0];
}

// Divide n séries de um grupo num dia em exercícios [id, séries].
function exercisesFor(m, n, day, ctx) {
  const { equip, weekUse } = ctx;
  const used = day.used;
  const R = RANK[m];
  const out = [];
  const add = (id, k) => { if (id && k > 0) { out.push([id, k]); used.add(id); weekUse[id] = (weekUse[id] ?? 0) + 1; } };
  const has = (pat) => day.patterns.has(pat);
  const split2 = (t) => [Math.min(4, Math.ceil(t * 0.55)), t - Math.min(4, Math.ceil(t * 0.55))];
  if (m === 'costas') {
    const v = pick(R.c, equip, used, weekUse, (id) => GEN_META[id].pattern === 'vpull');
    const h = pick(R.c, equip, used, weekUse, (id) => GEN_META[id].pattern === 'hpull');
    const firstV = !has('vpull') && (ctx.occ % 2 === 0 || has('hpull'));
    if (n <= 4) add(firstV ? v ?? h : h ?? v, n);
    else {
      const [a, b] = split2(n);
      add(firstV ? v : h, a); add(firstV ? h : v, Math.min(4, b));
      if (b > 4) add(pick(R.i, equip, used, weekUse), b - 4);
    }
  } else if (m === 'ombros') {
    const raise = pick(R.i, equip, used, weekUse, (id) => GEN_META[id].pattern === 'raise' && id !== 'elevacao-frontal');
    const rear = pick(R.i, equip, used, weekUse, (id) => GEN_META[id].pattern === 'rear');
    const press = has('vpush') ? null : pick(R.c, equip, used, weekUse);
    if (n <= 4) add(day.pull && rear && ctx.occ % 2 ? rear : raise ?? rear, n);
    else if (n <= 7) { add(raise, Math.ceil(n / 2)); add(day.pull || !press || ctx.occ % 2 ? rear : press, Math.floor(n / 2)); }
    else { add(press, 3); add(raise, Math.min(4, n - 5)); add(rear, Math.max(2, n - 3 - Math.min(4, n - 5))); }
  } else if (m === 'posterior') {
    const hinge = has('hinge') ? null : pick(R.c, equip, used, weekUse);
    const curl = pick(R.i, equip, used, weekUse);
    if (n <= 3) add(hinge && ctx.occ % 2 === 0 ? hinge : curl ?? hinge, n);
    else if (n <= 7) { add(hinge ?? curl, hinge ? Math.ceil(n / 2) : n); if (hinge) add(curl, Math.floor(n / 2)); }
    else { add(hinge, 3); add(curl, Math.min(4, n - 3)); if (n > 7) add(pick(R.i, equip, used, weekUse), n - 3 - Math.min(4, n - 3)); }
  } else if (BIG.has(m)) {
    const c = pick(R.c, equip, used, weekUse, (id) => !(m === 'quadriceps' && has('squat') && GEN_META[id].pattern === 'squat' && GEN_META[id].heavy));
    const i = pick(R.i, equip, used, weekUse);
    if (n <= 4) add(c ?? i, n);
    else if (n <= 8) { const [a, b] = split2(n); add(c ?? i, a); add(i ?? pick(R.c, equip, used, weekUse), b); }
    else { add(c, 4); add(pick(R.c, equip, used, weekUse), Math.min(4, n - 7)); add(i, 3); }
  } else if (m === 'gluteos') {
    const ht = has('glute') ? null : pick(R.c, equip, used, weekUse, (id) => id === 'hip-thrust');
    if (n >= 3 && ht) { add(ht, Math.min(4, n)); if (n > 4) add(pick(R.i, equip, used, weekUse), n - 4); }
    else add(pick(R.i, equip, used, weekUse) ?? ht, n);
  } else {
    const list = [...R.c.filter(() => m === 'triceps' ? false : true), ...R.i];
    const a = pick(m === 'triceps' ? R.i : list, equip, used, weekUse);
    if (n <= 4) add(a, n);
    else { add(a, Math.ceil(n / 2)); add(pick(m === 'triceps' ? R.i : list, equip, used, weekUse), Math.floor(n / 2)); }
  }
  return out;
}

// Distribui n séries entre dias com pesos (mínimo 2 por dia).
function distribute(n, weights) {
  if (n <= 0 || !weights.length) return [];
  const sum = weights.reduce((a, b) => a + b, 0);
  const out = weights.map((w) => Math.max(2, Math.floor((n * w) / sum)));
  let diff = n - out.reduce((a, b) => a + b, 0);
  const order = weights.map((w, i) => i).sort((a, b) => weights[b] - weights[a]);
  for (let i = 0; diff > 0; i = (i + 1) % out.length, diff--) out[order[i]]++;
  for (let i = 0; diff < 0 && i < out.length * 4; i++) { const j = order[out.length - 1 - (i % out.length)]; if (out[j] > 2) { out[j]--; diff++; } }
  return out;
}

// --- Prescrição ---------------------------------------------------------------------------

const rir = (rpe) => String(rpe).split('-').map((x) => 10 - Number(x)).reverse().join('–');
export const rpeText = (rpe, ref) => (rpe == null ? '' : ref === 'rir' ? `RIR ${rir(rpe)}` : `RPE ${rpe}`);

function mainItem(id, cfg, heavy) {
  const G = GOALS[cfg.goal];
  const pctRef = (cfg.ref === 'pct' || cfg.ref === 'hibrido') && !GEN_META[id]?.eq.includes('F');
  const prog = heavy ? (pctRef && !['pct', 'w531', 'jugg', 'linear'].includes(cfg.mainProg) ? 'pct' : !pctRef && ['pct', 'w531', 'jugg'].includes(cfg.mainProg) ? 'haack' : cfg.mainProg) : null;
  const base = { exId: id, role: heavy ? 'main' : 'var', rest: G.rest.main ?? 180, warm: cfg.warmup ? 2 : 0, feed: cfg.feeder ? (heavy ? 2 : 1) : 0 };
  if (!heavy) {
    if (pctRef) return { ...base, prog: 'pct', sets: 4, reps: '6', groups: [{ sets: 4, reps: '6', pct: 70 }], pctStep: 2.5, warm: cfg.warmup ? 1 : 0 };
    return { ...base, prog: cfg.accProg === 'linear' ? 'linear' : 'rpe', sets: 3, reps: cfg.goal === 'forca' ? '5' : '6-8', rpe: '7', warm: cfg.warmup ? 1 : 0, note: 'Dia de volume/técnica: carga moderada, reps rápidas e perfeitas.' };
  }
  const top = G.mainReps ?? '5';
  const back = G.backReps ?? '5';
  switch (prog) {
    case 'pct': return { ...base, prog, sets: 4, reps: top, groups: [{ sets: 1, reps: top, pct: cfg.goal === 'forca' ? 85 : 80, kind: 'top' }, { sets: 3, reps: back, pct: cfg.goal === 'forca' ? 75 : 70, kind: 'backoff' }], pctStep: 2.5 };
    case 'w531': return { ...base, prog, sets: 3, reps: '5/3/1', supp: cfg.goal === 'forca' ? 'fsl' : 'bbb' };
    case 'jugg': return { ...base, prog, sets: 5, reps: '8', wave: cfg.goal === 'forca' ? 5 : 8 };
    case 'topset': return { ...base, prog, sets: 4, reps: `${top}-${Number(top) + 2}`, rpe: '8' };
    case 'linear': return { ...base, prog, sets: 5, reps: top };
    default: { // haack: top set @RPE da semana + back-offs ~RPE 7
      const drop = Math.max(5, Math.round((1 - rpePct(back, 7) / rpePct(top, 8)) * 100));
      return { ...base, prog: 'haack', sets: 4, reps: top, backReps: back, drop };
    }
  }
}

function accItem(id, cfg, role) {
  const G = GOALS[cfg.goal];
  const t = role === 'c' ? 'c' : 'i';
  return {
    exId: id, role: t, prog: cfg.accProg, sets: 3,
    reps: TIMED[id] ?? (GEN_META[id]?.pattern === 'calf' ? '10-15' : G.reps[t]), rpe: G.rpe[t], rest: G.rest[t],
  };
}

// --- Plano ---------------------------------------------------------------------------------

/**
 * Gera o plano: { days:[{code,name,weekday,exercises}], targets, volume, minutes:[], warnings }.
 */
export function buildPlan(cfg) {
  if (METHODS[cfg.method]) return buildMethod(cfg);
  const G = GOALS[cfg.goal] ?? GOALS.hipertrofia;
  const split = SPLITS[cfg.split] ?? SPLITS[defaultSplit(cfg.days, cfg.goal, cfg.level)];
  const equip = cfg.equip ?? EQUIP_PRESETS.completa;
  const targets = weeklyTargets(cfg);
  const weekUse = {};
  const days = split.d.map((d, i) => ({
    code: d.code, name: d.name, weekday: cfg.weekdays?.[i] ?? null, muscles: d.muscles,
    pull: d.muscles[0] === 'costas', items: [], used: new Set(), patterns: new Set(), mains: 0, heavies: 0,
  }));
  const warnings = [];

  // 1) potência (esporte) e levantamentos foco
  if (G.power) {
    const pw = (SPORTS[cfg.sport] ?? SPORTS.geral).power.filter((id) => available(id, equip));
    days.forEach((d, i) => {
      const id = pw[i % Math.max(1, pw.length)];
      if (id && (d.muscles.includes('quadriceps') || d.muscles.includes('posterior'))) {
        d.items.push({ exId: id, role: 'power', prog: 'explosive', sets: 3, reps: '3-5', rest: 120, note: 'Máxima velocidade; pare a série se a explosão cair.' });
        d.used.add(id);
      }
    });
  }
  if (G.main) {
    for (const id of cfg.focusLifts ?? []) {
      const F = FOCUS_LIFTS[id];
      if (!F || !available(id, equip)) { if (F) warnings.push(`${exName(id)} precisa de equipamento que você não marcou.`); continue; }
      const cand = days.filter((d) => d.muscles.includes(F.muscle));
      if (!cand.length) { warnings.push(`${exName(id)} não cabe na divisão escolhida.`); continue; }
      const byLoad = [...cand].sort((a, b) => a.heavies - b.heavies || a.mains - b.mains || days.indexOf(a) - days.indexOf(b));
      const heavy = byLoad[0];
      heavy.items.push(mainItem(id, cfg, true)); heavy.used.add(id); heavy.patterns.add(F.pattern); heavy.mains++; heavy.heavies++;
      const other = byLoad.find((d) => d !== heavy && !d.patterns.has(F.pattern));
      if (other && days.length >= 3) {
        const v = [...F.vars, id].find((x) => available(x, equip) && !other.used.has(x));
        if (v) { other.items.push(mainItem(v, cfg, false)); other.used.add(v); other.patterns.add(F.pattern); other.mains++; }
      }
    }
  }

  // 2) volume já coberto pelos principais
  const vol = planVolume(days.map((d) => ({ exercises: d.items })));

  // 3) grupos grandes primeiro, depois os pequenos (descontando o volume indireto)
  const order = [...MUSCLE_ORDER].sort((a, b) => (BIG.has(b) || b === 'ombros') - (BIG.has(a) || a === 'ombros') || (cfg.prio?.[b] === 'foco') - (cfg.prio?.[a] === 'foco'));
  const occ = {};
  for (const m of order) {
    const T = targets[m];
    if (!T) continue;
    const pr = cfg.prio?.[m] ?? 'normal';
    const cur = planVolume(days.map((d) => ({ exercises: d.items })))[m] ?? 0;
    const minDirect = BIG.has(m) ? 0 : pr === 'foco' ? Math.round(T * 0.6) : pr === 'normal' ? Math.round(T * 0.4) : 0;
    const need = Math.max(minDirect, Math.round(T - cur));
    if (need <= 0) continue;
    const dm = days.filter((d) => d.muscles.includes(m));
    if (!dm.length) { warnings.push(`${MUSCLES[m]} não entra na divisão "${split.label}" — escolha outra divisão ou mais dias.`); continue; }
    // dias menos carregados primeiro (equilibra o tempo), mantendo a ordem da semana
    const load = (d) => d.items.reduce((a, e) => a + (e.sets || 0) + (e.role === 'main' ? 2 : 0), 0);
    const k = Math.max(1, Math.min(dm.length, Math.floor(need / 2)));
    const chosen = k === dm.length ? dm : [...dm].sort((a, b) => load(a) - load(b) || dm.indexOf(a) - dm.indexOf(b)).slice(0, k).sort((a, b) => dm.indexOf(a) - dm.indexOf(b));
    // dias com muitos grupos (corpo todo) recebem uma fatia menor
    const parts = distribute(need, chosen.map((d) => 1 / d.muscles.length));
    parts.forEach((n, j) => {
      const d = chosen[j];
      if (!n) return;
      occ[m] = (occ[m] ?? 0);
      const list = exercisesFor(m, n, d, { equip, weekUse, occ: occ[m] });
      // mais de 4 séries num exercício → o resto vai para uma variação (mais estímulo, menos tédio)
      for (const [id, k] of [...list]) {
        if (k <= 4) continue;
        list[list.findIndex((x) => x[0] === id)][1] = 4;
        const alt = pick([...RANK[m].i, ...RANK[m].c], equip, d.used, weekUse);
        if (alt && k - 4 >= 2) { list.push([alt, k - 4]); d.used.add(alt); }
        else list[list.findIndex((x) => x[0] === id)][1] = Math.min(5, k);
      }
      for (const [id, k] of list) {
        const meta = GEN_META[id];
        d.items.push({ ...accItem(id, cfg, meta.type), sets: Math.max(2, k), muscle: m });
        if (meta.pattern) d.patterns.add(meta.pattern);
      }
      occ[m]++;
    });
  }
  void vol;

  // 4) ordem: potência → principais → compostos (foco primeiro) → isolados (foco primeiro) → core/panturrilha/pescoço
  const prioScore = (e) => {
    const m = e.muscle ?? EX[e.exId]?.primary;
    return cfg.prio?.[m] === 'foco' ? 0 : BIG.has(m) ? 1 : 2;
  };
  const tail = new Set(['core', 'calf', 'neck', 'grip', 'carry']);
  const rank = (e) => (e.role === 'power' ? 0 : e.role === 'main' ? 1 : e.role === 'var' ? 2 : tail.has(GEN_META[e.exId]?.pattern) ? 6 : e.role === 'c' ? 3 + prioScore(e) * 0.1 : 4 + prioScore(e) * 0.1);
  for (const d of days) d.items.sort((a, b) => rank(a) - rank(b));

  // 5) aquecimento/feeder e top set nos compostos de hipertrofia
  for (const d of days) {
    let firstCompound = !d.items.some((e) => e.role === 'main' || e.role === 'var');
    const warmed = new Set(d.items.filter((e) => e.warm).map((e) => EX[e.exId]?.primary));
    for (const e of d.items) {
      if (e.role !== 'c') continue;
      const m = EX[e.exId]?.primary;
      if (cfg.warmup && !warmed.has(m)) { e.warm = firstCompound ? 2 : 1; warmed.add(m); }
      if (firstCompound && cfg.topset && !G.main && e.sets >= 3 && !TIMED[e.exId]) { e.prog = 'topset'; e.rpe = '8-9'; if (cfg.feeder) e.feed = 1; }
      firstCompound = false;
    }
  }

  // 6) técnicas avançadas
  if (cfg.techOn) for (const d of days) applyTechniques(d, cfg);

  const out = days.map((d) => ({ code: d.code, name: d.name, weekday: d.weekday, exercises: d.items.map(({ muscle, ...e }) => e) }));
  const volume = planVolume(out);
  const minutes = out.map((d) => dayMinutes(d));
  minutes.forEach((t, i) => { if (t > (cfg.minutes || 60) * 1.12) warnings.push(`Treino ${out[i].code} fica com ~${t} min (meta ${cfg.minutes} min).`); });
  for (const m of MUSCLE_ORDER) if (volume[m] > LANDMARKS[m].mrv) warnings.push(`${MUSCLES[m]}: ${volume[m]} séries/semana passa do máximo recuperável (~${LANDMARKS[m].mrv}).`);
  return { days: out, targets, volume, minutes, warnings, split: cfg.split };
}

// Dias do método com os exercícios resolvidos pelo equipamento (antes de prioridades e tempo).
function methodBase(cfg) {
  const M = METHODS[cfg.method];
  const equip = cfg.equip ?? EQUIP_PRESETS.completa;
  const plan = M.plans[cfg.days] ?? Object.values(M.plans)[0];
  const warnings = [];
  const days = plan.map((d, i) => {
    const used = new Set();
    const exercises = [];
    for (const { ids, ...it } of d.items) {
      const scheme = !!it.wk || ['w531', 'jugg', 'haack'].includes(it.prog);
      const m = EX[ids[0]].primary;
      let id = ids.find((x) => available(x, equip) && !used.has(x));
      const swapped = scheme && id !== ids[0];
      if (!id) id = [...RANK[m].c, ...RANK[m].i].find((x) => available(x, equip) && !used.has(x));
      if (!id) continue;
      used.add(id);
      const type = it.role === 'main' || it.role === 'var' || it.role === 'power' ? it.role : GEN_META[id]?.type === 'c' ? 'c' : 'i';
      if (swapped) {
        // sem o levantamento do método não há %RM: vira série por RPE
        warnings.push(`${exName(ids[0])} precisa de equipamento que você não marcou; entrou ${exName(id)}.`);
        exercises.push({ exId: id, role: 'c', prog: 'topset', sets: 4, reps: '6-8', rpe: '8', rest: it.rest, warm: cfg.warmup ? 2 : 0 });
        continue;
      }
      const heavy = type === 'main' || type === 'var';
      const e = { exId: id, prog: cfg.accProg, ...it, role: type, reps: TIMED[id] ?? it.reps };
      if (it.wk) { e.groups = it.wk[0].map(([sets, reps, pct, kind = 'work']) => ({ sets, reps: String(reps), pct, kind })); e.sets = e.groups.reduce((a, g) => a + g.sets, 0); e.reps = e.groups[0].reps; }
      if (it.warm == null) e.warm = !cfg.warmup ? 0 : heavy ? (exercises.length ? 1 : 2) : type === 'c' && exercises.length < 2 ? (exercises.length ? 1 : 2) : 0;
      else if (!cfg.warmup) e.warm = 0;
      if (cfg.feeder && type === 'main') e.feed = 1;
      if (!cfg.topset && e.prog === 'topset') e.prog = cfg.accProg;
      exercises.push(e);
    }
    return { code: d.code, name: d.name, weekday: cfg.weekdays?.[i] ?? null, exercises };
  });
  return { days, warnings: [...new Set(warnings)] };
}

/** Método pronto adaptado: prioridades/volume mexem só nos acessórios; os principais ficam como são. */
function buildMethod(cfg) {
  const M = METHODS[cfg.method];
  const equip = cfg.equip ?? EQUIP_PRESETS.completa;
  const { days, warnings } = methodBase(cfg);
  const targets = methodTargets(cfg);
  const base = planVolume(days);
  const acc = (e, m) => (e.role === 'c' || e.role === 'i') && EX[e.exId]?.primary === m;
  const cap = M.own ? 2 : 5;
  const weekUse = {};
  for (const d of days) for (const e of d.exercises) weekUse[e.exId] = (weekUse[e.exId] ?? 0) + 1;
  for (const m of MUSCLE_ORDER) {
    const T = targets[m];
    if (cfg.prio?.[m] === 'off' || T === 0) { if (base[m] > 0) for (const d of days) d.exercises = d.exercises.filter((e) => !acc(e, m)); continue; }
    if (Math.abs(T - base[m]) < 1) continue;
    const start = planVolume(days)[m];
    let diff = Math.round(T - start);
    for (let guard = 0; diff < 0 && guard < 60; guard++) {
      const all = days.flatMap((d) => d.exercises.filter((e) => acc(e, m)).map((e) => [d, e]));
      const [, big] = all.filter(([, e]) => e.sets > 2).sort((a, b) => b[1].sets - a[1].sets)[0] ?? [];
      if (big) { big.sets--; diff++; continue; }
      const last = all[all.length - 1];
      if (!last || diff > -2) break;
      last[0].exercises.splice(last[0].exercises.indexOf(last[1]), 1);
      diff += last[1].sets;
    }
    for (let guard = 0; diff > 0 && guard < 60; guard++) {
      const e = days.flatMap((d) => d.exercises.filter((x) => acc(x, m) && !x.superset)).filter((x) => x.sets < Math.min(cap, 4)).sort((a, b) => a.sets - b.sets)[0];
      if (e) { e.sets++; diff--; continue; }
      // novo exercício no dia mais leve que já treina o grupo (ou no mais leve da semana)
      const load = (d) => d.exercises.reduce((a, x) => a + workingSets(x), 0);
      const free = (d) => !d.exercises.some((x) => x.extra && EX[x.exId]?.primary === m);
      const cand = days.filter(free).sort((a, b) => b.exercises.some((x) => EX[x.exId]?.primary === m) - a.exercises.some((x) => EX[x.exId]?.primary === m) || load(a) - load(b))[0];
      if (!cand) break;
      const id = pick([...RANK[m].i, ...RANK[m].c], equip, new Set(cand.exercises.map((x) => x.exId)), weekUse);
      if (!id) break;
      weekUse[id] = (weekUse[id] ?? 0) + 1;
      const n = M.own ? 1 : Math.min(3, Math.max(2, diff));
      cand.exercises.push({ ...accItem(id, cfg, GEN_META[id].type), ...(M.own ? { prog: 'hd', reps: '8-12', rpe: '10', warm: 1 } : {}), sets: n, extra: true });
      diff -= n;
    }
  }
  if (cfg.techOn && !M.own) for (const d of days) { const x = { items: d.exercises }; applyTechniques(x, cfg); }
  const out = days.map((d) => ({ ...d, exercises: d.exercises.map(({ extra, ...e }) => e) }));
  // bi-set que perdeu o par deixa de ser bi-set
  for (const d of out) for (const e of d.exercises) if (e.superset && d.exercises.filter((x) => x.superset === e.superset).length < 2) { delete e.superset; e.rest = Math.max(75, e.rest); }
  const volume = planVolume(out);
  const minutes = out.map((d) => dayMinutes(d));
  minutes.forEach((t, i) => { if (t > (cfg.minutes || 60) * 1.12) warnings.push(`Treino ${out[i].code} fica com ~${t} min (meta ${cfg.minutes} min).`); });
  const rank = Object.keys(LEVELS);
  if (rank.indexOf(cfg.level) < rank.indexOf(M.level)) warnings.push(`${M.label} é pensado para nível ${LEVELS[M.level].label.toLowerCase()}. Comece com cargas menores.`);
  return { days: out, targets, volume, minutes, warnings, split: null };
}

function applyTechniques(d, cfg) {
  const T = new Set(cfg.techs ?? []);
  const items = d.items;
  const free = (e) => !e.tech && e.role !== 'main' && e.role !== 'var' && e.role !== 'power' && !TIMED[e.exId];
  const foco = (e) => cfg.prio?.[EX[e.exId]?.primary] === 'foco';
  const iso = items.filter((e) => e.role === 'i');
  let ss = 1;
  if (T.has('preexaustao')) {
    for (const c of items.filter((e) => e.role === 'c' && foco(e))) {
      const i = items.find((e) => e.role === 'i' && !e.superset && EX[e.exId]?.primary === EX[c.exId]?.primary);
      if (!i || c.superset) continue;
      items.splice(items.indexOf(i), 1);
      items.splice(items.indexOf(c), 0, i);
      i.superset = c.superset = `S${ss++}`; i.tech = 'preexaustao'; i.rest = 0;
      break;
    }
  }
  // uma técnica de intensidade por músculo no dia — não empilhar drop + rest-pause na mesma panturrilha
  const used = new Set(items.filter((e) => e.tech).map((e) => EX[e.exId]?.primary));
  const take = (pred) => {
    const e = items.find((x) => free(x) && !used.has(EX[x.exId]?.primary) && pred(x));
    if (e) used.add(EX[e.exId]?.primary);
    return e;
  };
  if (T.has('drop')) { const e = take((x) => x.role === 'i' && foco(x)) ?? take((x) => x.role === 'i'); if (e) e.tech = 'drop'; }
  if (T.has('restpause')) { const e = take((x) => foco(x) && GEN_META[x.exId].eq.some((q) => q === 'M' || q === 'P')) ?? take((x) => GEN_META[x.exId].eq.some((q) => q === 'M' || q === 'P')); if (e) e.tech = 'restpause'; }
  if (T.has('myo')) { const e = take((x) => ['raise', 'calf', 'arm'].includes(GEN_META[x.exId].pattern)); if (e) e.tech = 'myo'; }
  if (T.has('piramide')) { const e = take((x) => x.role === 'c'); if (e) e.tech = 'piramide'; }
  if (T.has('cluster')) { const e = items.find((x) => x.role === 'var' && !x.tech) ?? take((x) => x.role === 'c'); if (e) e.tech = 'cluster'; }
  if (T.has('negativa')) { const e = take((x) => GEN_META[x.exId].pattern === 'vpull' || x.role === 'i'); if (e) e.tech = 'negativa'; }
  if (T.has('falha')) for (const e of iso) if (free(e)) e.tech = 'falha';
  if (T.has('biset')) {
    const pairUp = (a, b) => {
      const x = items.find((e) => !e.superset && a(e));
      const y = items.find((e) => e !== x && !e.superset && b(e));
      if (!x || !y) return;
      items.splice(items.indexOf(y), 1);
      items.splice(items.indexOf(x) + 1, 0, y);
      x.superset = y.superset = `S${ss++}`; x.rest = 0;
    };
    const prim = (m) => (e) => EX[e.exId]?.primary === m && e.role === 'i';
    pairUp(prim('biceps'), prim('triceps'));
    pairUp((e) => GEN_META[e.exId]?.pattern === 'core', (e) => GEN_META[e.exId]?.pattern === 'calf');
    if (cfg.goal === 'resistencia') pairUp((e) => GEN_META[e.exId]?.pattern === 'hpush' && e.role === 'c', (e) => GEN_META[e.exId]?.pattern === 'hpull' && e.role === 'c');
  }
}

// Tempo estimado do treino (min): aquecimento geral 5 min + séries + descansos.
export function dayMinutes(d) {
  let sec = 300;
  d.exercises.forEach((e) => {
    const n = workingSets(e) || e.sets || 3;
    const work = e.role === 'main' ? 50 : 40;
    sec += (e.warm ?? 0) * 75 + (e.feed ?? 0) * 75;
    sec += n * (work + (e.rest ?? 90));
    if (e.tech === 'drop' || e.tech === 'restpause') sec += 60;
  });
  return Math.round(sec / 60);
}

// Reduz o volume dos grupos não-foco até os treinos caberem no tempo.
export function fitToTime(cfg) {
  const base = weeklyTargets(cfg);
  const fits = (sets) => Math.max(...buildPlan({ ...cfg, sets }).minutes) <= (cfg.minutes || 60) * 1.05;
  if (fits(base)) return base;
  let sets = base;
  // 1º: grupos não-foco até a manutenção; 2º: grupos foco até o mínimo efetivo
  for (const focoToo of [false, true]) {
    for (let f = 0.9; f >= 0.3; f -= 0.1) {
      sets = Object.fromEntries(Object.entries(base).map(([m, v]) => {
        const L = LANDMARKS[m];
        const foco = cfg.prio?.[m] === 'foco';
        if (foco && !focoToo) return [m, v];
        const floor = foco ? L.mev : Math.min(v, L.mv);
        return [m, Math.max(floor, Math.round(v * (foco ? f + 0.3 : focoToo ? 0.3 : f)))];
      }));
      if (fits(sets)) return sets;
    }
  }
  return sets;
}

// Alternativas para trocar um exercício (mesmo grupo; mesmo padrão primeiro).
export function alternatives(exId, equip, exclude = []) {
  const ex = EX[exId];
  const meta = GEN_META[exId];
  if (!ex) return [];
  const R = RANK[ex.primary] ?? { c: [], i: [] };
  const all = [...R.c, ...R.i, ...Object.keys(GEN_META).filter((id) => EX[id]?.primary === ex.primary)];
  const uniq = [...new Set(all)].filter((id) => id !== exId && !exclude.includes(id) && available(id, equip));
  return uniq.sort((a, b) => (GEN_META[b].pattern === meta?.pattern) - (GEN_META[a].pattern === meta?.pattern));
}

// Exercícios do catálogo do montador para um grupo (para adicionar).
export const exercisesOf = (m, equip) => [...new Set([...(RANK[m]?.c ?? []), ...(RANK[m]?.i ?? []), ...Object.keys(GEN_META).filter((id) => EX[id]?.primary === m)])].filter((id) => available(id, equip));

// Item novo adicionado à mão.
export function newItem(id, cfg) {
  return accItem(id, cfg, GEN_META[id]?.type ?? 'i');
}

// --- Texto e modelo de programa ------------------------------------------------------------

export function itemSummary(e, ref) {
  if (e.wk?.length > 1) return `Semana 1: ${e.wk[0].map(([n, r, p]) => `${n}×${r} @${String(p).replace('.', ',')}%`).join(' + ')} · muda toda semana`;
  if (e.prog === 'pct' && e.groups) return e.groups.map((g) => `${g.sets}×${g.reps} @${g.pct}%`).join(' + ');
  if (e.prog === 'haack') return `Top 1×${e.reps} @RPE da semana + ${e.sets - 1}×${e.backReps ?? e.reps} −${e.drop ?? 10}%`;
  if (e.prog === 'w531') return `5/3/1${e.supp === 'bbb' ? ' + 5×10 leve' : e.supp === 'fsl' ? ' + 5×5 leve' : ''}`;
  if (e.prog === 'hd') return `1×${e.reps} até a falha`;
  if (e.prog === 'jugg') return e.wave === 'auto' ? 'Juggernaut: ondas de 10, 8, 5 e 3' : `Juggernaut ondas de ${e.wave}`;
  if (e.prog === 'topset') return `Top 1×${e.reps} + ${e.sets - 1} back-off${e.rpe ? ` @${rpeText(e.rpe, ref)}` : ''}`;
  return `${e.sets}×${e.reps}${e.rpe ? ` @${rpeText(e.rpe, ref)}` : ''}`;
}

export function weekPlan(cfg) {
  const G = GOALS[cfg.goal];
  // treino montado para um mesociclo da periodização: as semanas seguem os microciclos
  if (cfg.micros?.length) return weekPlanFromMicros(cfg.micros, { main: G.main });
  if (METHODS[cfg.method]?.weekPlan) return structuredClone(METHODS[cfg.method].weekPlan);
  const N = Math.max(2, cfg.weeks || 6);
  const L = cfg.deload ? N - 1 : N;
  const [lo, hi] = G.main ? [7.5, 9] : [7, 9.5];
  const out = [];
  for (let w = 1; w <= L; w++) {
    const r = Math.round((lo + ((hi - lo) * (w - 1)) / Math.max(1, L - 1)) * 2) / 2;
    const last = w === L;
    const text = G.main
      ? `Top sets @RPE ${r}${cfg.ref === 'pct' || cfg.ref === 'hibrido' ? ' (no %RM a carga sobe 2,5%/semana)' : ''}. Acessórios ${rpeText(G.rpe.c, cfg.ref)}.${last ? ' Semana mais pesada do ciclo.' : ''}`
      : `Acessórios ${rpeText(r, cfg.ref)}: ${w === 1 ? 'adaptação, aprenda as cargas.' : last ? 'semana mais dura — última série dos isolados até a falha.' : '+1 rep por série ou +carga quando bater o topo da faixa.'}`;
    const prev = out[out.length - 1];
    if (prev && prev.rpe === String(r) && !last) { prev.to = w; continue; }
    out.push({ from: w, to: w, rpe: String(r), text });
  }
  if (cfg.deload) out.push({ from: N, to: N, rpe: '6', deload: true, text: 'Deload: ~40% menos séries, cargas −10%, longe da falha. Recupere para o próximo ciclo.' });
  return out;
}

export function planRules(cfg) {
  const G = GOALS[cfg.goal];
  const R = [];
  const M = METHODS[cfg.method];
  if (M) R.push(...M.rules);
  else R.push(`Referência de intensidade: ${REFERENCES[cfg.ref]?.label}. ${REFERENCES[cfg.ref]?.hint}`);
  if (G.main && !M) R.push(`Levantamentos foco — ${(SCHEMES[cfg.mainProg] ?? PROGRESSIONS[cfg.mainProg])?.label}: ${(SCHEMES[cfg.mainProg] ?? PROGRESSIONS[cfg.mainProg])?.desc}`);
  if (!M?.own) R.push(`Acessórios — ${PROGRESSIONS[cfg.accProg]?.label}: ${PROGRESSIONS[cfg.accProg]?.desc}`);
  if (cfg.warmup || cfg.feeder) R.push(`Séries: W = aquecimento (~50–70% da carga), AP = feeder/aproximação (~80–90%, poucas reps), T = top set, B = back-off. Só as de trabalho contam no volume.`);
  if (cfg.techOn) for (const t of cfg.techs ?? []) R.push(`${TECHNIQUES[t].label}: ${TECHNIQUES[t].desc}`);
  if (cfg.micros?.length) R.push(`Mesociclo ${cfg.mesoCode ?? ''} da periodização (${cfg.micros.length} semanas): ${cfg.micros.map((m) => MICROS[m]?.label ?? m).join(' → ')}. Choque = +1 série nos principais; estabilizador/regenerativo = deload; polimento = menos volume, mesma intensidade.`);
  else R.push(`Ciclo de ${cfg.weeks} semanas${cfg.deload ? ' com deload na última' : ''}. Ao terminar, reinicie o ciclo com as cargas novas ou monte outro treino.`);
  return R;
}

export function planName(cfg) {
  const G = GOALS[cfg.goal];
  const sp = SPLITS[cfg.split];
  if (METHODS[cfg.method]) return `${METHODS[cfg.method].label} ${cfg.days}x`;
  return `${G.label.split(' (')[0]} — ${sp?.label ?? ''} ${cfg.days}x`;
}

/** Converte o plano (editado) no modelo de programa usado por instantiateProgram. */
export function toTemplate(cfg, days) {
  const G = GOALS[cfg.goal];
  const sched = Array(7).fill('off');
  days.forEach((d) => { if (d.weekday != null) sched[d.weekday] = d.code; });
  const M = METHODS[cfg.method];
  const goalKey = cfg.goal === 'forca' ? 'forca' : cfg.goal === 'resistencia' ? 'resistencia' : 'hipertrofia';
  return {
    version: 1, name: cfg.name || planName(cfg), author: 'Você', tagline: M?.tag ?? G.hint, cover: '#ff5a1f',
    level: LEVELS[cfg.level]?.label, days: days.length, sessionMin: cfg.minutes, goals: [cfg.goal], equipment: '',
    schedule: sched,
    desc: `${M ? `${M.desc} ` : ''}Treino montado por você: ${G.label.toLowerCase()}, ${days.length} dias por semana (${days.map((d) => WEEKDAYS[d.weekday] ?? d.code).join(', ')}), ~${cfg.minutes} min.`,
    rules: planRules(cfg),
    blocks: [{
      name: `Ciclo 1 — ${G.label.split(' (')[0]}`, goal: goalKey, weeks: cfg.weeks, progression: cfg.accProg,
      weekPlan: weekPlan(cfg), objective: G.hint, criteria: 'Ao fim do ciclo: reinicie com as cargas novas ou ajuste o treino no montador.',
      workouts: days.map((d) => ({
        name: `${d.code} — ${d.name}`, sessionMin: cfg.minutes,
        exercises: d.exercises.map((e) => {
          const { role, ...rest } = e;
          const tech = e.tech ? TECHNIQUES[e.tech] : null;
          const rx = e.rpe ? ` Alvo ${rpeText(e.rpe, cfg.ref)}.` : '';
          return { ...rest, ...(role === 'main' || role === 'var' ? { main: role } : {}), note: `${e.note ? e.note + ' ' : ''}${tech ? `${tech.label}: ${tech.desc}` : ''}${cfg.ref === 'rir' && rx ? rx : ''}`.trim() };
        }),
      })),
    }],
  };
}
