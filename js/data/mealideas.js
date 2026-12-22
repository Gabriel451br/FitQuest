// Ideias de cardápio para o nutricionista assistido. Só a COMBINAÇÃO de alimentos: as
// quantidades são calculadas pelo solver para a meta de cada refeição (o "g" daqui só vale
// para itens livres — salada, legumes, café, leite em pouca quantidade — que ficam fixos).
//
// Base: Guia Alimentar para a População Brasileira (refeições à base de comida de verdade,
// arroz e feijão no almoço/jantar, legumes e verduras no prato, frutas no café e lanches) +
// práticas comuns de nutrição esportiva (proteína em 3–5 refeições, carboidrato perto do
// treino, whey só como complemento). Ids da TACO/UNICAMP (e 9xxx = rótulos médios).
//
// slots: cafe · lanche (lanches da manhã/tarde) · ceia · prato (almoço e jantar)
// tags: rapido (≤10 min) · barato · marmita · vegetariano · semlactose · pos (pós-treino) · doce

const I = (id, name, slots, tags, items, tip) => ({ id, name, slots, tags, items: items.map((x) => (Array.isArray(x) ? { foodId: x[0], g: x[1] } : { foodId: x })), tip });

export const IDEA_TAGS = [
  ['rapido', 'Rápido'],
  ['barato', 'Barato'],
  ['marmita', 'Marmita'],
  ['pos', 'Pós-treino'],
  ['vegetariano', 'Vegetariano'],
  ['semlactose', 'Sem lactose'],
];
// filtros que são restrição (escondem o que não serve) × preferência (só ordenam)
export const RESTRICTIONS = new Set(['vegetariano', 'semlactose']);

export const MEAL_IDEAS = [
  // --- Café da manhã -----------------------------------------------------------------------
  I('cafe-pao-ovos', 'Pão francês com ovos mexidos e mamão', ['cafe'], ['barato', 'rapido', 'semlactose'],
    [53, 488, 225, [471, 100]], 'Mexa os ovos com um fio de azeite ou na frigideira antiaderente. Mamão pode virar qualquer fruta.'),
  I('cafe-tapioca-frango', 'Tapioca de frango com queijo branco', ['cafe', 'lanche'], ['rapido'],
    [9005, 410, 461], 'Use o frango desfiado que sobrou do almoço. Queijo minas frescal derrete bem.'),
  I('cafe-crepioca', 'Crepioca com cottage e fruta', ['cafe', 'lanche'], ['rapido', 'vegetariano'],
    [488, 9005, 9014, 239], 'Bata 1 ovo + goma de tapioca e faça como panqueca. Recheie com cottage.'),
  I('cafe-cuscuz-ovo', 'Cuscuz nordestino com ovo e queijo', ['cafe', 'prato'], ['barato', 'vegetariano'],
    [533, 488, 461, [471, 100]], 'Cuscuz de flocão no cuscuzeiro; ovo cozido ou frito sem muito óleo.'),
  I('cafe-mingau', 'Mingau de aveia proteico com banana', ['cafe', 'lanche', 'ceia'], ['pos', 'doce', 'vegetariano'],
    [7, [9002, 200], 9003, 182], 'Cozinhe a aveia no leite e misture o whey no fim, fora do fogo, para não empelotar.'),
  I('cafe-iogurte-granola', 'Iogurte grego com granola e morango', ['cafe', 'lanche'], ['rapido', 'doce', 'vegetariano'],
    [9006, 9011, 239], 'Monte no pote na noite anterior (granola separada para não amolecer).'),
  I('cafe-overnight', 'Overnight oats (aveia, iogurte, chia e banana)', ['cafe', 'lanche'], ['marmita', 'doce', 'vegetariano'],
    [7, 9006, 9016, 182], 'Misture tudo num pote e deixe na geladeira de um dia para o outro.'),
  I('cafe-sanduiche-peru', 'Sanduíche de pão integral, peito de peru e queijo', ['cafe', 'lanche'], ['rapido'],
    [52, 9010, 461, [157, 40]], 'Dá para tostar na sanduicheira. Tomate e folhas à vontade.'),
  I('cafe-panqueca-banana', 'Panqueca de banana com aveia', ['cafe', 'lanche'], ['doce', 'semlactose', 'vegetariano'],
    [488, 182, 7, 507], 'Amasse a banana, misture ovos e aveia e doure dos dois lados. Mel por cima.'),
  I('cafe-omelete', 'Omelete de legumes com pão integral e laranja', ['cafe'], ['semlactose', 'vegetariano'],
    [488, [157, 50], [119, 30], 52, 214], 'Tomate e espinafre picados no ovo; frigideira antiaderente.'),
  I('cafe-vitamina', 'Vitamina de banana com whey e pasta de amendoim', ['cafe', 'lanche'], ['rapido', 'pos', 'doce', 'vegetariano'],
    [[9002, 250], 182, 9003, 7, 9004], 'Bata tudo no liquidificador com gelo. Ótima para tomar no caminho.'),
  I('cafe-pao-amendoim', 'Pão integral com pasta de amendoim, banana e leite', ['cafe', 'lanche'], ['rapido', 'barato', 'vegetariano'],
    [52, 9004, 182, [9002, 200]], 'Fatias de banana sobre a pasta de amendoim. Canela combina.'),
  I('cafe-batata-ovos', 'Batata-doce com ovos e café', ['cafe', 'lanche'], ['barato', 'semlactose', 'vegetariano', 'marmita'],
    [88, 488, [471, 100]], 'Deixe batata-doce cozida pronta na geladeira para a semana.'),
  I('cafe-tofu', 'Tofu mexido com pão e tomate', ['cafe'], ['semlactose', 'vegetariano'],
    [584, 53, [157, 50], 260], 'Esfarele o tofu na frigideira com cúrcuma, sal e azeite — lembra ovo mexido.'),
  I('cafe-pao-queijo-ovo', 'Pão de queijo com ovos e fruta', ['cafe'], ['rapido', 'vegetariano'],
    [140, 488, 222], 'Pão de queijo congelado vai direto para a airfryer.'),

  // --- Lanches --------------------------------------------------------------------------------
  I('lan-iogurte-fruta', 'Iogurte grego com fruta e chia', ['lanche', 'ceia'], ['rapido', 'vegetariano'],
    [9006, 239, 9016], 'Qualquer fruta picada serve; chia dá saciedade.'),
  I('lan-fruta-castanha', 'Banana com castanha-do-pará', ['lanche'], ['rapido', 'semlactose', 'vegetariano'],
    [182, 589], 'Lanche de bolsa: não precisa de geladeira.'),
  I('lan-shake', 'Shake de whey com banana e aveia', ['lanche'], ['rapido', 'pos', 'doce', 'vegetariano'],
    [9003, 182, 7], 'Bata com água ou gelo. Bom logo depois do treino.'),
  I('lan-sanduiche-frango', 'Sanduíche natural de frango', ['lanche', 'cafe'], ['marmita'],
    [52, 410, [110, 30], [79, 15], 469], 'Frango desfiado com ricota temperada, cenoura ralada e alface.'),
  I('lan-tapioca-ovo', 'Tapioca com ovo', ['lanche', 'cafe'], ['rapido', 'barato', 'semlactose', 'vegetariano'],
    [9005, 488], 'Ovo mexido ou cozido fatiado; orégano e tomate combinam.'),
  I('lan-cottage-peru', 'Torrada integral com cottage e peito de peru', ['lanche', 'cafe'], ['rapido'],
    [52, 9014, 9010], 'Bem proteico e leve.'),
  I('lan-ovos-fruta', 'Ovos cozidos com laranja', ['lanche'], ['rapido', 'barato', 'semlactose', 'vegetariano'],
    [488, 214], 'Cozinhe uma dúzia no domingo e deixe na geladeira.'),
  I('lan-pre-treino', 'Batata-doce com frango (pré-treino)', ['lanche'], ['marmita', 'semlactose'],
    [88, 410], 'Coma 1–2 h antes do treino. Pode ser a sobra do almoço.'),
  I('lan-atum', 'Atum com biscoito integral e tomate', ['lanche'], ['rapido', 'semlactose'],
    [277, 13, [157, 60]], 'Escorra o óleo do atum; limão e cebola deixam com cara de patê.'),
  I('lan-ricota-mel', 'Pão com ricota e mel', ['lanche', 'cafe'], ['rapido', 'barato', 'doce', 'vegetariano'],
    [53, 469, 507], 'Ricota amassada com uma pitada de sal e mel por cima.'),
  I('lan-iogurte-aveia', 'Iogurte natural com aveia e banana', ['lanche', 'ceia'], ['rapido', 'barato', 'vegetariano'],
    [449, 7, 182], 'Versão mais barata do iogurte grego.'),
  I('lan-leite-whey', 'Leite com whey e fruta', ['lanche', 'ceia'], ['rapido', 'pos', 'vegetariano'],
    [9002, 9003, 222], 'Prático para fechar a proteína do dia.'),
  I('lan-cuscuz-frango', 'Cuscuz com frango desfiado', ['lanche'], ['marmita', 'barato', 'semlactose'],
    [533, 410, [157, 40]], 'Lanche reforçado para quem treina à tarde.'),

  // --- Ceia --------------------------------------------------------------------------------
  I('ceia-cottage', 'Cottage com morangos', ['ceia', 'lanche'], ['rapido', 'vegetariano'],
    [9014, 239], 'Proteína de digestão lenta antes de dormir.'),
  I('ceia-ovos', 'Ovos mexidos com tomate', ['ceia'], ['rapido', 'barato', 'semlactose', 'vegetariano'],
    [488, [157, 60]], 'Leve e com pouco carboidrato.'),
  I('ceia-iogurte-pasta', 'Iogurte grego com pasta de amendoim', ['ceia', 'lanche'], ['rapido', 'doce', 'vegetariano'],
    [9006, 9004], 'Misture a pasta no iogurte; canela por cima.'),

  // --- Almoço e jantar --------------------------------------------------------------------
  I('prato-pf-frango', 'Arroz, feijão, frango grelhado e salada', ['prato'], ['barato', 'marmita', 'semlactose'],
    [3, 561, 410, [78, 40], [157, 60], 260], 'O clássico. Salada à vontade e um fio de azeite.'),
  I('prato-moida-legumes', 'Arroz, feijão preto, carne moída e legumes', ['prato'], ['barato', 'marmita', 'semlactose'],
    [3, 567, 9018, [109, 60], [72, 80], 260], 'Patinho moído refogado com cenoura e abobrinha.'),
  I('prato-bife', 'Bife de contra-filé, arroz, feijão e salada', ['prato'], ['semlactose'],
    [346, 3, 561, [79, 40], [161, 60], 260], 'Bife grelhado sem a capa de gordura.'),
  I('prato-peixe-batata', 'Tilápia com batata e brócolis', ['prato'], ['rapido', 'semlactose'],
    [9009, 91, [100, 100], 260], 'Peixe e batata na airfryer em 15 min; brócolis no vapor.'),
  I('prato-bolonhesa', 'Macarrão à bolonhesa de patinho', ['prato'], ['marmita'],
    [9013, 9018, [159, 80], 464, [78, 30]], 'Molho de tomate com carne moída; parmesão por cima.'),
  I('prato-marmita-fit', 'Batata-doce, frango e legumes', ['prato'], ['marmita', 'semlactose'],
    [88, 410, [100, 80], [109, 60], 260], 'Monte 5 marmitas de uma vez; congelam bem.'),
  I('prato-salmao', 'Salmão, arroz integral e abobrinha', ['prato'], ['semlactose'],
    [317, 1, [72, 100], [79, 30]], 'Salmão já tem gordura boa — normalmente não precisa de azeite.'),
  I('prato-carne-panela', 'Carne de panela com mandioca e chuchu', ['prato'], ['barato', 'marmita', 'semlactose'],
    [351, 129, [112, 100], [79, 30]], 'Coxão mole na pressão com a mandioca e o chuchu.'),
  I('prato-ovo-pf', 'Arroz, feijão, omelete e salada', ['prato'], ['barato', 'rapido', 'vegetariano', 'semlactose'],
    [3, 561, 488, [157, 60], [78, 30], 260], 'Jantar de 10 minutos com o arroz e feijão da semana.'),
  I('prato-lentilha', 'Lentilha, arroz, ovo e beterraba', ['prato'], ['barato', 'vegetariano', 'semlactose'],
    [577, 3, 488, [97, 60], 260], 'Lentilha no lugar do feijão: mais proteína.'),
  I('prato-bowl-vegano', 'Bowl de arroz integral, grão-de-bico e carne de soja', ['prato'], ['vegetariano', 'semlactose', 'marmita'],
    [1, 9012, 9015, [100, 80], 260], 'Proteína de soja refogada com shoyu e páprica; grão-de-bico assado crocante.'),
  I('prato-soja-bolonhesa', 'Macarrão com proteína de soja à bolonhesa', ['prato'], ['barato', 'vegetariano', 'semlactose'],
    [9013, 9015, [159, 80], 260, [78, 30]], 'PTS hidratada e refogada no molho de tomate com azeite.'),
  I('prato-cuscuz-frango', 'Cuscuz com frango desfiado e salada', ['prato'], ['barato', 'semlactose'],
    [533, 410, [161, 60], [79, 30], 260], 'Jantar nordestino leve.'),
  I('prato-sardinha', 'Sardinha assada, arroz, feijão e couve', ['prato'], ['barato', 'semlactose'],
    [318, 3, 567, [115, 50], 260], 'Sardinha é barata e rica em ômega-3. Couve refogada no alho.'),
  I('prato-lombo', 'Lombo suíno, arroz, feijão e couve', ['prato'], ['semlactose', 'marmita'],
    [432, 3, 561, [115, 50], 260], 'Lombo assado é magro e rende para a semana.'),
  I('prato-pure', 'Frango com purê de batata e cenoura', ['prato'], ['marmita'],
    [410, 91, [109, 80], [9002, 50], 261], 'Purê com um pouco de leite e manteiga.'),
  I('prato-churrasco', 'Alcatra, mandioca e vinagrete', ['prato'], ['semlactose'],
    [370, 129, [161, 80], [79, 30]], 'Churrasco magro de fim de semana.'),
  I('prato-camarao', 'Camarão, arroz e salada', ['prato'], ['rapido', 'semlactose'],
    [284, 3, [79, 40], [157, 60], 260], 'Camarão refogado no alho em 5 minutos.'),
  I('prato-hamburguer', 'Hambúrguer caseiro de patinho no pão', ['prato'], ['rapido'],
    [9018, 53, 463, [157, 40], [79, 20]], 'Molde o patinho moído temperado; mozarela por cima.'),
  I('prato-lagarto', 'Lagarto, arroz integral, feijão e legumes', ['prato'], ['marmita', 'semlactose'],
    [363, 1, 561, [118, 80], [109, 60], 260], 'Carne assada fatiada fica ótima na marmita.'),
];

export const slotOf = (mealKey) => (mealKey === 'almoco' || mealKey === 'jantar' ? 'prato' : mealKey === 'cafe' ? 'cafe' : mealKey === 'ceia' ? 'ceia' : 'lanche');

// Ideias para uma refeição: restrições escondem, preferências vêm primeiro.
export function ideasFor(mealKey, prefs = []) {
  const slot = slotOf(mealKey);
  const must = prefs.filter((t) => RESTRICTIONS.has(t));
  const like = prefs.filter((t) => !RESTRICTIONS.has(t));
  return MEAL_IDEAS
    .filter((x) => x.slots.includes(slot) && must.every((t) => x.tags.includes(t)))
    .map((x, i) => ({ x, i, score: like.filter((t) => x.tags.includes(t)).length * 100 - (x.slots[0] === slot ? 0 : 10) - i * 0.01 }))
    .sort((a, b) => b.score - a.score)
    .map((r) => r.x);
}

// --- Trocas: grupos de alimentos equivalentes (mesma função na refeição) ------------------
export const SWAP_GROUPS = [
  { label: 'Carnes, peixes e ovos', ids: [410, 398, 413, 377, 9018, 346, 351, 363, 370, 383, 432, 9009, 301, 308, 317, 277, 318, 284, 488, 584, 9015] },
  { label: 'Proteínas do café e lanche', ids: [488, 9008, 9006, 9014, 469, 461, 449, 9010, 9003, 9019, 410, 277, 584] },
  { label: 'Arroz, massas e tubérculos', ids: [3, 1, 5, 9013, 88, 91, 129, 102, 533, 62, 45] },
  { label: 'Feijões e leguminosas', ids: [561, 567, 577, 9012, 560] },
  { label: 'Pães e cereais', ids: [53, 52, 48, 9005, 533, 7, 9011, 13, 140, 88, 9007] },
  { label: 'Frutas', ids: [182, 179, 225, 226, 222, 239, 214, 164, 256, 228, 235, 207, 197, 243, 168, 236] },
  { label: 'Gorduras boas', ids: [260, 163, 589, 588, 558, 9004, 9016, 594, 261] },
  { label: 'Verduras e legumes', ids: [78, 79, 77, 157, 161, 100, 109, 110, 70, 72, 112, 97, 115, 118, 64, 142, 149, 150, 162, 95, 119] },
  { label: 'Leites e bebidas', ids: [9002, 9001, 9017, 582, 471] },
];

// Alternativas para um alimento: os grupos que o contêm (ordem do grupo), sem repetir.
export function swapOptions(foodId, exclude = []) {
  const ex = new Set([foodId, ...exclude]);
  const out = [];
  for (const g of SWAP_GROUPS) if (g.ids.includes(foodId)) for (const id of g.ids) if (!ex.has(id)) { ex.add(id); out.push(id); }
  return out;
}
