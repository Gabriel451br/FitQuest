// Calistenia: variações de cada padrão de movimento em ESCADA (da mais fácil à mais difícil),
// no estilo das progressões do r/bodyweightfitness Recommended Routine, Convict Conditioning
// e Overcoming Gravity. O teste de nível sobe/desce degraus pelo número de reps feitas.
//
// Variação: { id, name, primary, secondary, eq, needs, iso, l, cue }
//  eq    — basta UM destes equipamentos (vazio = só o corpo e o chão)
//  needs — precisa de TODOS estes
//  iso   — isometria: o "reps" é em segundos
//  l     — carga aproximada em fração do peso corporal (Ebben 2011 para flexões; estimativas
//          para o resto), usada só para mostrar "≈ kg" — nunca para calcular o treino.

export const EQUIPMENT = [
  ['moveis', 'Móveis firmes', 'Mesa resistente, cadeira, sofá, degrau'],
  ['porta', 'Porta + toalha', 'Porta que fecha bem, para remadas com toalha'],
  ['mochila', 'Mochila com peso', 'Livros, garrafas d’água ou anilhas dentro'],
  ['elastico', 'Elástico / band', 'Faixa de resistência'],
  ['barra', 'Barra fixa', 'De porta ou no batente'],
  ['paralelas', 'Paralelas / dip', 'Suporte de paralelas ou estação de dip'],
  ['argolas', 'Argolas / TRX', 'Fita de suspensão presa na porta ou em viga'],
];

const V = (id, name, primary, secondary, o = {}) => ({ id, name, primary, secondary, eq: [], ...o });

export const VARIATIONS = [
  // Empurrar horizontal
  V('flexao-parede', 'Flexão na parede', 'peito', ['triceps', 'ombros'], { l: 0.2, cue: 'Mãos na altura do peito, corpo reto como prancha.' }),
  V('flexao-inclinada', 'Flexão inclinada (mãos no sofá/mesa)', 'peito', ['triceps', 'ombros'], { eq: ['moveis'], l: 0.41, cue: 'Quanto mais baixo o apoio, mais difícil. Peito encosta no apoio.' }),
  V('flexao-joelhos', 'Flexão com joelhos no chão', 'peito', ['triceps', 'ombros'], { l: 0.49, cue: 'Quadril alinhado com tronco e joelhos — não deixe o bumbum subir.' }),
  V('flexao', 'Flexão de braço', 'peito', ['triceps', 'ombros'], { l: 0.64, cue: 'Cotovelos a ~45° do corpo, peito quase no chão, glúteo e abdômen contraídos.' }),
  V('flexao-diamante', 'Flexão diamante', 'triceps', ['peito', 'ombros'], { l: 0.68, cue: 'Indicadores e polegares formam um diamante embaixo do peito.' }),
  V('flexao-declinada', 'Flexão declinada (pés no sofá)', 'peito', ['ombros', 'triceps'], { eq: ['moveis'], l: 0.74, cue: 'Pés no sofá/cadeira; mais ombro e peito superior.' }),
  V('flexao-arqueiro', 'Flexão arqueiro', 'peito', ['triceps', 'ombros'], { l: 0.82, cue: 'Desce para um lado com o outro braço estendido. Conte reps por lado.' }),
  V('flexao-pseudo-planche', 'Flexão pseudo planche', 'peito', ['ombros', 'triceps'], { l: 0.88, cue: 'Mãos na altura do quadril, dedos para fora, ombros projetados à frente das mãos.' }),
  V('flexao-um-braco', 'Flexão com um braço', 'peito', ['triceps', 'ombros', 'abdomen'], { l: 1.0, cue: 'Pés afastados, braço livre nas costas. Conte reps por lado.' }),

  // Empurrar vertical (ombros)
  V('pike', 'Flexão pike (ombros)', 'ombros', ['triceps'], { cue: 'Quadril alto, corpo em V invertido; a cabeça desce entre as mãos.' }),
  V('pike-elevada', 'Flexão pike com pés elevados', 'ombros', ['triceps'], { eq: ['moveis'], cue: 'Pés no sofá/cadeira; quanto mais vertical o tronco, mais difícil.' }),
  V('parada-parede', 'Parada de mãos na parede (s)', 'ombros', ['triceps', 'abdomen'], { iso: true, cue: 'Barriga para a parede (caminhando com os pés) é a melhor para alinhar o corpo.' }),
  V('hspu-negativa', 'Flexão em parada de mãos — negativa', 'ombros', ['triceps'], { cue: 'Na parede, desça em 3–5 s até a cabeça encostar numa almofada. Suba com os pés no chão.' }),
  V('hspu', 'Flexão em parada de mãos (parede)', 'ombros', ['triceps', 'trapezio'], { cue: 'Cabeça forma um triângulo com as mãos. Amplitude completa.' }),

  // Mergulho (tríceps/peito)
  V('dip-banco', 'Mergulho na cadeira (pés no chão)', 'triceps', ['peito', 'ombros'], { eq: ['moveis'], l: 0.5, cue: 'Cadeira encostada na parede. Desça até ~90° de cotovelo, ombros longe das orelhas.' }),
  V('dip-banco-elevado', 'Mergulho na cadeira com pés elevados', 'triceps', ['peito', 'ombros'], { eq: ['moveis'], l: 0.65, cue: 'Pés numa segunda cadeira ou no sofá.' }),
  V('paralelas', 'Paralelas (mergulho)', 'peito', ['triceps', 'ombros'], { eq: ['paralelas', 'argolas'], l: 0.95, cue: 'Tronco levemente inclinado, desça até o ombro passar um pouco do cotovelo.' }),
  V('paralelas-lastro', 'Paralelas com mochila', 'peito', ['triceps', 'ombros'], { eq: ['paralelas', 'argolas'], needs: ['mochila'], l: 1.1, cue: 'Mochila nas costas ou presa no cinto.' }),

  // Puxar vertical (barra fixa)
  V('escapula-barra', 'Retração escapular na barra', 'costas', ['trapezio'], { eq: ['barra'], cue: 'Braços estendidos; só puxe os ombros para baixo e para trás, sem dobrar os cotovelos.' }),
  V('barra-negativa', 'Barra fixa — negativa (desça em 5 s)', 'costas', ['biceps'], { eq: ['barra'], l: 0.95, cue: 'Suba com um pulo ou cadeira e desça o mais devagar possível.' }),
  V('barra-elastico', 'Barra fixa com elástico', 'costas', ['biceps'], { eq: ['barra'], needs: ['elastico'], l: 0.7, cue: 'Elástico no joelho ou pé. Troque por um mais fino quando fizer 12+.' }),
  V('barra-supinada', 'Barra fixa supinada (chin-up)', 'costas', ['biceps'], { eq: ['barra'], l: 0.95, cue: 'Palmas para você — mais bíceps, um pouco mais fácil.' }),
  V('barra-fixa', 'Barra fixa (pronada)', 'costas', ['biceps'], { eq: ['barra'], l: 0.95, cue: 'Do braço estendido até o queixo passar a barra, sem balanço.' }),
  V('barra-arqueiro', 'Barra fixa arqueiro', 'costas', ['biceps'], { eq: ['barra'], l: 1.1, cue: 'Puxe para um lado com o outro braço quase estendido. Reps por lado.' }),
  V('barra-lastro', 'Barra fixa com mochila', 'costas', ['biceps'], { eq: ['barra'], needs: ['mochila'], l: 1.15, cue: 'Comece com ~5% do peso corporal na mochila.' }),

  // Puxar horizontal (remadas) — sem barra também
  V('ytw', 'Y-T-W deitado (costas)', 'costas', ['ombros', 'trapezio'], { cue: 'De bruços, braços formam Y, T e W; segure 2 s em cada. 1 rep = Y+T+W.' }),
  V('remada-toalha', 'Remada na porta com toalha', 'costas', ['biceps'], { eq: ['porta'], l: 0.3, cue: 'Toalha passada pela maçaneta dos dois lados e porta TRANCADA. Pés perto da porta = mais difícil.' }),
  V('remada-mesa-joelhos', 'Remada invertida na mesa (joelhos dobrados)', 'costas', ['biceps'], { eq: ['moveis'], l: 0.45, cue: 'Deitado embaixo de uma mesa FIRME, segure a borda e puxe o peito até ela. Teste a mesa antes.' }),
  V('remada-argolas', 'Remada nas argolas/TRX', 'costas', ['biceps'], { eq: ['argolas'], l: 0.5, cue: 'Corpo reto; quanto mais deitado, mais difícil.' }),
  V('remada-mesa', 'Remada invertida na mesa (pernas estendidas)', 'costas', ['biceps'], { eq: ['moveis'], l: 0.6, cue: 'Corpo reto dos calcanhares aos ombros; peito encosta na borda.' }),
  V('remada-mesa-pes', 'Remada invertida com pés elevados', 'costas', ['biceps'], { eq: ['moveis', 'argolas'], l: 0.7, cue: 'Pés numa cadeira, corpo paralelo ao chão.' }),
  V('remada-unilateral-pc', 'Remada invertida unilateral', 'costas', ['biceps', 'abdomen'], { eq: ['moveis', 'argolas'], l: 0.85, cue: 'Uma mão só, sem girar o tronco. Reps por lado.' }),

  // Agachamento
  V('agachamento-assistido', 'Agachamento assistido (segurando na porta)', 'quadriceps', ['gluteos'], { cue: 'Segure a maçaneta/batente e desça o mais fundo que conseguir.' }),
  V('agachamento-pc', 'Agachamento (peso corporal)', 'quadriceps', ['gluteos', 'posterior'], { cue: 'Pés na largura dos ombros, desça até a coxa passar da paralela.' }),
  V('afundo-pc', 'Afundo / passada (peso corporal)', 'quadriceps', ['gluteos'], { cue: 'Passo longo, joelho de trás quase toca o chão. Reps por perna.' }),
  V('bulgaro-pc', 'Agachamento búlgaro (pé no sofá)', 'quadriceps', ['gluteos'], { eq: ['moveis'], cue: 'Pé de trás no sofá/cadeira. Desça devagar. Reps por perna.' }),
  V('bulgaro-mochila', 'Búlgaro com mochila', 'quadriceps', ['gluteos'], { eq: ['moveis'], needs: ['mochila'], cue: 'Mochila no peito ou nas costas. Reps por perna.' }),
  V('agachamento-skater', 'Agachamento skater (shrimp)', 'quadriceps', ['gluteos'], { cue: 'Em uma perna, a outra dobrada para trás; joelho de trás desce até uma almofada.' }),
  V('pistol-assistido', 'Pistol squat assistido (na porta)', 'quadriceps', ['gluteos'], { cue: 'Em uma perna, segurando o batente; ou sentando numa caixa/cadeira.' }),
  V('pistol', 'Pistol squat', 'quadriceps', ['gluteos', 'abdomen'], { cue: 'Em uma perna, a outra estendida à frente, até o fundo e de volta.' }),

  // Dobradiça de quadril / posterior
  V('ponte-gluteo', 'Ponte de glúteo', 'gluteos', ['posterior'], { cue: 'Deitado, pés perto do bumbum; suba o quadril e segure 1 s no topo.' }),
  V('ponte-unilateral', 'Ponte de glúteo unilateral', 'gluteos', ['posterior'], { cue: 'Uma perna estendida no ar. Reps por perna.' }),
  V('hip-thrust-sofa', 'Elevação de quadril unilateral no sofá', 'gluteos', ['posterior'], { eq: ['moveis'], cue: 'Costas apoiadas no sofá, um pé no chão. Reps por perna.' }),
  V('stiff-unilateral-pc', 'Stiff unilateral (peso corporal)', 'posterior', ['gluteos'], { cue: 'Em uma perna, quadril vai para trás e tronco desce reto. Segure algo se precisar. Reps por perna.' }),
  V('nordico-negativa', 'Flexão nórdica — negativa', 'posterior', ['gluteos'], { eq: ['moveis'], cue: 'Ajoelhado, pés presos embaixo do sofá; desça o tronco reto o mais devagar possível e apoie as mãos.' }),
  V('nordico', 'Flexão nórdica', 'posterior', ['gluteos'], { eq: ['moveis'], cue: 'Desce e volta só com os posteriores. Muito difícil — comece com negativas.' }),

  // Core
  V('prancha', 'Prancha (segundos)', 'abdomen', [], { iso: true, cue: 'Cotovelos sob os ombros, glúteo contraído, sem afundar a lombar.' }),
  V('hollow', 'Hollow body / canoa (s)', 'abdomen', [], { iso: true, cue: 'Lombar colada no chão, braços e pernas estendidos e baixos.' }),
  V('elevacao-pernas', 'Elevação de pernas deitado', 'abdomen', [], { cue: 'Lombar no chão, pernas sobem e descem sem encostar.' }),
  V('elevacao-joelhos-barra', 'Elevação de joelhos na barra', 'abdomen', ['antebraco'], { eq: ['barra'], cue: 'Pendurado, joelhos até o peito sem balançar.' }),
  V('dragon-flag-negativa', 'Dragon flag — negativa', 'abdomen', [], { eq: ['moveis'], cue: 'Deitado no banco/chão segurando o sofá atrás da cabeça; desça o corpo reto devagar.' }),
  V('elevacao-pernas-barra', 'Elevação de pernas na barra', 'abdomen', ['antebraco'], { eq: ['barra'], cue: 'Pernas estendidas até a altura do quadril ou mais.' }),

  // Acessórios (sem teste)
  V('panturrilha-degrau', 'Panturrilha no degrau', 'panturrilha', [], { cue: 'Ponta dos pés no degrau, desça o calcanhar até alongar e suba 1 s.' }),
  V('panturrilha-unilateral', 'Panturrilha unilateral no degrau', 'panturrilha', [], { cue: 'Uma perna, segure na parede. Reps por perna.' }),
  V('rosca-mochila', 'Rosca com mochila', 'biceps', ['antebraco'], { needs: ['mochila'], cue: 'Segure a mochila pelas alças, cotovelos colados.' }),
  V('rosca-elastico', 'Rosca com elástico', 'biceps', ['antebraco'], { needs: ['elastico'], cue: 'Pise no elástico; suba e desça controlando.' }),
  V('remada-mochila', 'Remada curvada com mochila', 'costas', ['biceps'], { needs: ['mochila'], cue: 'Tronco inclinado, costas retas, puxe a mochila até a barriga.' }),
  V('remada-elastico', 'Remada com elástico', 'costas', ['biceps'], { needs: ['elastico'], cue: 'Elástico preso na porta na altura do peito.' }),
  V('triceps-mesa', 'Tríceps testa no peso corporal (na mesa)', 'triceps', [], { eq: ['moveis'], cue: 'Mãos na borda da mesa, corpo inclinado: dobre só os cotovelos e leve a cabeça abaixo da borda.' }),
];

export const VAR = Object.fromEntries(VARIATIONS.map((v) => [v.id, v]));

// Escadas por padrão. `entry` = por onde o teste começa (primeira disponível da lista).
// `unit` = como é medido no teste.
export const LADDERS = {
  push: { label: 'Flexão', short: 'Empurrar', steps: ['flexao-parede', 'flexao-inclinada', 'flexao-joelhos', 'flexao', 'flexao-diamante', 'flexao-declinada', 'flexao-arqueiro', 'flexao-pseudo-planche', 'flexao-um-braco'], entry: ['flexao'] },
  pullV: { label: 'Barra fixa', short: 'Puxar (barra)', steps: ['escapula-barra', 'barra-negativa', 'barra-elastico', 'barra-supinada', 'barra-fixa', 'barra-arqueiro', 'barra-lastro'], entry: ['barra-fixa'] },
  pullH: { label: 'Remada', short: 'Puxar (remada)', steps: ['ytw', 'remada-toalha', 'remada-mesa-joelhos', 'remada-argolas', 'remada-mesa', 'remada-mesa-pes', 'remada-unilateral-pc'], entry: ['remada-mesa', 'remada-argolas', 'remada-toalha', 'ytw'] },
  squat: { label: 'Agachamento', short: 'Pernas', steps: ['agachamento-assistido', 'agachamento-pc', 'afundo-pc', 'bulgaro-pc', 'bulgaro-mochila', 'agachamento-skater', 'pistol-assistido', 'pistol'], entry: ['agachamento-pc'], passBonus: 5 },
  hinge: { label: 'Posterior e glúteo', short: 'Posterior', steps: ['ponte-gluteo', 'ponte-unilateral', 'hip-thrust-sofa', 'stiff-unilateral-pc', 'nordico-negativa', 'nordico'], entry: ['ponte-unilateral'], passBonus: 5 },
  pushV: { label: 'Ombros', short: 'Ombros', steps: ['pike', 'pike-elevada', 'parada-parede', 'hspu-negativa', 'hspu'], entry: ['pike'] },
  dip: { label: 'Mergulho', short: 'Mergulho', steps: ['dip-banco', 'dip-banco-elevado', 'paralelas', 'paralelas-lastro'], entry: ['paralelas', 'dip-banco'] },
  core: { label: 'Abdômen', short: 'Core', steps: ['prancha', 'hollow', 'elevacao-pernas', 'elevacao-joelhos-barra', 'dragon-flag-negativa', 'elevacao-pernas-barra'], entry: ['prancha'] },
};

// Ordem do teste (os mais importantes primeiro).
export const TEST_ORDER = ['push', 'pullV', 'pullH', 'squat', 'hinge', 'pushV', 'dip', 'core'];

export const CALI_GOALS = {
  hipertrofia: { label: 'Hipertrofia', hint: 'Ganhar massa muscular', reps: [8, 12], iso: [30, 45], sets: 3, rest: 90, rpe: '8-9' },
  forca: { label: 'Força e habilidades', hint: 'Variações difíceis, poucas reps', reps: [4, 8], iso: [15, 30], sets: 4, rest: 150, rpe: '8' },
  resistencia: { label: 'Resistência e definição', hint: 'Mais reps, pouco descanso', reps: [12, 20], iso: [40, 60], sets: 3, rest: 45, rpe: '7-8' },
};

// Para o catálogo de exercícios do app.
export const CALI_RAW = VARIATIONS.map((v) => [v.id, v.name, v.primary, v.secondary]);
