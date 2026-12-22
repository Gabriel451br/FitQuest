// Métodos de treino do montador: a lógica de cada escola (PHAT, 5/3/1, Juggernaut, russa, chinesa…)
// escrita do zero para este app. Cada método traz os dias já montados; o montador adapta ao
// equipamento, aos grupos foco e ao tempo (ver buildMethod em generator.js).
//
// Item: { ids: [preferido, alternativas…], role: main|var|c|i|power, sets, reps, rpe, rest, prog, … }
// wk: séries por semana do ciclo [[ [séries, reps, %1RM, tipo], … ], …] (repete ao fim da lista).

const L = (x) => (Array.isArray(x) ? x : [x]);
// acessório: composto (C) ou isolado (I)
const C = (ids, sets, reps, o = {}) => ({ ids: L(ids), role: 'c', sets, reps, rpe: '7-9', rest: 120, ...o });
const I = (ids, sets, reps, o = {}) => ({ ids: L(ids), role: 'i', sets, reps, rpe: '8-10', rest: 75, ...o });
// principal com top set + back-off
const TOP = (ids, sets, reps, o = {}) => ({ ids: L(ids), role: 'main', prog: 'topset', sets, reps, rpe: '8', rest: 180, ...o });
// principal em %1RM, com as semanas escritas
const W = (ids, wk, o = {}) => ({ ids: L(ids), role: 'main', prog: 'pct', wk, rest: 180, ...o });
const W531 = (ids, supp, o = {}) => ({ ids: L(ids), role: 'main', prog: 'w531', supp, sets: supp ? 8 : 3, reps: '5/3/1', rest: supp ? 120 : 180, ...o });
const JUGG = (ids, o = {}) => ({ ids: L(ids), role: 'main', prog: 'jugg', wave: 'auto', sets: 5, reps: '10', rest: 150, ...o });
const LIN = (ids, sets, reps, o = {}) => ({ ids: L(ids), role: 'main', prog: 'linear', sets, reps: String(reps), rest: 180, ...o });
const D = (code, name, items) => ({ code, name, items });

const LAT = ['elevacao-lateral-polia', 'elevacao-lateral', 'elevacao-lateral-maquina'];
const REAR = ['pec-deck-inverso', 'crucifixo-inverso', 'face-pull'];
const FLY = ['crossover', 'peck-deck', 'crucifixo'];
const ROWM = ['remada-apoio', 'remada-baixa', 'remada-maquina', 'remada-unilateral'];
const VPULL = ['puxada-frente', 'barra-fixa', 'puxada-neutra'];
const CURL = ['rosca-inclinada', 'rosca-polia', 'rosca-alternada', 'rosca-direta'];
const CURL2 = ['rosca-scott', 'rosca-martelo', 'rosca-direta'];
const TRI = ['triceps-corda', 'triceps-polia', 'triceps-frances', 'triceps-testa'];
const TRI2 = ['triceps-overhead-polia', 'triceps-frances', 'triceps-testa', 'mergulho-banco'];
const LEGC = ['mesa-flexora', 'cadeira-flexora', 'flexora-nordica'];
const LEGC2 = ['cadeira-flexora', 'mesa-flexora', 'flexora-nordica'];
const CALF = ['panturrilha-pe', 'panturrilha-leg', 'panturrilha-unilateral-halter'];
const CALF2 = ['panturrilha-sentado', 'panturrilha-leg', 'panturrilha-unilateral-halter'];
const ABS = ['abdominal-polia', 'elevacao-pernas', 'roda', 'abdominal-crunch'];
const QUADM = ['hack', 'leg-press', 'agachamento-smith', 'bulgaro'];

const w = (from, to, rpe, text, o = {}) => ({ from, to, rpe: String(rpe), text, ...o });
const deload = (n, text = 'Deload: menos séries e carga leve. Saia do treino descansado.') => w(n, n, 6, text, { deload: true });

// Velocidade: ~60% do 1RM, 6×3 com 60–90 s
const SPEED = [[[6, 3, 60, 'speed']]];
const speedNote = 'Velocidade máxima na subida, descanso curto. Se a barra ficar lenta, pare.';

// Escola russa (submáximo): dia principal e dia de volume, 8 semanas
const RU_A = [[[5, 4, 70]], [[5, 3, 75]], [[6, 3, 77.5]], [[4, 3, 65]], [[5, 3, 80]], [[5, 2, 85]], [[2, 1, 90], [3, 3, 77.5]], [[1, 1, 90], [1, 1, 97.5], [1, 1, 102.5, 'top']]];
const RU_B = [[[5, 5, 65]], [[5, 4, 70]], [[6, 4, 70]], [[4, 3, 60]], [[5, 4, 72.5]], [[5, 3, 77.5]], [[4, 3, 70]], [[3, 2, 60]]];
const RU_C = [[[4, 5, 60]], [[4, 4, 65]], [[5, 4, 65]], [[3, 4, 55]], [[4, 3, 70]], [[4, 3, 72.5]], [[3, 3, 65]], [[2, 2, 55]]];
const RU_PLAN = [
  w(1, 1, 7, 'Base: muitas séries longe da falha. Cada repetição igual à anterior.'),
  w(2, 2, 7, 'Mesmo volume, um pouco mais de carga.'),
  w(3, 3, 7.5, 'Semana de maior volume do ciclo.'),
  deload(4),
  w(5, 5, 7.5, 'Transformação: menos reps, mais intensidade.'),
  w(6, 6, 8, 'Duplas pesadas com sobra técnica.'),
  w(7, 7, 8.5, 'Contato com 90% e volume caindo.'),
  w(8, 8, 9, 'Semana de teste: suba até um novo 1RM no primeiro dia de cada levantamento.', { test: true }),
];

// Ciclo russo de agachamento: 18 treinos em 6 semanas
const RS = [
  [[[6, 2, 80]], [[6, 4, 80]], [[6, 2, 80]], [[5, 5, 85]], [[6, 2, 80]], [[2, 2, 100, 'top']]],
  [[[6, 3, 80]], [[6, 2, 80]], [[6, 6, 80]], [[6, 2, 80]], [[3, 3, 95, 'top']], [[6, 2, 80]]],
  [[[6, 2, 80]], [[6, 5, 80]], [[6, 2, 80]], [[4, 4, 90]], [[6, 2, 80]], [[1, 1, 105, 'top']]],
];

// LPO chinês: 6 semanas (3 de acumulação, 2 de intensificação, 1 de teste)
const CN_LIFT = [[[6, 3, 70]], [[6, 3, 73]], [[6, 2, 78]], [[4, 2, 82], [2, 1, 87]], [[3, 1, 85], [3, 1, 90]], [[1, 1, 90], [1, 1, 96], [1, 1, 101, 'top']]];
const CN_PULL = [[[5, 4, 85]], [[5, 4, 90]], [[5, 3, 95]], [[4, 3, 100]], [[4, 2, 105]], [[3, 2, 85]]];
const CN_SQ = [[[5, 5, 72.5]], [[5, 5, 76]], [[5, 4, 80]], [[5, 3, 84]], [[4, 2, 88]], [[3, 2, 75]]];
const CN_FS = [[[5, 4, 68]], [[5, 4, 72]], [[5, 3, 76]], [[4, 3, 80]], [[4, 2, 85]], [[3, 2, 70]]];
const CN_PLAN = [
  w(1, 2, 7, 'Acumulação: técnica repetida, agachamento e puxadas com volume.'),
  w(3, 3, 7.5, 'Volume alto e carga subindo.'),
  w(4, 4, 8, 'Intensificação: simples e duplas acima de 80%.'),
  w(5, 5, 8.5, 'Semana mais pesada: singles perto de 90%, puxadas acima do máximo.'),
  w(6, 6, 9, 'Semana de teste: volume baixo, busque novos máximos no arranco e no arremesso.', { test: true }),
];
const cnNote = 'Conte só repetições limpas. Falhou duas vezes na mesma carga, desça 5%.';

const DE_SQ = [[[8, 2, 50, 'speed']], [[8, 2, 55, 'speed']], [[8, 2, 60, 'speed']]];
const DE_BP = [[[8, 3, 45, 'speed']], [[8, 3, 50, 'speed']], [[8, 3, 55, 'speed']]];
const meNote = 'Esforço máximo: troque a variação a cada 1 a 3 semanas para não estagnar.';

const DUP = {
  h: [[[4, 8, 67.5]], [[4, 8, 70]], [[4, 8, 72.5]], [[3, 6, 60]]],
  p: [[[5, 3, 75, 'speed']], [[5, 3, 77.5, 'speed']], [[5, 2, 80, 'speed']], [[3, 2, 65]]],
  s: [[[4, 4, 80]], [[4, 3, 84]], [[4, 2, 88]], [[2, 3, 70]]],
};

const PUSH1 = [TOP(['supino-reto', 'supino-reto-halter'], 4, '6-8', { role: 'c', rest: 150 }), C(['supino-inclinado-halter', 'supino-inclinado', 'chest-press'], 3, '8-10'), C(['desenvolvimento-halter', 'desenvolvimento-maquina', 'desenvolvimento'], 3, '8-10'), I(FLY, 3, '12-15'), I(LAT, 4, '12-15'), I(TRI, 3, '10-12')];
const PULL1 = [TOP(['barra-fixa', 'puxada-frente'], 4, '6-8', { role: 'c', rest: 150 }), C(['remada-curvada', ...ROWM], 3, '8-10'), C(['remada-unilateral', 'remada-baixa'], 3, '10-12'), I(REAR, 3, '12-15'), I(CURL, 3, '10-12'), I(['rosca-martelo', 'rosca-polia'], 2, '10-12')];
const LEGS1 = [TOP(['agachamento', ...QUADM], 4, '6-8', { role: 'c', rest: 180 }), C(['rdl', 'stiff', 'rdl-unilateral'], 3, '8-10'), C(['leg-press', 'hack', 'bulgaro'], 3, '10-12'), I(['cadeira-extensora'], 3, '12-15'), I(LEGC, 3, '10-12'), I(CALF, 4, '10-15')];
const ARMS = [I(['rosca-direta', 'rosca-alternada'], 3, '8-10', { superset: 'S1', rest: 0 }), I(['triceps-testa', 'triceps-frances', 'triceps-polia'], 3, '8-10', { superset: 'S1' }), I(['rosca-inclinada', 'rosca-bayesian', 'rosca-polia'], 3, '10-12', { superset: 'S2', rest: 0 }), I(['triceps-overhead-polia', 'triceps-corda', 'mergulho-banco'], 3, '10-12', { superset: 'S2' }), I(['rosca-martelo', 'rosca-scott'], 2, '12-15'), I(['triceps-corda', 'triceps-polia', 'mergulho-banco'], 2, '12-15'), I(['rosca-punho', 'rosca-inversa'], 3, '15-20', { rest: 60 }), I(LAT, 3, '15-20')];
const UPPER1 = [TOP(['supino-inclinado', 'supino-inclinado-halter'], 4, '6-8', { role: 'c', rest: 150 }), C(['remada-curvada', ...ROWM], 4, '6-8', { rest: 150 }), C(['desenvolvimento-halter', 'desenvolvimento-maquina'], 3, '8-10'), C(VPULL, 3, '8-10'), I(CURL2, 3, '10-12'), I(TRI2, 3, '10-12')];
const LOWER1 = [TOP(['levantamento-terra', 'rdl', 'stiff'], 3, '4-6', { role: 'c', rest: 180 }), C(QUADM, 4, '8-10'), C(['bulgaro', 'afundo'], 3, '10-12'), I(LEGC2, 3, '10-12'), I(CALF2, 4, '12-15'), I(ABS, 3, '10-15')];

export const METHOD_TYPES = [['todos', 'Todos'], ['hipertrofia', 'Hipertrofia'], ['hibrido', 'Força e massa'], ['forca', 'Força'], ['lpo', 'Levantamento olímpico']];

/**
 * goal: objetivo do montador (define descanso, volume e textos) · lifts: pedem 1RM
 * plans: { dias: [D…] } · weekdays: dias padrão · weeks: ciclo · weekPlan: semanas fixas (se houver)
 */
export const METHODS = {
  phat: {
    label: 'PHAT', type: 'hibrido', goal: 'powerbuilding', level: 'avancado', weeks: 8, minutes: 90, ref: 'hibrido',
    tag: '2 dias de força e 3 de hipertrofia',
    desc: 'Cada grupo treina pesado no começo da semana e com volume no fim. Os dias de hipertrofia abrem com o mesmo movimento em velocidade.',
    lifts: ['supino-reto', 'agachamento', 'remada-curvada'],
    rules: ['Dias de força: 3 a 5 reps, 1 a 2 na reserva, descanso completo.', 'Velocidade: 6×3 com cerca de 60% do 1RM e 60 a 90 s de pausa.', 'Dias de hipertrofia: perto da falha nos isolados, longe dela nos compostos.'],
    weekdays: { 5: [0, 1, 3, 4, 5] },
    plans: { 5: [
      D('A', 'Superior força', [TOP(['remada-curvada', 'remada-pendlay', ...ROWM], 4, '3-5'), TOP(['supino-reto', 'supino-reto-halter'], 4, '3-5'), C(['barra-fixa', 'puxada-frente'], 3, '6-10'), C(['paralelas', 'supino-fechado', 'chest-press'], 2, '6-10'), C(['desenvolvimento-halter', 'desenvolvimento'], 3, '6-10'), I(['rosca-direta', 'rosca-alternada'], 3, '6-10'), I(['triceps-testa', 'triceps-frances', 'triceps-polia'], 3, '6-10')]),
      D('B', 'Inferior força', [TOP(['agachamento', ...QUADM], 4, '3-5'), C(['hack', 'leg-press', 'bulgaro'], 2, '6-10'), I(['cadeira-extensora'], 2, '6-10'), TOP(['stiff', 'rdl', 'rdl-unilateral'], 3, '5-8', { role: 'var' }), I(LEGC, 2, '6-10'), I(CALF, 3, '6-10'), I(CALF2, 2, '6-10')]),
      D('C', 'Costas e ombros', [W(['remada-curvada', 'remada-pendlay'], SPEED, { role: 'var', rest: 90, note: speedNote }), C(['barra-neutra', 'puxada-neutra', 'puxada-frente'], 3, '8-12'), C(['remada-baixa', 'remada-unilateral'], 3, '8-12'), C(['remada-apoio', 'remada-maquina', 'remada-unilateral'], 2, '12-15'), C(['desenvolvimento-halter', 'desenvolvimento-maquina'], 3, '8-12'), I(LAT, 3, '12-20'), I(REAR, 2, '12-20')]),
      D('D', 'Inferior volume', [W(['agachamento'], SPEED, { role: 'var', rest: 90, note: speedNote }), C(['hack', 'agachamento-smith', 'bulgaro'], 3, '8-12'), I(['cadeira-extensora'], 3, '15-20'), C(['rdl', 'stiff', 'rdl-unilateral'], 3, '8-12'), I(LEGC2, 2, '12-15'), I(CALF, 4, '10-15')]),
      D('E', 'Peito e braços', [W(['supino-reto'], SPEED, { role: 'var', rest: 90, note: speedNote }), C(['supino-inclinado-halter', 'supino-inclinado'], 3, '8-12'), C(['chest-press', 'supino-reto-halter', 'flexao'], 3, '12-15'), I(FLY, 2, '15-20'), I(['rosca-scott', 'rosca-alternada'], 3, '8-12'), I(['rosca-inclinada', 'rosca-polia'], 2, '12-15'), I(['triceps-overhead-polia', 'triceps-frances', 'triceps-corda'], 3, '10-15')]),
    ] },
  },
  phul: {
    label: 'PHUL', type: 'hibrido', goal: 'powerbuilding', level: 'intermediario', weeks: 8, minutes: 75, ref: 'rpe',
    tag: 'Superior e inferior, um dia pesado e um de volume',
    desc: 'A versão de 4 dias da ideia força + hipertrofia. Boa ponte para quem quer sair do ABC sem ir para 5 ou 6 dias.',
    lifts: ['supino-reto', 'agachamento', 'levantamento-terra'],
    rules: ['Dias de força: suba a carga quando bater o topo da faixa no top set.', 'Dias de volume: 1 a 2 reps na reserva nos compostos, falha só no último isolado.'],
    plans: { 4: [
      D('A', 'Superior força', [TOP(['supino-reto', 'supino-reto-halter'], 4, '3-5'), TOP(['remada-curvada', ...ROWM], 4, '3-5'), C(['desenvolvimento', 'desenvolvimento-halter'], 3, '6-8'), C(VPULL, 3, '6-8'), I(['rosca-direta', 'rosca-alternada'], 2, '6-10'), I(['triceps-testa', 'triceps-frances', 'triceps-polia'], 2, '6-10')]),
      D('B', 'Inferior força', [TOP(['agachamento', ...QUADM], 4, '3-5'), TOP(['levantamento-terra', 'rdl', 'stiff'], 3, '3-5'), C(['leg-press', 'bulgaro'], 3, '10-12'), I(LEGC, 3, '6-10'), I(CALF, 4, '6-10')]),
      D('C', 'Superior volume', [C(['supino-inclinado-halter', 'supino-inclinado'], 4, '8-12'), C(['remada-baixa', 'remada-unilateral', 'remada-apoio'], 4, '8-12'), I(FLY, 3, '12-15'), C(['puxada-neutra', 'puxada-frente', 'barra-neutra'], 3, '8-12'), I(LAT, 4, '12-15'), I(CURL, 3, '10-12'), I(TRI2, 3, '10-12')]),
      D('D', 'Inferior volume', [C(['agachamento-frontal', 'hack', 'bulgaro'], 4, '8-12'), C(['rdl', 'stiff', 'rdl-unilateral'], 3, '8-12'), C(['bulgaro', 'afundo'], 3, '10-12'), I(['cadeira-extensora'], 3, '12-15'), I(LEGC2, 3, '10-15'), I(CALF2, 4, '10-15'), I(ABS, 3, '10-15')]),
    ] },
  },
  w531: {
    label: '5/3/1', type: 'forca', goal: 'forca', level: 'intermediario', weeks: 12, minutes: 75, ref: 'hibrido',
    tag: 'Um levantamento por dia, progressão lenta e segura',
    desc: 'Trabalha com 90% do seu 1RM e sobe a cada 4 semanas. A última série é aberta: é ela que mostra se você ficou mais forte.',
    lifts: ['agachamento', 'supino-reto', 'levantamento-terra', 'desenvolvimento'],
    rules: ['Semana 1: séries de 5. Semana 2: séries de 3. Semana 3: 5, 3 e 1+. Semana 4: deload.', 'Na série com “+”, faça o máximo de reps limpas, sem falhar.', 'Depois do principal vêm 5 séries leves do mesmo movimento, para volume e técnica.'],
    weekPlan: [1, 5, 9].flatMap((n, i) => [w(n, n, 8, `Ciclo ${i + 1}, séries de 5: 65, 75 e 85% do máximo de treino.`), w(n + 1, n + 1, 8.5, 'Séries de 3: 70, 80 e 90%.'), w(n + 2, n + 2, 9, '5/3/1: 75, 85 e 95%. Semana de recorde na última série.'), deload(n + 3)]),
    plans: {
      3: [
        D('A', 'Agachamento e supino', [W531('agachamento', 'fsl'), W531('supino-reto', null), C(['remada-unilateral', 'remada-baixa'], 4, '8-12'), I(LEGC, 3, '10-12'), I(ABS, 3, '10-15')]),
        D('B', 'Terra e desenvolvimento', [W531('levantamento-terra', null), W531('desenvolvimento', 'fsl'), C(['barra-fixa', 'puxada-frente'], 4, '6-10'), C(['bulgaro', 'afundo'], 3, '8-10'), I(CURL, 3, '10-12')]),
        D('C', 'Supino e agachamento', [W531('supino-reto', 'fsl'), C(['agachamento-frontal', 'leg-press', 'hack'], 3, '6-8'), C(['remada-apoio', 'remada-curvada', 'remada-baixa'], 4, '8-10'), I(TRI, 3, '10-12'), I(REAR, 3, '12-15')]),
      ],
      4: [
        D('A', 'Desenvolvimento', [W531('desenvolvimento', 'bbb'), C(['barra-fixa', 'puxada-frente'], 4, '6-10'), I(LAT, 3, '12-15'), I(TRI, 3, '10-12'), I(REAR, 3, '12-15')]),
        D('B', 'Terra', [W531('levantamento-terra', 'bbb'), I(LEGC, 3, '10-12'), C(['leg-press', 'bulgaro'], 3, '10-12'), I(ABS, 4, '10-15')]),
        D('C', 'Supino', [W531('supino-reto', 'bbb'), C(['remada-unilateral', 'remada-baixa', 'remada-apoio'], 5, '8-10'), C(['supino-inclinado-halter', 'chest-press'], 3, '8-12'), I(CURL, 3, '10-12')]),
        D('D', 'Agachamento', [W531('agachamento', 'bbb'), C(['rdl', 'stiff', 'rdl-unilateral'], 3, '8-10'), I(['cadeira-extensora'], 3, '12-15'), I(CALF, 4, '10-15')]),
      ],
    },
  },
  jugg: {
    label: 'Juggernaut', type: 'forca', goal: 'forca', level: 'intermediario', weeks: 16, minutes: 75, ref: 'hibrido',
    tag: '16 semanas: ondas de 10, 8, 5 e 3 reps',
    desc: 'Começa com volume e termina pesado. Cada onda tem 3 semanas fortes e 1 leve; a terceira termina com uma série aberta que recalcula suas cargas.',
    lifts: ['agachamento', 'supino-reto', 'levantamento-terra', 'desenvolvimento'],
    rules: ['Ondas de 10, 8, 5 e 3 reps, 4 semanas cada.', 'Acumulação (volume), intensificação (carga), realização (série aberta) e deload.', 'Nos acessórios, reduza as reps junto com a onda: 12 a 15 no início, 6 a 8 no fim.'],
    weekPlan: [10, 8, 5, 3].flatMap((r, i) => [w(i * 4 + 1, i * 4 + 1, 7.5, `Onda de ${r}: acumulação, muitas séries submáximas.`), w(i * 4 + 2, i * 4 + 2, 8, `Onda de ${r}: intensificação, menos séries e mais carga.`), w(i * 4 + 3, i * 4 + 3, 9, `Onda de ${r}: realização, uma série com o máximo de reps.`), deload(i * 4 + 4)]),
    plans: { 4: [
      D('A', 'Agachamento', [JUGG('agachamento'), C(['rdl', 'stiff', 'rdl-unilateral'], 3, '8-12'), C(['leg-press', 'bulgaro'], 3, '10-12'), I(LEGC, 3, '10-15'), I(ABS, 3, '10-15')]),
      D('B', 'Supino', [JUGG('supino-reto'), C(['remada-curvada', ...ROWM], 4, '8-12'), C(['supino-inclinado-halter', 'chest-press'], 3, '8-12'), I(LAT, 3, '12-15'), I(TRI, 3, '10-15')]),
      D('C', 'Terra', [JUGG('levantamento-terra'), C(['agachamento-frontal', 'hack', 'bulgaro'], 3, '8-10'), I(['extensao-lombar', ...LEGC2], 3, '10-15'), I(CALF, 4, '10-15'), I(ABS, 3, '10-15')]),
      D('D', 'Desenvolvimento', [JUGG('desenvolvimento'), C(['barra-fixa', 'puxada-frente'], 4, '6-10'), C(['paralelas', 'supino-fechado', 'chest-press'], 3, '8-12'), I(REAR, 3, '12-15'), I(CURL, 4, '10-12')]),
    ] },
  },
  russo: {
    label: 'Escola russa', type: 'forca', goal: 'forca', level: 'intermediario', weeks: 8, minutes: 90, ref: 'hibrido',
    tag: 'Volume submáximo: 70 a 80%, sem falhar',
    desc: 'Agachamento, supino e terra várias vezes por semana, com muitas séries curtas e técnica perfeita. A força vem da repetição, não do sofrimento.',
    lifts: ['agachamento', 'supino-reto', 'levantamento-terra'],
    rules: ['A maior parte do trabalho fica entre 65 e 80% do 1RM. Nenhuma série vai à falha.', 'O supino aparece todo dia; o agachamento e o terra se alternam.', 'Se uma série ficar lenta ou torta, reduza 5% e mantenha as reps.', 'Semana 4 leve e semana 8 de teste.'],
    weekPlan: RU_PLAN,
    plans: {
      3: [
        D('A', 'Agachamento e supino', [W('agachamento', RU_A), W('supino-reto', RU_B), W(['agachamento-pausado'], RU_C, { role: 'var', pctOf: 'agachamento', rest: 150 }), C(['remada-apoio', 'remada-baixa', 'remada-unilateral'], 4, '8-10', { rpe: '7-8' }), I(ABS, 3, '10-15')]),
        D('B', 'Terra e supino', [W('levantamento-terra', RU_A), W(['supino-pausado'], RU_C, { role: 'var', pctOf: 'supino-reto', rest: 150 }), C(['barra-fixa', 'puxada-frente'], 4, '6-10', { rpe: '7-8' }), I(['extensao-lombar', 'mesa-flexora'], 3, '10-12', { rpe: '7-8' })]),
        D('C', 'Supino e agachamento', [W('supino-reto', RU_A), W('agachamento', RU_B), W(['terra-pausado'], RU_C, { role: 'var', pctOf: 'levantamento-terra', rest: 150 }), I(TRI, 3, '10-12', { rpe: '7-8' }), I(LAT, 3, '12-15', { rpe: '7-8' })]),
      ],
      4: [
        D('A', 'Agachamento e supino', [W('agachamento', RU_A), W('supino-reto', RU_B), C(['remada-apoio', 'remada-baixa', 'remada-unilateral'], 4, '8-10', { rpe: '7-8' }), I(ABS, 3, '10-15')]),
        D('B', 'Terra', [W('levantamento-terra', RU_A), W(['supino-pausado'], RU_C, { role: 'var', pctOf: 'supino-reto', rest: 150 }), C(['barra-fixa', 'puxada-frente'], 4, '6-10', { rpe: '7-8' }), I(LEGC, 3, '10-12', { rpe: '7-8' })]),
        D('C', 'Supino', [W('supino-reto', RU_A), W(['agachamento-pausado'], RU_C, { role: 'var', pctOf: 'agachamento', rest: 150 }), I(TRI, 4, '10-12', { rpe: '7-8' }), I(LAT, 3, '12-15', { rpe: '7-8' })]),
        D('D', 'Agachamento e terra leve', [W('agachamento', RU_B), W(['terra-pausado'], RU_C, { role: 'var', pctOf: 'levantamento-terra', rest: 150 }), W(['supino-fechado'], RU_C, { role: 'var', pctOf: 'supino-reto', rest: 120 }), I(CURL, 3, '10-12', { rpe: '7-8' })]),
      ],
    },
  },
  russosq: {
    label: 'Ciclo russo de agachamento', type: 'forca', goal: 'forca', level: 'avancado', weeks: 6, minutes: 75, ref: 'hibrido',
    tag: '6 semanas para um novo recorde no agachamento',
    desc: 'Três agachamentos por semana. Metade do ciclo constrói volume com 80%; a outra metade corta reps e sobe até 105% do 1RM atual.',
    lifts: ['agachamento', 'supino-reto'],
    rules: ['Use um 1RM real e recente. Se estiver em dúvida, coloque 5% a menos.', 'O resto do corpo fica em manutenção: a recuperação é do agachamento.', 'Terra pesado fica fora durante o ciclo.'],
    weekPlan: [w(1, 1, 7.5, '6×2, 6×3 e 6×2 com 80%.'), w(2, 2, 8, '6×4, 6×2 e 6×5 com 80%.'), w(3, 3, 8.5, 'Pico de volume: 6×6 com 80% no meio da semana.'), w(4, 4, 8.5, 'Virada: 5×5 com 85% e 4×4 com 90%.'), w(5, 5, 9, '3×3 com 95%, com dias leves em volta.'), w(6, 6, 9.5, '2×2 com 100% e tentativa de 105% no último dia.', { test: true })],
    plans: { 3: [
      D('A', 'Agachamento e empurrar', [W('agachamento', RS[0], { rest: 210 }), TOP(['supino-reto', 'supino-reto-halter'], 4, '5-7', { rest: 150 }), C(['remada-apoio', 'remada-baixa', 'remada-unilateral'], 3, '8-10'), I(TRI, 2, '10-12')]),
      D('B', 'Agachamento e puxar', [W('agachamento', RS[1], { rest: 210 }), C(['barra-fixa', 'puxada-frente'], 4, '6-10'), I(LEGC, 3, '10-12', { rpe: '7-8' }), I(CURL, 3, '10-12'), I(ABS, 3, '10-15')]),
      D('C', 'Agachamento e ombros', [W('agachamento', RS[2], { rest: 210 }), C(['desenvolvimento-halter', 'desenvolvimento'], 3, '8-10'), C(['supino-inclinado-halter', 'chest-press'], 3, '8-10'), C(['remada-unilateral', 'remada-baixa'], 3, '10-12'), I(LAT, 3, '12-15')]),
    ] },
  },
  chines: {
    label: 'Levantamento olímpico chinês', type: 'lpo', goal: 'forca', level: 'avancado', weeks: 6, minutes: 90, ref: 'pct',
    tag: 'Arranco, arremesso, puxadas e agachamento',
    desc: 'Técnica todo dia, puxadas pesadas e muito agachamento. No fim, o trabalho de músculo que a escola chinesa usa para proteger costas, ombros e tríceps.',
    lifts: ['arranco', 'arremesso', 'agachamento'],
    rules: ['Comece com barra vazia e suba em passos pequenos: a técnica vem antes da carga.', 'Puxadas usam a % do arranco ou do arremesso, com costas firmes até o fim.', 'Acessórios de fisiculturismo no fim: 8 a 12 reps, sem falhar.', 'Precisa já saber arrancar e arremessar. Se não sabe, faça 2 a 3 meses com um treinador.'],
    weekPlan: CN_PLAN,
    plans: {
      3: [
        D('A', 'Arranco', [W('arranco', CN_LIFT, { note: cnNote }), W('puxada-arranco', CN_PULL, { role: 'var', pctOf: 'arranco' }), W('agachamento', CN_SQ), C(['remada-curvada', 'remada-apoio'], 3, '8-12', { rpe: '7-8' }), I(['extensao-lombar', 'abdominal-crunch'], 3, '10-12', { rpe: '7-8' })]),
        D('B', 'Arremesso', [W('arremesso', CN_LIFT, { note: cnNote }), W('puxada-arremesso', CN_PULL, { role: 'var', pctOf: 'arremesso' }), W('agachamento-frontal', CN_FS, { role: 'var', pctOf: 'agachamento' }), C(['push-press', 'desenvolvimento'], 3, '6-8', { rpe: '7-8' }), I(['triceps-frances', 'triceps-polia', 'mergulho-banco'], 3, '10-12', { rpe: '7-8' })]),
        D('C', 'Arranco, jerk e agachamento', [{ ids: ['arranco-potencia'], role: 'power', prog: 'explosive', sets: 5, reps: '2-3', rest: 120, note: 'Recepção alta, puxada rápida. Carga leve a média.' }, W('jerk', CN_LIFT, { role: 'main', pctOf: 'arremesso' }), W('agachamento', CN_FS, { role: 'var' }), C(['barra-fixa', 'puxada-frente'], 3, '6-10', { rpe: '7-8' }), I(['elevacao-lateral', 'elevacao-lateral-polia'], 3, '12-15', { rpe: '7-8' }), I(ABS, 3, '10-15')]),
      ],
      4: [
        D('A', 'Arranco e agachamento', [W('arranco', CN_LIFT, { note: cnNote }), W('puxada-arranco', CN_PULL, { role: 'var', pctOf: 'arranco' }), W('agachamento', CN_SQ), I(['extensao-lombar', 'abdominal-crunch'], 3, '10-12', { rpe: '7-8' })]),
        D('B', 'Arremesso', [W('arremesso', CN_LIFT, { note: cnNote }), W('puxada-arremesso', CN_PULL, { role: 'var', pctOf: 'arremesso' }), C(['push-press', 'desenvolvimento'], 4, '5-8', { rpe: '7-8' }), C(['remada-curvada', 'remada-apoio'], 3, '8-12', { rpe: '7-8' })]),
        D('C', 'Potência e agachamento frontal', [{ ids: ['arranco-potencia'], role: 'power', prog: 'explosive', sets: 5, reps: '2-3', rest: 120, note: 'Recepção alta, puxada rápida. Carga leve a média.' }, { ids: ['power-clean'], role: 'power', prog: 'explosive', sets: 4, reps: '2-3', rest: 120 }, W('agachamento-frontal', CN_FS, { role: 'var', pctOf: 'agachamento' }), C(['barra-fixa', 'puxada-frente'], 3, '6-10', { rpe: '7-8' }), I(ABS, 3, '10-15')]),
        D('D', 'Jerk e músculo', [W('jerk', CN_LIFT, { role: 'main', pctOf: 'arremesso' }), { ids: ['agachamento-overhead'], role: 'c', sets: 3, reps: '3-5', rpe: '7', rest: 150 }, W('agachamento', CN_FS, { role: 'var' }), C(['paralelas', 'supino-reto-halter', 'flexao'], 3, '8-12', { rpe: '7-8' }), I(['elevacao-lateral', 'elevacao-lateral-polia'], 3, '12-15', { rpe: '7-8' }), I(['triceps-frances', 'triceps-polia', 'mergulho-banco'], 3, '10-12', { rpe: '7-8' })]),
      ],
    },
  },
  pplul: {
    label: 'PPL + Superior/Inferior', type: 'hipertrofia', goal: 'hipertrofia', level: 'intermediario', weeks: 8, minutes: 75, ref: 'rpe',
    tag: '5 dias, cada grupo 2 vezes por semana',
    desc: 'Três dias focados (empurrar, puxar, pernas) e dois amplos. Frequência de PPL 6x com um dia a mais de descanso.',
    lifts: [], rules: ['O primeiro composto do dia é o top set: é nele que a carga sobe.', 'Nos dias de superior e inferior, mude o ângulo e não repita o treino da semana.'],
    weekdays: { 5: [0, 1, 2, 4, 5] },
    plans: { 5: [D('A', 'Push', PUSH1), D('B', 'Pull', PULL1), D('C', 'Legs', LEGS1), D('D', 'Superior', UPPER1), D('E', 'Inferior', LOWER1)] },
  },
  pplbracos: {
    label: 'PPL + Braços', type: 'hipertrofia', goal: 'hipertrofia', level: 'intermediario', weeks: 8, minutes: 60, ref: 'rpe',
    tag: 'Um dia só para bíceps, tríceps e antebraço',
    desc: 'O PPL clássico com um quarto dia de braços e deltoide lateral. Com 5 dias, entra mais um superior.',
    lifts: [], rules: ['No dia de braços, faça bíceps e tríceps em bi-set para caber em 45 minutos.', 'Deixe um dia de folga entre Pull e Braços sempre que der.'],
    weekdays: { 4: [0, 1, 3, 5], 5: [0, 1, 2, 4, 5] },
    plans: { 4: [D('A', 'Push', PUSH1), D('B', 'Pull', PULL1), D('C', 'Legs', LEGS1), D('D', 'Braços', ARMS)], 5: [D('A', 'Push', PUSH1), D('B', 'Pull', PULL1), D('C', 'Legs', LEGS1), D('D', 'Superior', UPPER1), D('E', 'Braços', ARMS)] },
  },
  arnold: {
    label: 'Peito e costas / Ombros e braços / Pernas', type: 'hipertrofia', goal: 'hipertrofia', level: 'avancado', weeks: 6, minutes: 75, ref: 'rpe',
    tag: 'Divisão da era de ouro, 6 dias',
    desc: 'Antagonistas no mesmo dia, com muito bombeamento. Volume alto: só funciona com sono e comida em dia.',
    lifts: [], rules: ['Alterne uma série de peito e uma de costas para ganhar tempo sem perder força.', 'Se a carga cair duas semanas seguidas, tire 1 série de cada exercício.'],
    plans: { 6: ['A', 'B'].flatMap((v, k) => [
      D(k ? 'D' : 'A', `Peito e costas ${v}`, [C(k ? ['supino-inclinado', 'supino-inclinado-halter'] : ['supino-reto', 'supino-reto-halter'], 4, '6-10', { superset: 'S1', rest: 60 }), C(k ? ['remada-curvada', 'remada-apoio', 'remada-unilateral'] : ['barra-fixa', 'puxada-frente'], 4, '6-10', { superset: 'S1' }), C(k ? ['paralelas', 'chest-press', 'flexao'] : ['supino-inclinado-halter', 'chest-press'], 3, '8-12', { superset: 'S2', rest: 60 }), C(k ? ['puxada-neutra', 'puxada-frente'] : ['remada-baixa', 'remada-unilateral'], 3, '8-12', { superset: 'S2' }), I(FLY, 3, '12-15'), I(ABS, 3, '12-15')]),
      D(k ? 'E' : 'B', `Ombros e braços ${v}`, [C(k ? ['desenvolvimento-maquina', 'desenvolvimento-halter'] : ['desenvolvimento-halter', 'desenvolvimento'], 3, '8-10'), I(LAT, 4, '12-15'), I(REAR, 3, '12-15'), I(k ? CURL2 : CURL, 4, '8-12', { superset: 'S1', rest: 30 }), I(k ? TRI2 : TRI, 4, '8-12', { superset: 'S1' }), I(['rosca-punho', 'rosca-inversa'], 2, '15-20')]),
      D(k ? 'F' : 'C', `Pernas ${v}`, [C(k ? QUADM : ['agachamento', ...QUADM], 4, '6-10', { rest: 180 }), C(['rdl', 'stiff', 'rdl-unilateral'], 3, '8-10'), I(['cadeira-extensora'], 3, '12-15'), I(k ? LEGC2 : LEGC, 3, '10-12'), I(k ? CALF2 : CALF, 4, '10-15')]),
    ]) },
  },
  dup: {
    label: 'Ondulatório diário (DUP)', type: 'hibrido', goal: 'powerbuilding', level: 'intermediario', weeks: 8, minutes: 75, ref: 'hibrido',
    tag: 'Volume, velocidade e carga na mesma semana',
    desc: 'Corpo todo em 3 dias, e cada levantamento muda de papel a cada treino: 8 reps, 3 rápidas ou pesado. Ótimo para força com pouca agenda.',
    lifts: ['agachamento', 'supino-reto', 'levantamento-terra'],
    rules: ['O mesmo levantamento nunca tem o mesmo estímulo duas vezes na semana.', 'No dia de velocidade, pare quando a barra desacelerar.', 'Ciclo de 4 semanas: 3 subindo e 1 leve. Repita com o 1RM atualizado.'],
    weekPlan: [0, 4].flatMap((k) => [w(k + 1, k + 1, 7.5, 'Volume, velocidade e força com margem.'), w(k + 2, k + 2, 8, 'Mais 2,5 a 4% em cada dia.'), w(k + 3, k + 3, 9, 'Semana mais pesada da onda.'), deload(k + 4)]),
    plans: { 3: [
      D('A', 'Agacho volume, supino força', [W('supino-reto', DUP.s), W('agachamento', DUP.h, { role: 'var' }), C(['remada-apoio', 'remada-baixa', 'remada-unilateral'], 4, '8-10'), I(LAT, 3, '12-15'), I(CURL, 3, '10-12')]),
      D('B', 'Agacho velocidade, terra força', [W('levantamento-terra', DUP.s), W('agachamento', DUP.p, { role: 'var', rest: 120 }), W('supino-reto', DUP.h, { role: 'var' }), C(['barra-fixa', 'puxada-frente'], 4, '6-10'), I(ABS, 3, '10-15')]),
      D('C', 'Agacho força, supino velocidade', [W('agachamento', DUP.s), W('supino-reto', DUP.p, { role: 'var', rest: 120 }), C(['rdl', 'stiff', 'rdl-unilateral'], 3, '8-10'), C(['desenvolvimento-halter', 'desenvolvimento-maquina'], 3, '8-10'), I(TRI, 3, '10-12'), I(CALF, 3, '10-15')]),
    ] },
  },
  conjugado: {
    label: 'Conjugado (máximo + dinâmico)', type: 'forca', goal: 'forca', level: 'avancado', weeks: 9, minutes: 90, ref: 'hibrido',
    tag: '2 dias de carga máxima e 2 de velocidade',
    desc: 'Um dia busca o máximo do dia em uma variação; o outro move carga leve o mais rápido possível. Muito acessório para corrigir pontos fracos.',
    lifts: ['agachamento', 'supino-reto', 'levantamento-terra'],
    rules: ['Dia máximo: suba até um top set difícil, sem falhar. Troque a variação a cada 1 a 3 semanas.', 'Dia dinâmico: ondas de 3 semanas (50, 55 e 60%), descanso de 45 a 60 s.', 'Escolha os acessórios pelo seu ponto fraco: posterior, tríceps e costas primeiro.'],
    weekPlan: [0, 3, 6].flatMap((k) => [w(k + 1, k + 1, 8.5, 'Onda dinâmica leve, novo exercício no dia máximo.'), w(k + 2, k + 2, 9, 'Mais 5% no dia dinâmico.'), k === 6 ? deload(9) : w(k + 3, k + 3, 9, 'Fim da onda: mais 5% e tente superar a marca do dia máximo.')]),
    plans: { 4: [
      D('A', 'Máximo inferior', [{ ids: ['agachamento-pausado', 'agachamento'], role: 'main', prog: 'haack', sets: 3, reps: '2', backReps: '4', drop: 12, rest: 210, note: meNote }, C(['rdl', 'stiff', 'good-morning'], 3, '6-8'), I(LEGC, 4, '8-12'), C(['bulgaro', 'afundo'], 3, '8-10'), I(ABS, 4, '8-12')]),
      D('B', 'Máximo superior', [{ ids: ['supino-spoto', 'supino-reto', 'supino-reto-halter'], role: 'main', prog: 'haack', sets: 3, reps: '2', backReps: '4', drop: 12, rest: 210, note: meNote }, C(['supino-fechado', 'paralelas'], 4, '6-8'), C(['remada-curvada', ...ROWM], 4, '8-10'), I(TRI2, 3, '10-12'), I(REAR, 4, '15-20')]),
      D('C', 'Dinâmico inferior', [W('agachamento', DE_SQ, { rest: 60, note: speedNote }), W('levantamento-terra', [[[6, 1, 60, 'speed']], [[6, 1, 65, 'speed']], [[6, 1, 70, 'speed']]], { rest: 60, note: speedNote }), C(['hack', 'leg-press', 'bulgaro'], 3, '10-12'), I(['extensao-lombar', ...LEGC2], 4, '10-15'), I(CALF, 3, '10-15')]),
      D('D', 'Dinâmico superior', [W('supino-reto', DE_BP, { rest: 60, note: speedNote }), C(['desenvolvimento-halter', 'desenvolvimento'], 3, '8-10'), C(['barra-fixa', 'puxada-frente'], 4, '6-10'), I(TRI, 4, '10-15'), I(LAT, 3, '12-15'), I(CURL, 3, '10-12')]),
    ] },
  },
  camadas: {
    label: 'Linear em 3 camadas', type: 'forca', goal: 'forca', level: 'iniciante', weeks: 12, minutes: 60, ref: 'rpe',
    tag: 'Pesado, médio e leve em todo treino',
    desc: 'Um levantamento pesado (5×3), um médio (3×10) e acessórios de 15 reps. Sobe carga toda sessão enquanto for possível: o melhor começo para força.',
    lifts: ['agachamento', 'supino-reto', 'levantamento-terra', 'desenvolvimento'],
    rules: ['Completou todas as séries: suba 2 kg em membros superiores ou 5 kg em inferiores.', 'Falhou duas vezes na mesma carga: reduza 10% e volte a subir.', 'Descanse 3 a 4 minutos no pesado, 2 no médio e 1 no leve.'],
    plans: {
      3: [
        D('A', 'Agacho pesado', [LIN(['agachamento', ...QUADM], 5, 3, { rest: 210 }), LIN(['supino-reto', 'supino-reto-halter'], 3, 10, { role: 'var', rest: 120 }), C(['remada-baixa', 'puxada-frente', 'remada-unilateral'], 3, '12-15', { rest: 75 }), I(CURL, 3, '12-15')]),
        D('B', 'Supino pesado', [LIN(['supino-reto', 'supino-reto-halter'], 5, 3, { rest: 210 }), LIN(['levantamento-terra', 'rdl', 'stiff'], 3, 8, { role: 'var', rest: 150 }), C(['puxada-frente', 'barra-fixa'], 3, '12-15', { rest: 75 }), I(ABS, 3, '10-15')]),
        D('C', 'Terra pesado', [LIN(['levantamento-terra', 'rdl', 'stiff'], 4, 3, { rest: 210 }), LIN(['desenvolvimento', 'desenvolvimento-halter'], 4, 6, { role: 'var', rest: 150 }), C(['leg-press', 'hack', 'bulgaro'], 3, '10-12'), C(['remada-unilateral', 'remada-baixa'], 3, '12-15', { rest: 75 })]),
      ],
      4: [
        D('A', 'Agacho pesado, supino médio', [LIN(['agachamento', ...QUADM], 5, 3, { rest: 210 }), LIN(['supino-reto', 'supino-reto-halter'], 3, 10, { role: 'var', rest: 120 }), C(['puxada-frente', 'barra-fixa'], 3, '12-15', { rest: 75 })]),
        D('B', 'Desenvolvimento pesado, terra médio', [LIN(['desenvolvimento', 'desenvolvimento-halter'], 5, 3, { rest: 180 }), LIN(['levantamento-terra', 'rdl', 'stiff'], 3, 10, { role: 'var', rest: 150 }), C(['remada-unilateral', 'remada-baixa'], 3, '12-15', { rest: 75 })]),
        D('C', 'Supino pesado, agacho médio', [LIN(['supino-reto', 'supino-reto-halter'], 5, 3, { rest: 210 }), LIN(['agachamento', ...QUADM], 3, 10, { role: 'var', rest: 150 }), C(['puxada-neutra', 'puxada-frente', 'barra-neutra'], 3, '12-15', { rest: 75 })]),
        D('D', 'Terra pesado, desenvolvimento médio', [LIN(['levantamento-terra', 'rdl', 'stiff'], 5, 3, { rest: 210 }), LIN(['desenvolvimento', 'desenvolvimento-halter'], 3, 10, { role: 'var', rest: 120 }), C(['remada-baixa', 'remada-apoio', 'remada-unilateral'], 3, '12-15', { rest: 75 })]),
      ],
    },
  },
  heavyduty: {
    label: 'Heavy Duty', type: 'hipertrofia', goal: 'hipertrofia', level: 'avancado', weeks: 8, minutes: 45, ref: 'rpe', own: true,
    tag: 'Uma série até a falha por exercício',
    desc: 'Pouco volume e esforço total. Aqueça em rampa, faça uma série perfeita até falhar e vá para o próximo exercício.',
    lifts: [], rules: ['Só a última série conta, e ela termina quando a repetição não sobe mais.', 'Descida de 3 a 4 segundos. Sem impulso.', 'Anote tudo: sem superar a semana anterior, o método não funciona.'],
    weekPlan: [w(1, 1, 8, 'Calibração: pare 1 a 2 reps antes da falha e ache as cargas.'), w(2, 4, 10, 'Uma série até a falha. Suba a carga toda semana.'), w(5, 7, 10, 'Mesma ideia, com rest-pause no fim das séries que travarem.'), deload(8)],
    plans: { 4: [
      D('A', 'Peito e bíceps', [['supino-inclinado', 'supino-inclinado-halter', 'chest-press'], ['chest-press', 'supino-reto-halter', 'flexao'], FLY, CURL, CURL2]),
      D('B', 'Pernas', [['cadeira-extensora', 'bulgaro'], ['leg-press', 'hack', 'afundo'], ['hack', 'agachamento-smith', 'agachamento', 'agachamento-sumo'], LEGC, ['rdl', 'stiff', 'rdl-unilateral'], CALF, CALF2]),
      D('C', 'Costas e deltoide posterior', [['pulldown', 'puxada-frente', 'barra-fixa'], ['puxada-supinada', 'barra-supinada', 'puxada-frente'], ['remada-curvada', 'remada-unilateral'], ['remada-baixa', 'remada-maquina', 'remada-unilateral'], REAR, ['encolhimento'], ['extensao-lombar', 'good-morning']]),
      D('D', 'Ombros e tríceps', [['desenvolvimento-maquina', 'desenvolvimento-halter', 'desenvolvimento'], LAT, ['elevacao-lateral-maquina', 'elevacao-lateral'], TRI, TRI2, ABS]),
    ].map((d) => ({ ...d, items: d.items.map((ids, i) => ({ ids, role: i < 2 ? 'c' : 'i', prog: 'hd', sets: 1, reps: d.code === 'B' ? '8-12' : '6-10', rpe: '10', rest: 150, warm: i < 2 ? 2 : 1 })) })) },
  },
  gvt: {
    label: 'Volume alemão (10×10)', type: 'hipertrofia', goal: 'hipertrofia', level: 'intermediario', weeks: 4, minutes: 60, ref: 'hibrido',
    tag: '4 semanas de choque de volume',
    desc: 'Dez séries de dez com cerca de 60% no movimento principal e quase nada além disso. Use como bloco curto, não o ano inteiro.',
    lifts: ['supino-reto', 'agachamento'],
    rules: ['Mesma carga nas 10 séries, 60 a 90 s de descanso.', 'As primeiras parecem fáceis demais. Não suba a carga no meio.', 'Completou 10×10: some 2,5% na semana seguinte.', 'No máximo 4 semanas seguidas.'],
    weekPlan: [w(1, 1, 7, '10×8 com 57,5%: aprenda o ritmo.'), w(2, 2, 8, '10×10 com 57,5%.'), w(3, 3, 8.5, '10×10 com 60%. Semana mais dura.'), deload(4)],
    plans: { 4: [
      D('A', 'Peito e costas', [W('supino-reto', [[[10, 8, 57.5]], [[10, 10, 57.5]], [[10, 10, 60]], [[5, 8, 52.5]]], { rest: 90 }), C(['remada-apoio', 'remada-baixa', 'remada-unilateral'], 5, '10', { rpe: '7-8', rest: 90 }), I(FLY, 3, '10-12'), I(LAT, 3, '12-15')]),
      D('B', 'Pernas', [W('agachamento', [[[10, 8, 57.5]], [[10, 10, 57.5]], [[10, 10, 60]], [[5, 8, 52.5]]], { rest: 90 }), I(LEGC, 5, '10', { rpe: '7-8' }), I(CALF, 3, '12-15'), I(ABS, 3, '10-15')]),
      D('C', 'Braços e ombros', [I(['rosca-direta', 'rosca-alternada'], 5, '10', { superset: 'S1', rest: 30 }), I(['triceps-testa', 'triceps-frances', 'triceps-polia'], 5, '10', { superset: 'S1' }), C(['desenvolvimento-halter', 'desenvolvimento-maquina'], 4, '8-10'), I(REAR, 3, '12-15')]),
      D('D', 'Costas e posterior', [C(['barra-fixa', 'puxada-frente'], 5, '6-10'), C(['rdl', 'stiff', 'rdl-unilateral'], 5, '8-10'), C(['supino-inclinado-halter', 'chest-press'], 3, '8-12'), I(CURL2, 3, '10-12')]),
    ] },
  },
};
