// Base do montador de treino: metadados dos exercícios, marcos de volume por grupo muscular,
// objetivos, divisões, esportes e técnicas avançadas.
//
// Marcos de volume (séries semanais diretas, aproximados de Israetel/RP e Schoenfeld 2017):
//  mv  — manutenção · mev — mínimo efetivo · mav — faixa adaptativa (ideal) · mrv — máximo recuperável.
// Séries de exercícios em que o grupo é secundário contam 0,5 (mesma regra do resto do app).

export const LANDMARKS = {
  peito: { mv: 6, mev: 8, mav: [12, 20], mrv: 22, normal: 12, foco: 18 },
  costas: { mv: 6, mev: 10, mav: [14, 22], mrv: 25, normal: 14, foco: 20 },
  ombros: { mv: 6, mev: 8, mav: [16, 22], mrv: 26, normal: 12, foco: 18 },
  biceps: { mv: 5, mev: 8, mav: [14, 20], mrv: 26, normal: 10, foco: 16 },
  triceps: { mv: 4, mev: 6, mav: [10, 14], mrv: 18, normal: 9, foco: 14 },
  antebraco: { mv: 0, mev: 2, mav: [10, 20], mrv: 25, normal: 4, foco: 10 },
  trapezio: { mv: 0, mev: 4, mav: [12, 20], mrv: 26, normal: 5, foco: 12 },
  quadriceps: { mv: 6, mev: 8, mav: [12, 18], mrv: 20, normal: 12, foco: 16 },
  posterior: { mv: 4, mev: 6, mav: [10, 16], mrv: 20, normal: 9, foco: 14 },
  gluteos: { mv: 0, mev: 4, mav: [8, 12], mrv: 16, normal: 6, foco: 12 },
  panturrilha: { mv: 6, mev: 8, mav: [12, 16], mrv: 20, normal: 8, foco: 14 },
  abdomen: { mv: 0, mev: 4, mav: [12, 20], mrv: 25, normal: 6, foco: 12 },
  pescoco: { mv: 0, mev: 4, mav: [8, 12], mrv: 16, normal: 6, foco: 10 },
};
export const MUSCLE_ORDER = ['peito', 'costas', 'ombros', 'trapezio', 'biceps', 'triceps', 'antebraco', 'abdomen', 'quadriceps', 'posterior', 'gluteos', 'panturrilha', 'pescoco'];
export const BIG = new Set(['peito', 'costas', 'quadriceps', 'posterior']);

export const PRIORITIES = [
  ['off', 'Não treinar', 'Sem séries diretas'],
  ['manter', 'Manter', 'Volume de manutenção'],
  ['normal', 'Normal', 'Entre o mínimo efetivo e o ideal'],
  ['foco', 'Foco', 'Volume alto, no início do treino'],
];

export const LEVELS = {
  iniciante: { label: 'Iniciante', hint: 'Menos de 1 ano treinando sério', mult: 0.75 },
  intermediario: { label: 'Intermediário', hint: '1 a 3 anos', mult: 1 },
  avancado: { label: 'Avançado', hint: '3+ anos, perto do seu limite genético', mult: 1.15 },
};

// Objetivos. reps: faixas por tipo; rest em segundos; volMult escala o volume acessório.
export const GOALS = {
  hipertrofia: {
    label: 'Hipertrofia', hint: 'Massa muscular: volume por grupo, perto da falha', icon: '💪',
    main: false, reps: { c: '6-10', i: '10-15' }, rpe: { c: '7-9', i: '8-10' }, rest: { c: 120, i: 75 }, volMult: 1,
  },
  forca: {
    label: 'Força', hint: 'Ficar mais forte em 1 ou mais levantamentos foco', icon: '🏋️',
    main: true, mainReps: '3', backReps: '5', reps: { c: '5-8', i: '8-12' }, rpe: { c: '7-8', i: '8-9' }, rest: { main: 210, c: 150, i: 90 }, volMult: 0.7,
  },
  powerbuilding: {
    label: 'Híbrido (powerbuilding)', hint: 'Força nos básicos + hipertrofia no resto', icon: '⚡',
    main: true, mainReps: '5', backReps: '8', reps: { c: '6-10', i: '10-15' }, rpe: { c: '7-9', i: '8-10' }, rest: { main: 180, c: 120, i: 75 }, volMult: 0.85,
  },
  especifico: {
    label: 'Específico (esporte)', hint: 'Força, potência e prevenção para o seu esporte', icon: '🥋',
    main: true, power: true, mainReps: '4', backReps: '6', reps: { c: '6-8', i: '10-12' }, rpe: { c: '7-8', i: '8-9' }, rest: { main: 180, c: 120, i: 75 }, volMult: 0.75,
  },
  resistencia: {
    label: 'Resistência muscular', hint: 'Mais reps, pouco descanso, condicionamento', icon: '🔥',
    main: false, reps: { c: '12-15', i: '15-20' }, rpe: { c: '7-8', i: '8-9' }, rest: { c: 60, i: 45 }, volMult: 0.9,
  },
};

// Esportes (objetivo específico): prioridades e exercícios de potência.
export const SPORTS = {
  luta: {
    label: 'Luta (jiu-jitsu, MMA, judô)', power: ['power-clean', 'kettlebell-swing'],
    focus: { costas: 'foco', antebraco: 'foco', posterior: 'foco', trapezio: 'normal', pescoco: 'normal', abdomen: 'foco', gluteos: 'normal', biceps: 'normal' },
    lifts: ['levantamento-terra', 'barra-fixa', 'agachamento'],
  },
  corrida: {
    label: 'Corrida / endurance', power: ['salto-vertical'],
    focus: { quadriceps: 'foco', posterior: 'foco', gluteos: 'foco', panturrilha: 'foco', abdomen: 'normal', peito: 'manter', ombros: 'manter', biceps: 'manter', triceps: 'manter', trapezio: 'off', antebraco: 'off' },
    lifts: ['agachamento', 'levantamento-terra'],
  },
  coletivo: {
    label: 'Futebol, basquete, vôlei', power: ['salto-vertical', 'kettlebell-swing'],
    focus: { quadriceps: 'foco', posterior: 'foco', gluteos: 'foco', panturrilha: 'normal', abdomen: 'normal', biceps: 'manter', triceps: 'manter', antebraco: 'off' },
    lifts: ['agachamento', 'levantamento-terra', 'supino-reto'],
  },
  geral: {
    label: 'Atleta geral / funcional', power: ['power-clean', 'salto-vertical'],
    focus: { costas: 'normal', posterior: 'foco', gluteos: 'normal', abdomen: 'foco' },
    lifts: ['agachamento', 'levantamento-terra', 'supino-reto', 'barra-fixa'],
  },
};

// Equipamentos. Peso corporal sempre disponível.
export const EQUIP = [
  ['B', 'Barra + anilhas', 'Rack / gaiola, banco'],
  ['H', 'Halteres', ''],
  ['M', 'Máquinas', 'Leg press, extensora, flexora, peck deck…'],
  ['P', 'Polia / cabos', 'Crossover, puxada, remada baixa'],
  ['S', 'Smith', ''],
  ['K', 'Kettlebell', ''],
  ['F', 'Barra fixa / paralelas', ''],
];
export const EQUIP_PRESETS = {
  completa: ['B', 'H', 'M', 'P', 'S', 'K', 'F'],
  basica: ['B', 'H', 'P', 'F'],
  casa: ['H', 'F'],
};

// Metadados por exercício: [equipamentos (um basta), tipo c/i, padrão, flags]
// flags: m = pode ser levantamento foco (força) · h = bom para cargas altas · p = potência
// padrões: squat, hinge, hpush, vpush, hpull, vpull, lunge, glute, arm, raise, rear, core, calf, carry, neck, power
const X = {
  'supino-reto': ['B', 'c', 'hpush', 'mh'],
  'supino-reto-halter': ['H', 'c', 'hpush', ''],
  'supino-inclinado': ['B', 'c', 'hpush', 'mh'],
  'supino-inclinado-halter': ['H', 'c', 'hpush', ''],
  'supino-declinado': ['B', 'c', 'hpush', 'h'],
  'supino-pausado': ['B', 'c', 'hpush', 'h'],
  'supino-spoto': ['B', 'c', 'hpush', 'h'],
  'supino-fechado': ['B', 'c', 'hpush', 'h'],
  'chest-press': ['M', 'c', 'hpush', ''],
  'crucifixo': ['H', 'i', 'fly', ''],
  'crossover': ['P', 'i', 'fly', ''],
  'peck-deck': ['M', 'i', 'fly', ''],
  'flexao': ['', 'c', 'hpush', ''],
  'paralelas': ['F', 'c', 'hpush', 'h'],
  'barra-fixa': ['F', 'c', 'vpull', 'mh'],
  'barra-supinada': ['F', 'c', 'vpull', 'h'],
  'barra-neutra': ['F', 'c', 'vpull', 'h'],
  'puxada-frente': ['P', 'c', 'vpull', ''],
  'puxada-triangulo': ['P', 'c', 'vpull', ''],
  'puxada-neutra': ['P', 'c', 'vpull', ''],
  'puxada-supinada': ['P', 'c', 'vpull', ''],
  'remada-curvada': ['B', 'c', 'hpull', 'mh'],
  'remada-pendlay': ['B', 'c', 'hpull', 'h'],
  'remada-unilateral': ['H', 'c', 'hpull', ''],
  'remada-baixa': ['P', 'c', 'hpull', ''],
  'remada-cavalinho': ['B', 'c', 'hpull', 'h'],
  'remada-apoio': ['MH', 'c', 'hpull', ''],
  'remada-maquina': ['M', 'c', 'hpull', ''],
  'pulldown': ['P', 'i', 'pullover', ''],
  'levantamento-terra': ['B', 'c', 'hinge', 'mh'],
  'terra-deficit': ['B', 'c', 'hinge', 'h'],
  'terra-pausado': ['B', 'c', 'hinge', 'h'],
  'rack-pull': ['B', 'c', 'hinge', 'h'],
  'rdl': ['B', 'c', 'hinge', 'h'],
  'stiff': ['BH', 'c', 'hinge', ''],
  'good-morning': ['B', 'c', 'hinge', ''],
  'rdl-unilateral': ['H', 'c', 'hinge', ''],
  'extensao-lombar': ['M', 'i', 'hinge', ''],
  'mesa-flexora': ['M', 'i', 'curl', ''],
  'cadeira-flexora': ['M', 'i', 'curl', ''],
  'flexora-nordica': ['', 'i', 'curl', ''],
  'hip-thrust': ['BM', 'c', 'glute', 'mh'],
  'abducao': ['M', 'i', 'glute', ''],
  'gluteo-polia': ['P', 'i', 'glute', ''],
  'kettlebell-swing': ['K', 'c', 'power', 'p'],
  'power-clean': ['B', 'c', 'power', 'p'],
  'salto-vertical': ['', 'c', 'power', 'p'],
  'push-press': ['B', 'c', 'vpush', 'hp'],
  'arranco': ['B', 'c', 'power', 'p'],
  'arremesso': ['B', 'c', 'power', 'p'],
  'arranco-potencia': ['B', 'c', 'power', 'p'],
  'puxada-arranco': ['B', 'c', 'hinge', 'h'],
  'puxada-arremesso': ['B', 'c', 'hinge', 'h'],
  'jerk': ['B', 'c', 'vpush', 'hp'],
  'agachamento-overhead': ['B', 'c', 'squat', ''],
  'desenvolvimento': ['B', 'c', 'vpush', 'mh'],
  'desenvolvimento-halter': ['H', 'c', 'vpush', ''],
  'desenvolvimento-maquina': ['M', 'c', 'vpush', ''],
  'elevacao-lateral': ['H', 'i', 'raise', ''],
  'elevacao-lateral-polia': ['P', 'i', 'raise', ''],
  'elevacao-lateral-maquina': ['M', 'i', 'raise', ''],
  'elevacao-frontal': ['H', 'i', 'raise', ''],
  'crucifixo-inverso': ['H', 'i', 'rear', ''],
  'pec-deck-inverso': ['M', 'i', 'rear', ''],
  'face-pull': ['P', 'i', 'rear', ''],
  'encolhimento': ['BH', 'i', 'shrug', ''],
  'rosca-direta': ['B', 'i', 'arm', ''],
  'rosca-alternada': ['H', 'i', 'arm', ''],
  'rosca-martelo': ['H', 'i', 'arm', ''],
  'rosca-scott': ['BM', 'i', 'arm', ''],
  'rosca-polia': ['P', 'i', 'arm', ''],
  'rosca-inclinada': ['H', 'i', 'arm', ''],
  'rosca-bayesian': ['P', 'i', 'arm', ''],
  'triceps-polia': ['P', 'i', 'arm', ''],
  'triceps-corda': ['P', 'i', 'arm', ''],
  'triceps-frances': ['H', 'i', 'arm', ''],
  'triceps-testa': ['B', 'i', 'arm', ''],
  'triceps-overhead-polia': ['P', 'i', 'arm', ''],
  'mergulho-banco': ['', 'i', 'arm', ''],
  'rosca-punho': ['HB', 'i', 'grip', ''],
  'rosca-inversa': ['B', 'i', 'grip', ''],
  'farmer-walk': ['HK', 'c', 'carry', ''],
  'dead-hang': ['F', 'i', 'grip', ''],
  'plate-pinch': ['B', 'i', 'grip', ''],
  'agachamento': ['B', 'c', 'squat', 'mh'],
  'agachamento-frontal': ['B', 'c', 'squat', 'mh'],
  'agachamento-pausado': ['B', 'c', 'squat', 'h'],
  'agachamento-smith': ['S', 'c', 'squat', ''],
  'hack': ['M', 'c', 'squat', ''],
  'leg-press': ['M', 'c', 'squat', ''],
  'agachamento-sumo': ['HK', 'c', 'squat', ''],
  'cadeira-extensora': ['M', 'i', 'ext', ''],
  'cadeira-adutora': ['M', 'i', 'adduct', ''],
  'afundo': ['H', 'c', 'lunge', ''],
  'bulgaro': ['H', 'c', 'lunge', ''],
  'panturrilha-pe': ['MS', 'i', 'calf', ''],
  'panturrilha-sentado': ['M', 'i', 'calf', ''],
  'panturrilha-leg': ['M', 'i', 'calf', ''],
  'panturrilha-unilateral-halter': ['H', 'i', 'calf', ''],
  'abdominal-crunch': ['', 'i', 'core', ''],
  'abdominal-polia': ['P', 'i', 'core', ''],
  'elevacao-pernas': ['', 'i', 'core', ''],
  'prancha': ['', 'i', 'core', ''],
  'roda': ['', 'i', 'core', ''],
  'pallof': ['P', 'i', 'core', ''],
  'pescoco': ['', 'i', 'neck', ''],
  'pescoco-iso': ['', 'i', 'neck', ''],
};
export const GEN_META = Object.fromEntries(Object.entries(X).map(([id, [eq, t, pat, fl]]) => [id, { id, eq: eq.split(''), type: t, pattern: pat, main: fl.includes('m'), heavy: fl.includes('h'), power: fl.includes('p') }]));

// Ordem de preferência por grupo (melhor estímulo/fadiga primeiro). c = compostos, i = isolados.
export const RANK = {
  peito: { c: ['supino-inclinado-halter', 'supino-reto', 'supino-reto-halter', 'chest-press', 'supino-inclinado', 'paralelas', 'flexao'], i: ['peck-deck', 'crossover', 'crucifixo'] },
  costas: { c: ['puxada-frente', 'remada-apoio', 'barra-fixa', 'remada-baixa', 'remada-unilateral', 'puxada-neutra', 'remada-curvada', 'remada-maquina', 'barra-neutra', 'remada-cavalinho', 'puxada-supinada'], i: ['pulldown'] },
  ombros: { c: ['desenvolvimento-halter', 'desenvolvimento-maquina', 'desenvolvimento'], i: ['elevacao-lateral-polia', 'elevacao-lateral', 'elevacao-lateral-maquina', 'pec-deck-inverso', 'crucifixo-inverso', 'face-pull'] },
  trapezio: { c: [], i: ['encolhimento', 'face-pull'] },
  biceps: { c: [], i: ['rosca-inclinada', 'rosca-polia', 'rosca-direta', 'rosca-bayesian', 'rosca-alternada', 'rosca-scott', 'rosca-martelo'] },
  triceps: { c: ['supino-fechado', 'paralelas'], i: ['triceps-overhead-polia', 'triceps-corda', 'triceps-polia', 'triceps-frances', 'triceps-testa', 'mergulho-banco'] },
  antebraco: { c: ['farmer-walk'], i: ['rosca-punho', 'rosca-inversa', 'dead-hang', 'plate-pinch'] },
  quadriceps: { c: ['hack', 'agachamento', 'leg-press', 'agachamento-smith', 'bulgaro', 'agachamento-frontal', 'afundo', 'agachamento-sumo'], i: ['cadeira-extensora'] },
  posterior: { c: ['rdl', 'stiff', 'levantamento-terra', 'rdl-unilateral', 'good-morning'], i: ['mesa-flexora', 'cadeira-flexora', 'flexora-nordica'] },
  gluteos: { c: ['hip-thrust', 'bulgaro'], i: ['abducao', 'gluteo-polia', 'extensao-lombar'] },
  panturrilha: { c: [], i: ['panturrilha-pe', 'panturrilha-sentado', 'panturrilha-leg', 'panturrilha-unilateral-halter'] },
  abdomen: { c: [], i: ['abdominal-polia', 'elevacao-pernas', 'roda', 'abdominal-crunch', 'pallof', 'prancha'] },
  pescoco: { c: [], i: ['pescoco', 'pescoco-iso'] },
};

// Levantamentos que podem ser foco de força, com padrão e variações para o dia de volume.
export const FOCUS_LIFTS = {
  agachamento: { pattern: 'squat', muscle: 'quadriceps', vars: ['agachamento-pausado', 'agachamento-frontal'] },
  'supino-reto': { pattern: 'hpush', muscle: 'peito', vars: ['supino-pausado', 'supino-spoto', 'supino-fechado'] },
  'levantamento-terra': { pattern: 'hinge', muscle: 'posterior', vars: ['terra-deficit', 'terra-pausado', 'rdl'] },
  desenvolvimento: { pattern: 'vpush', muscle: 'ombros', vars: ['push-press', 'desenvolvimento-halter'] },
  'barra-fixa': { pattern: 'vpull', muscle: 'costas', vars: ['barra-neutra', 'puxada-frente'] },
  'remada-curvada': { pattern: 'hpull', muscle: 'costas', vars: ['remada-pendlay', 'remada-apoio'] },
  'agachamento-frontal': { pattern: 'squat', muscle: 'quadriceps', vars: ['agachamento-pausado'] },
  'supino-inclinado': { pattern: 'hpush', muscle: 'peito', vars: ['supino-inclinado-halter'] },
  'hip-thrust': { pattern: 'glute', muscle: 'gluteos', vars: ['hip-thrust'] },
};

// Divisões por dias/semana. Cada dia = grupos musculares treinados (ordem = prioridade natural).
const FB = ['quadriceps', 'peito', 'costas', 'posterior', 'ombros', 'gluteos', 'biceps', 'triceps', 'panturrilha', 'abdomen', 'trapezio', 'antebraco', 'pescoco'];
const UP = ['peito', 'costas', 'ombros', 'biceps', 'triceps', 'trapezio', 'antebraco', 'pescoco'];
const LO = ['quadriceps', 'posterior', 'gluteos', 'panturrilha', 'abdomen'];
const PUSH = ['peito', 'ombros', 'triceps'];
const PULL = ['costas', 'biceps', 'ombros', 'trapezio', 'antebraco', 'pescoco'];
const LEGS = ['quadriceps', 'posterior', 'gluteos', 'panturrilha', 'abdomen'];
const D = (code, name, muscles) => ({ code, name, muscles });
export const SPLITS = {
  fb2: { label: 'Corpo todo', days: 2, desc: 'Cada grupo 2× por semana.', d: [D('A', 'Corpo todo A', FB), D('B', 'Corpo todo B', FB)] },
  ul2: { label: 'Superior / Inferior', days: 2, desc: 'Cada grupo 1× por semana, sessões mais focadas.', d: [D('A', 'Superior', UP), D('B', 'Inferior', LO)] },
  fb3: { label: 'Corpo todo', days: 3, desc: 'Frequência 3× — ótimo para iniciantes e força.', d: [D('A', 'Corpo todo A', FB), D('B', 'Corpo todo B', FB), D('C', 'Corpo todo C', FB)] },
  ppl3: { label: 'Push / Pull / Legs', days: 3, desc: 'Empurrar, puxar e pernas, 1× por semana cada.', d: [D('A', 'Push', PUSH), D('B', 'Pull', PULL), D('C', 'Legs', LEGS)] },
  ulf3: { label: 'Superior / Inferior / Corpo todo', days: 3, desc: 'Frequência ~2× com 3 dias.', d: [D('A', 'Superior', UP), D('B', 'Inferior', LO), D('C', 'Corpo todo', FB)] },
  ul4: { label: 'Superior / Inferior', days: 4, desc: 'O clássico: cada grupo 2× por semana.', d: [D('A', 'Superior A', UP), D('B', 'Inferior A', LO), D('C', 'Superior B', UP), D('D', 'Inferior B', LO)] },
  fb4: { label: 'Corpo todo', days: 4, desc: 'Sessões curtas com alta frequência.', d: [D('A', 'Corpo todo A', FB), D('B', 'Corpo todo B', FB), D('C', 'Corpo todo C', FB), D('D', 'Corpo todo D', FB)] },
  abcd: { label: 'ABCD', days: 4, desc: 'Peito/tríceps · costas/bíceps · pernas · ombros/braços.', d: [D('A', 'Peito e tríceps', ['peito', 'triceps', 'abdomen']), D('B', 'Costas e bíceps', ['costas', 'biceps', 'trapezio', 'antebraco']), D('C', 'Pernas', LEGS), D('D', 'Ombros e braços', ['ombros', 'trapezio', 'biceps', 'triceps', 'pescoco'])] },
  ulppl: { label: 'Superior / Inferior + PPL', days: 5, desc: 'Frequência ~2× com sessões focadas.', d: [D('A', 'Superior', UP), D('B', 'Inferior', LO), D('C', 'Push', PUSH), D('D', 'Pull', PULL), D('E', 'Legs', LEGS)] },
  abcde: { label: 'ABCDE', days: 5, desc: 'Um grupo grande por dia (1× por semana).', d: [D('A', 'Peito', ['peito', 'triceps']), D('B', 'Costas', ['costas', 'trapezio', 'antebraco']), D('C', 'Pernas', LEGS), D('D', 'Ombros', ['ombros', 'trapezio', 'pescoco', 'abdomen']), D('E', 'Braços', ['biceps', 'triceps', 'antebraco'])] },
  ppl6: { label: 'Push / Pull / Legs 2×', days: 6, desc: 'Alta frequência e volume — para avançados.', d: [D('A', 'Push A', PUSH), D('B', 'Pull A', PULL), D('C', 'Legs A', LEGS), D('D', 'Push B', PUSH), D('E', 'Pull B', PULL), D('F', 'Legs B', LEGS)] },
  ul6: { label: 'Superior / Inferior 3×', days: 6, desc: 'Cada grupo 3× por semana.', d: [D('A', 'Superior A', UP), D('B', 'Inferior A', LO), D('C', 'Superior B', UP), D('D', 'Inferior B', LO), D('E', 'Superior C', UP), D('F', 'Inferior C', LO)] },
};
Object.assign(SPLITS, {
  ab2: { label: 'Push / Pull com pernas', days: 2, desc: 'Empurrar + quadríceps e puxar + posterior.', d: [D('A', 'Push e quadríceps', ['peito', 'quadriceps', 'ombros', 'triceps', 'abdomen']), D('B', 'Pull e posterior', ['costas', 'posterior', 'gluteos', 'biceps', 'panturrilha', 'trapezio', 'antebraco', 'pescoco'])] },
  abc3: { label: 'ABC', days: 3, desc: 'Peito/tríceps · costas/bíceps · pernas/ombros.', d: [D('A', 'Peito e tríceps', ['peito', 'triceps', 'abdomen']), D('B', 'Costas e bíceps', ['costas', 'biceps', 'trapezio', 'antebraco', 'pescoco']), D('C', 'Pernas e ombros', ['quadriceps', 'posterior', 'ombros', 'gluteos', 'panturrilha'])] },
  pplbr4: { label: 'PPL + Braços', days: 4, desc: 'Push, pull, legs e um dia só de braços e deltoide.', d: [D('A', 'Push', PUSH), D('B', 'Pull', PULL), D('C', 'Legs', LEGS), D('D', 'Braços', ['biceps', 'triceps', 'antebraco', 'ombros'])] },
  pplfb4: { label: 'PPL + Corpo todo', days: 4, desc: 'Três dias focados e um que repete tudo.', d: [D('A', 'Push', PUSH), D('B', 'Pull', PULL), D('C', 'Legs', LEGS), D('D', 'Corpo todo', FB)] },
  tm4: { label: 'Torso / Membros', days: 4, desc: 'Braços vão para o dia de pernas: chegam descansados.', d: ['A', 'B'].flatMap((v, i) => [D(i ? 'C' : 'A', `Torso ${v}`, ['peito', 'costas', 'ombros', 'trapezio', 'pescoco']), D(i ? 'D' : 'B', `Membros ${v}`, ['quadriceps', 'posterior', 'biceps', 'triceps', 'gluteos', 'panturrilha', 'antebraco', 'abdomen'])]) },
  pp4: { label: 'Push / Pull 2×', days: 4, desc: 'Pernas divididas entre empurrar (quadríceps) e puxar (posterior).', d: ['A', 'B'].flatMap((v, i) => [D(i ? 'C' : 'A', `Push ${v}`, ['peito', 'quadriceps', 'ombros', 'triceps', 'panturrilha']), D(i ? 'D' : 'B', `Pull ${v}`, ['costas', 'posterior', 'biceps', 'gluteos', 'trapezio', 'antebraco', 'abdomen', 'pescoco'])]) },
  glut4: { label: 'Ênfase em glúteos e pernas', days: 4, desc: 'Três dias de inferior com ângulos diferentes e um de superior.', d: [D('A', 'Glúteo e posterior', ['gluteos', 'posterior', 'panturrilha', 'abdomen']), D('B', 'Superior', UP), D('C', 'Quadríceps e glúteo', ['quadriceps', 'gluteos', 'panturrilha']), D('D', 'Corpo todo', FB)] },
  pplul5: { label: 'PPL + Superior / Inferior', days: 5, desc: 'Começa com os dias focados e fecha com dois amplos.', d: [D('A', 'Push', PUSH), D('B', 'Pull', PULL), D('C', 'Legs', LEGS), D('D', 'Superior', UP), D('E', 'Inferior', LO)] },
  pplbr5: { label: 'PPL + Superior + Braços', days: 5, desc: 'Tronco 2× e um dia extra para braços.', d: [D('A', 'Push', PUSH), D('B', 'Pull', PULL), D('C', 'Legs', LEGS), D('D', 'Superior', UP), D('E', 'Braços', ['biceps', 'triceps', 'antebraco', 'ombros'])] },
  sup5: { label: 'Superior 3× / Inferior 2×', days: 5, desc: 'Para quem quer priorizar o tronco.', d: [D('A', 'Superior A', UP), D('B', 'Inferior A', LO), D('C', 'Superior B', UP), D('D', 'Inferior B', LO), D('E', 'Superior C', UP)] },
  fb5: { label: 'Corpo todo', days: 5, desc: 'Um pouco de tudo todo dia: pouco volume por sessão.', d: ['A', 'B', 'C', 'D', 'E'].map((v) => D(v, `Corpo todo ${v}`, FB)) },
  arnold6: { label: 'Peito e costas / Ombros e braços / Pernas', days: 6, desc: 'Antagonistas juntos, 2× por semana.', d: ['A', 'B'].flatMap((v, i) => [D(i ? 'D' : 'A', `Peito e costas ${v}`, ['peito', 'costas', 'abdomen']), D(i ? 'E' : 'B', `Ombros e braços ${v}`, ['ombros', 'biceps', 'triceps', 'antebraco', 'trapezio', 'pescoco']), D(i ? 'F' : 'C', `Pernas ${v}`, ['quadriceps', 'posterior', 'gluteos', 'panturrilha'])]) },
  abc6: { label: 'ABC 2×', days: 6, desc: 'Peito/tríceps · costas/bíceps · pernas/ombros, duas vezes.', d: ['A', 'B'].flatMap((v, i) => [D(i ? 'D' : 'A', `Peito e tríceps ${v}`, ['peito', 'triceps', 'abdomen']), D(i ? 'E' : 'B', `Costas e bíceps ${v}`, ['costas', 'biceps', 'trapezio', 'antebraco', 'pescoco']), D(i ? 'F' : 'C', `Pernas e ombros ${v}`, ['quadriceps', 'posterior', 'ombros', 'gluteos', 'panturrilha'])]) },
});
export const splitsFor = (days) => Object.entries(SPLITS).filter(([, s]) => s.days === days).map(([k]) => k);

// Técnicas avançadas (glossário das planilhas + clássicos).
export const TECHNIQUES = {
  drop: { label: 'Drop set', short: 'Drop', desc: 'Na última série, reduza a carga ~20% e continue sem descanso até a falha.' },
  restpause: { label: 'Rest-pause', short: 'RnP', desc: 'Após a última série, 10–15 s de pausa e mais reps com a mesma carga (2 mini-séries).' },
  myo: { label: 'Myo-reps', short: 'Myo', desc: 'Série de ativação (12–20 reps) + mini-séries de 3–5 reps com 5 respirações de pausa.' },
  preexaustao: { label: 'Pré-exaustão', short: 'Pré', desc: 'Isolado do grupo foco antes do composto, em bi-set (sem descanso entre os dois).' },
  biset: { label: 'Bi-set / superset', short: 'Bi-set', desc: 'Dois exercícios seguidos (antagonistas ou braços/core) e descanso só no fim — economiza tempo.' },
  cluster: { label: 'Cluster', short: 'Cluster', desc: 'Divida a série em blocos curtos (ex.: 4+4+4) com 15–20 s de pausa, mesma carga.' },
  piramide: { label: 'Pirâmide', short: 'Pirâmide', desc: 'Sobe a carga e desce as reps a cada série (ex.: 12 → 10 → 8).' },
  falha: { label: 'Falha na última', short: 'Falha', desc: 'Última série até a falha técnica (isolados e máquinas).' },
  negativa: { label: 'Negativas', short: 'Neg.', desc: 'Última série com excêntrica lenta (3–5 s) ou negativas assistidas.' },
};

export const REFERENCES = {
  rpe: { label: 'RPE', hint: 'Esforço de 1 a 10 (10 = falha). Ideal para hipertrofia e autorregulação.' },
  rir: { label: 'RIR', hint: 'Reps na reserva (RPE 8 = 2 RIR). Mesma lógica do RPE, só muda a leitura.' },
  pct: { label: '%RM', hint: 'Carga em % do seu 1RM. Ideal para força nos levantamentos foco.' },
  hibrido: { label: 'Híbrido', hint: 'Levantamentos foco em %RM, acessórios por RPE.' },
};

// Formas de progressão oferecidas (chaves de PROGRESSIONS/SCHEMES do app).
export const MAIN_PROGS = ['haack', 'topset', 'pct', 'w531', 'jugg', 'linear'];
export const ACC_PROGS = ['double', 'rpe', 'linear'];
