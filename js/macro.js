// PERIODIZAÇÃO (macrociclo) — opcional, para quem quer planejar fases e integrar várias valências.
// Modelo da planilha de periodização: cada semana tem Período · Dieta · Fase · Mesociclo ·
// Microciclo · Objetivo. Aqui o usuário edita mesociclos (cada um com a lista de microciclos
// semana a semana) e o resto é derivado. Puro (sem navegador): usado pelas telas e pelos testes.
//
// macro = { id, name, goal, sport, start (segunda-feira 'AAAA-MM-DD'), event: { name, date } | null,
//           strengthDays, sportDays, diet (bool), syncDiet (bool), mesos: [meso], createdAt, updatedAt }
// meso  = { id, code, phase, focus, diet: 'bulk'|'maintain'|'cut'|'recomp'|null, micros: ['ORD', ...],
//           targets: { strength, cardio, sport, mobility }, programId?, note? }
import { addDays, diffDays, weekStart, dateKey } from './util.js';

// Microciclos (tipos de semana). vol/int: carga relativa para o gráfico; deload/taper/shock mudam a sessão.
export const MICROS = {
  INC: { label: 'Incorporação', color: '#8b95a5', vol: 0.75, int: 0.7, rpe: 7, text: 'Adaptação: volume e intensidade moderados. Técnica e cargas de referência.' },
  ORD: { label: 'Ordinário', color: '#c6f24e', vol: 1, int: 0.8, rpe: 8, text: 'Semana normal de trabalho: progrida carga ou reps como o treino indica.' },
  CHO: { label: 'Choque', color: '#ff5a1f', vol: 1.15, int: 0.9, rpe: 9, shock: true, text: 'Semana mais dura do bloco: +1 série nos exercícios principais e mais perto da falha. Sono e comida em dia.' },
  EST: { label: 'Estabilizador', color: '#38bdf8', vol: 0.7, int: 0.75, rpe: 7, deload: true, text: 'Consolida as adaptações: ~40% menos séries, cargas mantidas, longe da falha.' },
  REG: { label: 'Regenerativo', color: '#a78bfa', vol: 0.5, int: 0.6, rpe: 6, deload: true, text: 'Recuperação: metade do volume, cargas leves (−10%), nada de falha.' },
  POL: { label: 'Polimento', color: '#facc15', vol: 0.55, int: 0.95, rpe: 8, taper: true, text: 'Tapering: volume −40–50%, intensidade mantida, poucas reps rápidas. Chegue descansado.' },
  COMP: { label: 'Competitivo', color: '#ef4444', vol: 0.4, int: 1, rpe: 9.5, test: true, text: 'Semana da prova / teste: aquecimento, tentativas e só. Nada de volume extra.' },
  TRA: { label: 'Transição', color: '#64748b', vol: 0.35, int: 0.5, rpe: 5, deload: true, text: 'Pausa ativa: outras atividades, mobilidade, sem treino pesado. Recarregue a cabeça.' },
};
export const MICRO_ORDER = ['INC', 'ORD', 'CHO', 'EST', 'REG', 'POL', 'COMP', 'TRA'];

// Fases (e o período a que pertencem — colunas FASE e PERÍODO da planilha).
export const PHASES = {
  basica: { label: 'Básica', period: 'preparatorio' },
  especifica: { label: 'Específica', period: 'preparatorio' },
  pre: { label: 'Pré-competitiva', period: 'competitivo' },
  comp: { label: 'Competitiva', period: 'competitivo' },
  trans: { label: 'Transição', period: 'transicao' },
};
export const PERIODS = { preparatorio: 'Preparatório', competitivo: 'Competitivo', transicao: 'Transição' };

// Objetivo do mesociclo (coluna OBJETIVO) → objetivo no montador e perfil de carga.
export const FOCUS = {
  base: { label: 'Base / adaptação', code: 'BAS', gen: 'hipertrofia', vol: 0.8, int: 0.7 },
  hipertrofia: { label: 'Hipertrofia', code: 'HIP', gen: 'hipertrofia', vol: 1, int: 0.75 },
  forca: { label: 'Força', code: 'FOR', gen: 'forca', vol: 0.75, int: 0.9 },
  potencia: { label: 'Potência', code: 'POT', gen: 'especifico', vol: 0.6, int: 0.85 },
  pico: { label: 'Pico / teste', code: 'PIC', gen: 'forca', vol: 0.5, int: 1 },
  resistencia: { label: 'Resistência', code: 'RES', gen: 'resistencia', vol: 0.95, int: 0.6 },
  definicao: { label: 'Definição', code: 'DEF', gen: 'hipertrofia', vol: 0.85, int: 0.75 },
  transicao: { label: 'Transição', code: 'TRA', gen: null, vol: 0.35, int: 0.5 },
};

// Fase da dieta (coluna DIETA) — mesmas chaves do nutricionista (profile.goal).
export const DIETS = {
  bulk: { label: 'Bulking', short: 'Bulk', color: '#22c55e' },
  maintain: { label: 'Manutenção', short: 'Manut.', color: '#94a3b8' },
  recomp: { label: 'Recomposição', short: 'Recomp', color: '#38bdf8' },
  cut: { label: 'Cutting', short: 'Cut', color: '#f97316' },
};

// Valências acompanhadas no painel (sessões por semana), agrupando os tipos de sessão.
export const VALENCES = {
  strength: { label: 'Musculação', icon: 'train', types: ['strength'] },
  cardio: { label: 'Cardio', icon: 'run', types: ['run', 'walk', 'bike', 'swim', 'hiit'] },
  sport: { label: 'Esporte', icon: 'ball', types: ['sport'] },
  mobility: { label: 'Mobilidade', icon: 'dots', types: ['other'] },
};
export const valenceOf = (type) => Object.keys(VALENCES).find((k) => VALENCES[k].types.includes(type ?? 'strength')) ?? null;

export const MACRO_GOALS = {
  hipertrofia: { label: 'Hipertrofia', hint: 'Base de força → blocos de hipertrofia → definição (como na planilha)', icon: '💪' },
  forca: { label: 'Força', hint: 'Acumulação → intensificação → pico e teste de 1RM', icon: '🏋️' },
  emagrecimento: { label: 'Emagrecimento', hint: 'Blocos de cutting com pausas na dieta, mantendo a força', icon: '🔥' },
  esporte: { label: 'Esporte / competição', hint: 'Preparação geral → específica → polimento para a prova', icon: '🥋' },
};

// --- Datas --------------------------------------------------------------------------------

// Segunda-feira de início sugerida: a desta semana até quarta, senão a próxima.
export function defaultStart(today = dateKey()) {
  const ws = weekStart(today);
  return diffDays(today, ws) <= 2 ? ws : addDays(ws, 7);
}

// Semanas entre o início e a semana da prova (inclusive).
export const weeksUntil = (start, eventDate) => Math.floor(diffDays(weekStart(eventDate), weekStart(start)) / 7) + 1;

// --- Microciclos de um mesociclo ------------------------------------------------------------

/**
 * Sequência de semanas de um mesociclo de n semanas.
 * kind: 'intro' (começo do plano), 'load' (carga com choque e recuperação no fim),
 * 'steady' (sem choque — p.ex. definição/cutting), 'peak' (polimento + prova), 'trans'.
 */
export function microsFor(n, kind = 'load') {
  n = Math.max(1, Math.round(n));
  if (kind === 'trans') return Array(n).fill('TRA');
  if (kind === 'peak') return n === 1 ? ['COMP'] : [...Array(Math.max(0, n - 2)).fill('ORD'), 'POL', 'COMP'];
  if (n === 1) return ['ORD'];
  if (n === 2) return kind === 'intro' ? ['INC', 'ORD'] : kind === 'steady' ? ['ORD', 'EST'] : ['ORD', 'REG'];
  const work = Array(n - 1).fill('ORD');
  if (kind === 'intro') work[0] = 'INC';
  if (kind === 'load') {
    // choque na penúltima semana de carga e, em blocos longos, também no meio (ORD ORD CHO … CHO REG)
    work[n - 2] = 'CHO';
    if (n >= 6) work[Math.floor((n - 1) / 2)] = 'CHO';
  }
  return [...work, kind === 'intro' || kind === 'steady' ? 'EST' : 'REG'];
}

// Divide um segmento longo em mesociclos de 3–6 semanas (o mais iguais possível).
function splitWeeks(n, max = 6) {
  if (n <= max) return [n];
  const parts = Math.ceil(n / max);
  const base = Math.floor(n / parts);
  return Array.from({ length: parts }, (_, i) => base + (i < n % parts ? 1 : 0));
}

// --- Gerador ---------------------------------------------------------------------------------

/**
 * Segmentos [fase, foco, dieta, peso, tipo de micro] por objetivo. O peso divide as semanas
 * disponíveis; segmentos longos viram vários mesociclos.
 */
function segmentsFor(goal, weeks, hasEvent) {
  switch (goal) {
    case 'forca':
      return [
        ['basica', 'hipertrofia', 'maintain', 0.35, 'intro'],
        ['especifica', 'forca', 'maintain', 0.4, 'load'],
        ['pre', 'pico', 'maintain', 0.25, 'peak'],
      ];
    case 'emagrecimento': {
      // cutting em blocos de até 8 semanas com 1–2 semanas de pausa na dieta (manutenção)
      const segs = [['basica', 'base', 'cut', 0, 'intro']];
      let left = weeks;
      const first = Math.min(4, Math.max(2, Math.round(weeks * 0.2)));
      segs[0][3] = first; left -= first;
      while (left > 0) {
        const cut = Math.min(left, 6);
        segs.push(['especifica', 'definicao', 'cut', cut, 'steady']);
        left -= cut;
        if (left >= 4) { const br = left >= 10 ? 2 : 1; segs.push(['especifica', 'hipertrofia', 'maintain', br, 'load']); left -= br; }
      }
      return segs.map((x) => [...x.slice(0, 3), x[3] / weeks, x[4]]);
    }
    case 'esporte':
      return [
        ['basica', 'hipertrofia', 'maintain', 0.25, 'intro'],
        ['basica', 'forca', 'maintain', 0.25, 'load'],
        ['especifica', 'potencia', 'maintain', 0.3, 'load'],
        ['pre', 'potencia', 'maintain', 0.2, hasEvent ? 'peak' : 'load'],
      ];
    case 'hipertrofia':
    default:
      // planilha: FB1 (básica, força) → DES1 (específica, hipertrofia, bulking) → DES2 (definição, cutting)
      // com data (campeonato, ensaio de fotos): sempre termina em definição
      return weeks < 12 && !(hasEvent && weeks >= 8)
        ? [['basica', 'forca', 'bulk', 0.35, 'intro'], ['especifica', 'hipertrofia', 'bulk', 0.65, 'load']]
        : [['basica', 'forca', 'bulk', 0.2, 'intro'], ['especifica', 'hipertrofia', 'bulk', 0.4, 'load'], ['especifica', 'definicao', 'cut', 0.4, 'steady']];
  }
}

// Sessões por semana sugeridas para cada valência, por objetivo/foco do mesociclo.
export function defaultTargets(macro, focus, phase, dietKey) {
  const sd = macro.strengthDays ?? 4;
  const t = { strength: sd, cardio: 0, sport: 0, mobility: 0 };
  if (macro.goal === 'esporte') {
    const sp = macro.sportDays ?? 3;
    t.strength = phase === 'basica' ? Math.min(sd, 4) : phase === 'especifica' ? Math.min(sd, 3) : Math.min(sd, 2);
    t.sport = sp;
    t.cardio = phase === 'basica' ? 2 : 1;
    t.mobility = 1;
    if (macro.sport === 'corrida') { t.cardio = sp; t.sport = 0; }
  } else {
    t.cardio = dietKey === 'cut' ? (macro.goal === 'emagrecimento' ? 3 : 2) : 1;
  }
  if (focus === 'transicao') { t.strength = Math.min(t.strength, 1); t.mobility = 2; }
  return t;
}

let seq = 0;
const mid = () => `m${Date.now().toString(36)}${(seq++).toString(36)}`;

/** Gera um macrociclo a partir das respostas do assistente. */
export function buildMacro({ goal = 'hipertrofia', weeks = 20, start, event = null, sport = 'luta', strengthDays = 4, sportDays = 3, diet = true, name } = {}, id = mid) {
  const st = weekStart(start ?? defaultStart());
  const total = event?.date ? Math.max(4, weeksUntil(st, event.date)) : Math.max(4, Math.round(weeks));
  const macro = { id: id(), name: name || `${MACRO_GOALS[goal]?.label ?? 'Plano'} — ${total} semanas`, goal, sport, start: st, event: event?.date ? { name: event.name || 'Prova', date: event.date } : null, strengthDays, sportDays, diet: !!diet, syncDiet: false, mesos: [], createdAt: Date.now() };
  const segs = segmentsFor(goal, total, !!event?.date);
  // distribui as semanas pelos pesos (mín. 2 por segmento; a sobra vai para o maior)
  let alloc = segs.map((x) => Math.max(1, Math.round(x[3] * total)));
  while (alloc.reduce((a, b) => a + b, 0) > total) { const i = alloc.indexOf(Math.max(...alloc)); alloc[i]--; }
  while (alloc.reduce((a, b) => a + b, 0) < total) { const i = alloc.indexOf(Math.max(...alloc)); alloc[i]++; }
  const count = {};
  segs.forEach(([phase, focus, dietKey, , kind], i) => {
    // pico: o último mesociclo (até 4 semanas) leva polimento + prova; o que sobra antes é carga
    const parts = kind === 'peak' && alloc[i] > 6 ? [...splitWeeks(alloc[i] - 4), 4] : splitWeeks(alloc[i], goal === 'hipertrofia' ? 8 : 6);
    parts.forEach((n, j) => {
      const last = j === parts.length - 1;
      const k = kind === 'intro' && j > 0 ? 'load' : kind === 'peak' && !last ? 'load' : kind;
      const code = `${FOCUS[focus].code}${(count[focus] = (count[focus] ?? 0) + 1)}`;
      macro.mesos.push({
        id: id(), code, phase, focus, diet: diet ? dietKey : null,
        micros: microsFor(n, k),
        targets: defaultTargets(macro, focus, phase, dietKey),
      });
    });
  });
  // prova sem pico (hipertrofia/emagrecimento): a última semana vira polimento
  if (event?.date && !macro.mesos.some((m) => m.micros.includes('COMP'))) {
    const last = macro.mesos[macro.mesos.length - 1];
    last.micros[last.micros.length - 1] = 'POL';
  }
  return macro;
}

// --- Leitura ----------------------------------------------------------------------------------

export const totalWeeks = (macro) => (macro?.mesos ?? []).reduce((a, m) => a + m.micros.length, 0);
export const endDate = (macro) => addDays(macro.start, totalWeeks(macro) * 7 - 1);

// Objetivo da semana (coluna OBJETIVO): deload nas semanas de recuperação.
export const weekObjective = (focus, micro) => (MICROS[micro]?.deload && focus !== 'transicao' ? 'Deload' : MICROS[micro]?.test ? 'Prova / teste' : FOCUS[focus]?.label ?? '');

/** Todas as semanas (linhas da planilha). */
export function macroWeeks(macro) {
  const out = [];
  if (!macro) return out;
  macro.mesos.forEach((m, mi) => {
    m.micros.forEach((micro, wi) => {
      const i = out.length;
      const F = FOCUS[m.focus] ?? FOCUS.hipertrofia;
      const M = MICROS[micro] ?? MICROS.ORD;
      out.push({
        index: i, n: i + 1, start: addDays(macro.start, i * 7), meso: m, mesoIndex: mi, weekInMeso: wi + 1,
        micro, phase: m.phase, period: PHASES[m.phase]?.period ?? 'preparatorio', diet: m.diet, focus: m.focus,
        objective: weekObjective(m.focus, micro),
        volume: Math.round(F.vol * M.vol * 100) / 100, intensity: Math.round(F.int * M.int * 100) / 100,
      });
    });
  });
  return out;
}

/** Semana do plano que contém a data (null antes do início / depois do fim). */
export function macroWeek(macro, date = dateKey()) {
  if (!macro?.mesos?.length) return null;
  const i = Math.floor(diffDays(weekStart(date), weekStart(macro.start)) / 7);
  const ws = macroWeeks(macro);
  if (i < 0 || i >= ws.length) return null;
  return { ...ws[i], total: ws.length };
}

/** Situação do plano na data: 'none' | 'before' | 'running' | 'done'. */
export function macroStatus(macro, date = dateKey()) {
  if (!macro?.mesos?.length) return 'none';
  if (date < macro.start) return 'before';
  return date > endDate(macro) ? 'done' : 'running';
}

// Próxima mudança relevante (mesociclo/dieta) a partir da semana atual.
export function nextChange(macro, date = dateKey()) {
  const w = macroWeek(macro, date);
  if (!w) return null;
  const ws = macroWeeks(macro);
  const nx = ws.slice(w.index + 1).find((x) => x.mesoIndex !== w.mesoIndex);
  if (!nx) return null;
  return { ...nx, inWeeks: nx.index - w.index, dietChange: nx.diet && nx.diet !== w.diet };
}

// Sessões feitas na semana por valência (sessions: as concluídas na semana).
export function valenceCounts(sessions) {
  const out = Object.fromEntries(Object.keys(VALENCES).map((k) => [k, 0]));
  for (const x of sessions) { const v = valenceOf(x.type); if (v) out[v]++; }
  return out;
}

// Ajuste da sessão de musculação pela semana do plano.
export function sessionMods(macro, date) {
  const w = macroWeek(macro, date);
  if (!w) return null;
  const M = MICROS[w.micro];
  return { week: w.n, total: w.total, weekInMeso: w.weekInMeso, code: w.meso.code, micro: w.micro, deload: !!M.deload, taper: !!M.taper, shock: !!M.shock, test: !!M.test, rpe: M.rpe, mesoId: w.meso.id, programId: w.meso.programId ?? null };
}

// A dieta do perfil difere da fase da dieta planejada para a semana?
export function dietMismatch(macro, profileGoal, date) {
  const w = macroWeek(macro, date);
  if (!w?.diet || !profileGoal) return null;
  return w.diet !== profileGoal ? { want: w.diet, have: profileGoal } : null;
}

// Diretrizes por semana (weekPlan do programa) a partir dos microciclos de um mesociclo.
export function weekPlanFromMicros(micros, { main = false } = {}) {
  const out = [];
  micros.forEach((code, i) => {
    const M = MICROS[code] ?? MICROS.ORD;
    const w = i + 1;
    const rpe = String(main ? Math.min(9.5, M.rpe) : M.rpe);
    const text = `${M.label}: ${M.text}`;
    const prev = out[out.length - 1];
    if (prev && prev.micro === code) { prev.to = w; return; }
    out.push({ from: w, to: w, rpe, text, micro: code, ...(M.deload || M.taper ? { deload: true } : {}), ...(M.test ? { test: true } : {}) });
  });
  return out;
}

// Mesociclo novo (botão "adicionar") herdando do último.
export function newMeso(macro, after = macro.mesos[macro.mesos.length - 1], id = mid) {
  const focus = after?.focus ?? 'hipertrofia';
  const count = macro.mesos.filter((m) => m.focus === focus).length + 1;
  const phase = after?.phase ?? 'basica';
  const diet = macro.diet ? after?.diet ?? 'maintain' : null;
  return { id: id(), code: `${FOCUS[focus].code}${count}`, phase, focus, diet, micros: microsFor(4, 'load'), targets: defaultTargets(macro, focus, phase, diet) };
}
