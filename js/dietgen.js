// Gerador de plano alimentar. Puro (sem DOM).
//
// Em vez de uma lista fixa de cardápios, cada refeição nasce de um MODELO (ex.: "pão + ovos +
// queijo + fruta") combinado com os alimentos que você come. Cada combinação passa pelo
// solver, que calcula as quantidades para a meta da refeição, e recebe uma nota: quanto bate
// a meta, se as porções são de gente, custo, preparo, gosto e repetição no resto do plano.
// O plano sai como o de um nutricionista: 3 opções por refeição, todas equivalentes em
// macros, então qualquer combinação do dia fecha a meta.
import { solveMeal, mealStatus, mealTargets, newDiet, isMainMeal } from './mealsolver.js';
import { MEAL_IDEAS, slotOf } from './data/mealideas.js';
import { traitOf, allowed, has } from './data/foodtraits.js';
import { getFood, sumMacros } from './foods.js';

const FRUTA = [225, 182, 222, 239, 164, 228, 197, 214, 235, 207];
const FRUTA_IOG = [239, 182, 222, 256, 228, 207, 225];
const PAO = [53, 52, 48];
const QUEIJO = [461, 9014, 469, null];
const ARROZ = [3, 1];
const FEIJAO = [561, 567, 577];
const FOLHA = [78, 79, 77];
const LEG = [100, 109, 72, 112, 97, 118, 64, 162, 95];
const CARNE = [410, 377, 9018, 413, 351, 432, 363, 370];
const PEIXE = [9009, 301, 317, 318];
const LEITE = [9002, 582];
const GORD = [260];
const cafe = ['=', 471, 100];
const salada = ['=', FOLHA, 40];
const tomate = ['=', 157, 60];
const legume = ['=', LEG, 100];

// [id, refeições, marcas, modelo de nome, partes, preparo]
// marcas: rapido (≤10 min) · barato · marmita · caseiro · fit · doce
// {n} no nome = parte n; partes com null são opcionais; ['=', id|lista, g] = porção fixa.
const T = [
  // --- café da manhã -----------------------------------------------------------------------
  ['cf-pao-ovo', ['cafe'], ['rapido', 'barato', 'caseiro'], '{0} com {1} e {2}', [PAO, [488], QUEIJO, FRUTA, cafe], 'Ovos mexidos em fogo baixo na frigideira antiaderente. Fruta à parte.'],
  ['cf-pao-ovo-clara', ['cafe'], ['rapido', 'fit'], '{0} com ovos e claras', [PAO, [488], [9008], FRUTA, cafe], 'Misture claras e ovos e mexa em fogo baixo: mais proteína sem subir a gordura.'],
  ['cf-tapioca', ['cafe', 'lanche'], ['rapido', 'barato', 'caseiro'], 'Tapioca com {1} e {2}', [[9005], [488, 410, 9010], QUEIJO, FRUTA, cafe], 'Goma peneirada na frigideira quente, 1 a 2 min de cada lado.'],
  ['cf-cuscuz', ['cafe', 'prato'], ['barato', 'caseiro'], 'Cuscuz com {1} e {2}', [[533], [488], [461, 463, 9014, null], FRUTA, cafe], 'Hidrate o flocão por 10 min e leve ao vapor por mais 10.'],
  ['cf-cuscuz-frango', ['cafe', 'lanche'], ['barato', 'caseiro', 'marmita'], 'Cuscuz com {1} desfiado', [[533], [410, 277], [461, null], tomate, GORD], 'Frango que sobrou do almoço, com tomate e um fio de azeite.'],
  ['cf-mingau', ['cafe', 'lanche', 'ceia'], ['rapido', 'doce', 'fit'], 'Mingau de aveia com {2} e {3}', [[7], LEITE, [9003], [182, 222, 239], [9004, 9016, null]], 'Aveia no leite até engrossar; whey só depois de tirar do fogo.'],
  ['cf-creme-arroz', ['cafe', 'lanche'], ['rapido', 'doce', 'fit'], 'Creme de arroz com whey e {2}', [[9007], [9003], [182, 239, 222], [9004]], 'Creme de arroz com água ou leite; whey por último.'],
  ['cf-iogurte', ['cafe', 'lanche', 'ceia'], ['rapido', 'doce'], '{0} com {1} e {2}', [[9006, 449], [9011, 7], FRUTA_IOG, [9004, 9016, 589, null]], 'Monte na hora para a granola não amolecer.'],
  ['cf-iogurte-whey', ['cafe', 'lanche', 'ceia'], ['rapido', 'doce', 'fit'], '{0} batido com whey, {2} e {3}', [[9006, 449], [9003], [7, 9011], FRUTA_IOG, [9004, 9016, null]], 'Misture o whey no iogurte com um garfo: vira um creme.'],
  ['cf-overnight', ['cafe'], ['marmita', 'doce', 'fit'], 'Aveia dormida com {1} e {3}', [[7], [9006, 449], [9003, null], [182, 239, 222], [9016]], 'Na noite anterior, no pote, geladeira. Dura 3 dias.'],
  ['cf-panqueca', ['cafe', 'lanche'], ['rapido', 'doce', 'fit'], 'Panqueca de {1} com aveia', [[488], [182], [7], [9008, 9003], [9004, 507, null]], 'Amasse a banana, bata com ovos e aveia e doure dos dois lados.'],
  ['cf-crepioca', ['cafe', 'lanche'], ['rapido', 'fit'], 'Crepioca com {2} e {3}', [[9005], [488], [9014, 461, 410], FRUTA], 'Bata o ovo com a goma e faça como panqueca. Recheie.'],
  ['cf-raiz', ['cafe'], ['barato', 'caseiro'], '{0} com ovos e café', [[129, 88, 102], [488], [461, 9008, null], cafe, [261, 260]], 'Raiz já cozida na geladeira economiza 20 minutos.'],
  ['cf-misto', ['cafe', 'lanche'], ['rapido'], 'Sanduíche de {1} com {2}', [[52, 48, 53], [9010], [461, 463, 469], tomate, FRUTA], 'Na sanduicheira ou frio.'],
  ['cf-abacate', ['cafe'], ['rapido', 'fit'], 'Torrada com abacate e ovos', [[52, 48], [163], [488], [9008, null], cafe], 'Abacate amassado com limão e sal, ovo por cima.'],
  ['cf-tofu', ['cafe'], ['rapido'], 'Tofu mexido com {1} e {3}', [[584], PAO, GORD, FRUTA, tomate], 'Esfarele com cúrcuma, sal e azeite.'],
  ['cf-vegana', ['cafe', 'lanche', 'ceia'], ['rapido', 'doce'], 'Vitamina de {1} com aveia e pasta de amendoim', [[582], [182, 239], [7], [9004], [9019, null]], 'Bata com gelo.'],
  ['cf-tapioca-veg', ['cafe', 'lanche'], ['rapido'], 'Tapioca com tofu e tomate', [[9005], [584], tomate, GORD, FRUTA], 'Tofu grelhado com orégano.'],

  // --- lanches --------------------------------------------------------------------------------
  ['ln-shake', ['lanche', 'ceia'], ['rapido', 'fit', 'doce'], 'Shake de whey com {1} e {2}', [[9003], [182, 239, 222], [7], [9002, 582, null], [9004, null]], 'Bata tudo com gelo.'],
  ['ln-shake-veg', ['lanche', 'ceia', 'cafe'], ['rapido', 'fit', 'doce'], 'Shake de proteína vegetal com {1} e {2}', [[9019], [182, 239, 222], [7], [582, 9017], [9004, null]], 'Bata tudo com gelo.'],
  ['ln-iog-fruta', ['lanche', 'ceia'], ['rapido', 'doce'], '{0} com {1} e {2}', [[9006, 449], FRUTA_IOG, [589, 588, 9016, 9004]], 'Cabe na bolsa térmica.'],
  ['ln-sand-frango', ['lanche', 'cafe'], ['marmita', 'fit'], 'Sanduíche de {1} com {2}', [[52, 48], [410, 277], [469, 9014, null], ['=', 110, 30], ['=', 79, 20]], 'Frango desfiado com cenoura ralada e folhas.'],
  ['ln-ovo-fruta', ['lanche', 'ceia'], ['rapido', 'barato'], 'Ovos cozidos com {1}', [[488], [222, 182, 214, 197], [589, 588, null]], 'Cozinhe uma dúzia no domingo.'],
  ['ln-raiz-frango', ['lanche'], ['marmita', 'barato', 'fit'], '{0} com {1}', [[88, 129], [410, 9018, 377], GORD], 'Bom 1 a 2 h antes do treino.'],
  ['ln-atum', ['lanche', 'cafe'], ['rapido'], '{0} com patê de atum', [[13, 52, 53], [277], [469, 9014, null], tomate], 'Atum escorrido com ricota e limão.'],
  ['ln-pao-pasta', ['lanche'], ['rapido', 'barato', 'doce'], '{0} com pasta de amendoim e {2}', [PAO, [9004], [182], [9002, 582, 9006]], 'Banana em rodelas e canela.'],
  ['ln-fruta-whey', ['lanche', 'ceia'], ['rapido', 'fit'], 'Whey com {1} e {2}', [[9003], [182, 222, 243, 228], [589, 588, 558]], 'Dá para levar: whey na coqueteleira e a fruta na mão.'],
  ['ln-acai', ['lanche'], ['doce', 'rapido'], 'Açaí com {1}, granola e whey', [[168], [182, 239], [9011], [9003]], 'Polpa sem xarope batida com a fruta.'],
  ['ln-arroz-leve', ['lanche'], ['marmita', 'caseiro', 'barato'], 'Marmita pequena: {0} com {1}', [[3, 1], [410, 9018, 413], ['=', LEG, 60], GORD], 'Metade de um almoço. Funciona para quem treina à noite.'],
  ['ln-grao', ['lanche'], ['marmita'], 'Salada de {0} com {1}', [[9012, 577], [584, 9015, 277], tomate, GORD], 'Fria, com limão e salsinha.'],

  // --- ceia ----------------------------------------------------------------------------------
  ['ce-cottage', ['ceia', 'lanche'], ['rapido'], '{0} com {1}', [[9014, 9006], [239, 222, 225, 207], [589, 9016, 9004, null]], 'Leve e com proteína de digestão lenta.'],
  ['ce-ovos', ['ceia'], ['rapido', 'barato'], 'Omelete de {1}', [[488], ['=', [157, 119, 72], 60], [9008, 461, null], [52, 9005, null]], 'Dois minutos de cada lado, tampado.'],
  ['ce-leite', ['ceia'], ['rapido', 'barato', 'doce'], 'Leite com {1} e {2}', [LEITE, [7], [182, 222], [9003, 9004]], 'Morno, com canela.'],

  // --- almoço e jantar -----------------------------------------------------------------------
  ['pr-pf', ['prato'], ['barato', 'marmita', 'caseiro'], '{0}, {1}, {2} e salada', [ARROZ, FEIJAO, CARNE, GORD, salada, tomate], 'O prato feito que funciona. Azeite só no final.'],
  ['pr-pf-legume', ['prato'], ['barato', 'marmita', 'caseiro'], '{0}, {1}, {2} e {4}', [ARROZ, FEIJAO, CARNE, GORD, legume], 'Legume no vapor ou refogado no alho.'],
  ['pr-fit', ['prato'], ['marmita', 'fit'], '{0} com {1} e {3}', [CARNE.concat(PEIXE), [3, 1, 88, 91, 129], GORD, legume, salada], 'Grelhado + carboidrato + legume. Monte 4 potes de uma vez.'],
  ['pr-peixe', ['prato'], ['rapido', 'fit'], '{0} com {1} e {3}', [PEIXE, [91, 3, 1, 88], GORD, ['=', [100, 162, 72, 118], 100]], 'Peixe na airfryer a 200 °C por 12 min.'],
  ['pr-massa', ['prato'], ['caseiro', 'marmita', 'barato'], 'Macarrão com {1} ao molho de tomate', [[9013], [9018, 410, 277, 9015], ['=', 159, 80], [464, 260], salada], 'Refogue a proteína no próprio molho.'],
  ['pr-panela', ['prato'], ['caseiro', 'barato', 'marmita'], '{0} com {1} e {2}', [[351, 363, 432], [129, 91, 62], ['=', [112, 109, 64, 115], 100], GORD, salada], 'Panela de pressão, 40 min. Rende a semana.'],
  ['pr-escond', ['prato'], ['caseiro', 'marmita'], 'Escondidinho de {1} com purê de {0}', [[129, 91, 88], [9018, 410], [461, 463, null], salada, tomate], 'Purê por cima da carne, forno até dourar.'],
  ['pr-omelete', ['prato'], ['rapido', 'barato', 'caseiro'], '{0}, {1} e omelete', [ARROZ, FEIJAO, [488], [9008, 461, null], salada, tomate], 'Arroz e feijão prontos: jantar em 10 min.'],
  ['pr-bowl', ['prato'], ['fit', 'rapido'], 'Bowl de {0} com {1} e abacate', [ARROZ, [410, 317, 277, 584], [163], ['=', 110, 40], ['=', 142, 60], [560, 45, null]], 'Tudo frio ou morno na mesma tigela. Limão e gergelim.'],
  ['pr-cuscuz', ['prato'], ['caseiro', 'barato', 'rapido'], 'Cuscuz com {1} e salada', [[533], [410, 9018, 318, 277], GORD, [461, null], salada, tomate], 'Jantar nordestino em 15 minutos.'],
  ['pr-lanche', ['prato'], ['rapido'], 'Hambúrguer caseiro no pão', [[53, 52], [9018], [463, 461], salada, tomate, [91, 88, null]], 'Molde a carne temperada; batata na airfryer.'],
  ['pr-wrap-carne', ['prato'], ['caseiro'], 'Strogonoff leve de {1} com arroz', [ARROZ, [410, 377], [449, 9006], ['=', 159, 40], [91, null], GORD, salada], 'Iogurte no lugar do creme de leite, fora do fogo.'],
  ['pr-frutos', ['prato'], ['rapido'], 'Camarão no alho com {1}', [[284], [3, 9013, 129], GORD, salada, tomate], 'Três minutos na frigideira bem quente.'],
  ['pr-veg-graos', ['prato'], ['barato', 'marmita', 'caseiro'], '{0}, {1} e {2} refogada', [ARROZ, [561, 567, 577, 9012], [9015], GORD, legume, salada], 'Hidrate a soja, esprema bem e refogue com páprica.'],
  ['pr-veg-tofu', ['prato'], ['fit'], 'Tofu grelhado com {1} e {4}', [[584], [3, 1, 88], FEIJAO, GORD, legume], 'Seque o tofu com papel antes de grelhar.'],
  ['pr-veg-massa', ['prato'], ['barato', 'marmita'], 'Bolonhesa de {1} com macarrão', [[9013], [9015, 577], ['=', 159, 100], GORD, salada], 'Soja refogada no molho com alho e louro.'],
  ['pr-veg-curry', ['prato'], ['marmita'], 'Curry de {1} com {0}', [[3, 1], [9012, 577], [9015, 584], ['=', [64, 118, 109], 100], GORD], 'Curry, gengibre e um pouco de tomate.'],
];

export const STYLES = {
  caseiro: { label: 'Comida caseira', hint: 'Arroz, feijão, cuscuz, raiz' },
  fit: { label: 'Fitness simples', hint: 'Poucos ingredientes, repete fácil' },
  rapido: { label: 'Rápido', hint: 'Até 10 minutos por refeição' },
  marmita: { label: 'Marmita', hint: 'Dá para fazer de uma vez' },
  barato: { label: 'Econômico', hint: 'Ingredientes mais baratos' },
  doce: { label: 'Algo doce', hint: 'Panqueca, mingau, iogurte' },
};

export const defaultGen = () => ({ styles: ['caseiro'], restrictions: [], like: [], avoid: [], seed: 1 });

// Gerador pseudoaleatório com semente: o mesmo plano se repete; "gerar outro" muda a semente.
function rng(seed) {
  let a = (seed * 2654435761) >>> 0 || 1;
  return () => { a ^= a << 13; a >>>= 0; a ^= a >>> 17; a ^= a << 5; a >>>= 0; return a / 4294967296; };
}
const hash = (str) => { let h = 7; for (const c of str) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };

const title = (t) => t.charAt(0).toUpperCase() + t.slice(1);
function buildName(tpl, picks) {
  // "{n}" vira o nome do alimento; opcional ausente some junto com a ligação (" e ", ", ")
  const n = tpl.replace(/( com | e |, )?\{(\d)\}/g, (_, lig = '', i) => {
    const id = picks[Number(i)];
    return id == null ? '' : `${lig}${traitOf(id)?.name ?? getFood(id)?.name.split(',')[0].toLowerCase()}`;
  });
  return title(n.trim());
}

// Todas as combinações possíveis de um modelo (sorteadas até `limit`), já sem o que não pode.
function combos([id, , tags, nameTpl, parts, tip], gen, rand, limit) {
  const pools = [];
  for (const p of parts) {
    const fixed = p[0] === '=';
    const list = fixed ? [].concat(p[1]) : p;
    const ok = list.filter((x) => x === null || allowed(x, gen));
    // salada, café e afins são dispensáveis; o resto do modelo não
    if (!ok.some((x) => x !== null)) { if (fixed || list.includes(null)) { pools.push([null]); continue; } return []; }
    pools.push(ok);
  }
  const out = new Map();
  const total = pools.reduce((a, p) => a * p.length, 1);
  const tries = Math.min(limit * 3, total * 2);
  for (let k = 0; k < tries && out.size < limit; k++) {
    const pick = pools.map((p) => {
      const liked = p.filter((x) => gen.like?.includes(x));
      return liked.length && rand() < 0.6 ? liked[Math.floor(rand() * liked.length)] : p[Math.floor(rand() * p.length)];
    });
    const ids = pick.filter((x) => x !== null);
    const key = ids.join('-');
    if (out.has(key) || new Set(ids).size !== ids.length) continue;
    out.set(key, {
      tplId: id, tags, tip, name: buildName(nameTpl, pick),
      items: parts.map((p, i) => (pick[i] === null ? null : p[0] === '=' ? { foodId: pick[i], g: p[2], fixed: true } : { foodId: pick[i] })).filter(Boolean),
      core: ids.filter((x) => (getFood(x)?.kcal ?? 0) >= 45 && x !== 260),
    });
  }
  return [...out.values()];
}

// Reforços: quando o modelo sozinho não alcança a meta, entra um complemento do lado do prato.
const BOOST = {
  p: { big: [[9003, 'shake de whey'], [9019, 'shake de proteína vegetal'], [488, 'ovos']], small: [[9003, 'whey'], [9008, 'claras'], [9006, 'iogurte grego'], [9019, 'proteína vegetal']] },
  c: { big: [[182, 'banana'], [214, 'laranja'], [88, 'batata-doce']], small: [[182, 'banana'], [222, 'maçã'], [7, 'aveia'], [53, 'pão']] },
  f: { big: [[260, 'azeite'], [163, 'abacate'], [589, 'castanhas']], small: [[589, 'castanhas'], [9004, 'pasta de amendoim'], [163, 'abacate']] },
};
const SOY = [584, 9015, 582, 9019];

function solveOpt(items, target, mealKey) {
  return solveMeal(items.map((i) => (i.fixed ? { ...i, lock: true } : i)), target, mealKey).filter((i) => i.g > 0).map(({ lock, ...i }) => i);
}
const fitOf = (items, target) => {
  const st = mealStatus(items, target);
  const rel = (k) => Math.abs(st.diff[k]) / Math.max(target[k], FLOORS[k]);
  return { st, fit: rel('p') * 1.3 + rel('c') + rel('f') * 0.8 + rel('kcal') * 1.6 };
};

// Acrescenta até 2 reforços, só se melhorarem de verdade o encaixe na meta.
function boost(opt, target, mealKey, gen) {
  let cur = { ...opt, ...fitOf(opt.items, target) };
  for (let k = 0; k < 2; k++) {
    const need = ['p', 'c', 'f'].map((m) => [m, -cur.st.diff[m] / Math.max(target[m], FLOORS[m])]).filter((x) => x[1] > 0.12).sort((a, b) => b[1] - a[1])[0];
    if (!need) break;
    let best = null;
    for (const [id, label] of BOOST[need[0]][isMainMeal(mealKey) ? 'big' : 'small']) {
      if (cur.items.some((i) => i.foodId === id) || !allowed(id, gen)) continue;
      const items = solveOpt([...opt.items.map((i) => ({ ...i })), ...(cur.extra ?? []).map((x) => ({ foodId: x })), { foodId: id }], target, mealKey);
      const r = fitOf(items, target);
      if (!best || r.fit < best.fit) best = { ...r, items, id, label };
    }
    if (!best || best.fit > cur.fit - 0.12) break;
    cur = { ...cur, ...best, extra: [...(cur.extra ?? []), best.id], labels: [...(cur.labels ?? []), best.label] };
  }
  return { ...opt, items: cur.items, name: cur.labels ? `${opt.name} + ${cur.labels.join(' e ')}` : opt.name };
}

const FLOORS = { p: 10, c: 12, f: 6, kcal: 120 };

/** Nota de uma opção (menor = melhor). Soma o erro nas metas e as penalidades de bom senso. */
function rate(opt, target, mealKey, gen, used) {
  const { st, fit } = fitOf(opt.items, target);
  let pen = 0;
  const big = isMainMeal(mealKey);
  let cost = 0;
  let n = 0;
  for (const it of opt.items) {
    const t = traitOf(it.foodId);
    if (!t || it.fixed) continue;
    cost += t.cost; n++;
    const max = big ? t.maxM : t.maxL;
    if (it.g >= max && (getFood(it.foodId)?.kcal ?? 0) >= 45 && it.foodId !== 260) pen += 0.05; // porção no teto: refeição pesada
    if (used.get(it.foodId)) pen += 0.1 * used.get(it.foodId);
    if (gen.like?.includes(it.foodId)) pen -= 0.1;
    // soja e tofu só aparecem por conta própria em planos sem carne
    else if (SOY.includes(it.foodId) && !gen.restrictions?.some((r) => r === 'vegetariano' || r === 'vegano' || r === 'semlactose')) pen += 0.5;
  }
  const st0 = gen.styles ?? [];
  const match = st0.filter((x) => opt.tags.includes(x)).length;
  if (st0.length) pen += match ? -0.12 * match : 0.25;
  if (st0.includes('barato') && n) pen += (cost / n - 1.4) * 0.35;
  return { st, fit, score: fit + pen };
}

/**
 * Opções para uma refeição, da melhor para a pior, sem repetir modelo + proteína.
 * used: Map(foodId → vezes já usado no plano).
 */
export function mealOptions(mealKey, target, gen = defaultGen(), { count = 3, used = new Map(), usedTpl = new Set(), perTpl = 10 } = {}) {
  const slot = slotOf(mealKey);
  const rand = rng((gen.seed ?? 1) * 7919 + hash(mealKey));
  const cand = [];
  for (const t of T) if (t[1].includes(slot)) cand.push(...combos(t, gen, rand, perTpl));
  // cardápios fixos também concorrem (já trazem combinações testadas e dicas)
  for (const x of MEAL_IDEAS) {
    if (!x.slots.includes(slot) || !x.items.every((i) => allowed(i.foodId, gen))) continue;
    cand.push({ tplId: x.id, tags: [...x.tags, ...(slot === 'prato' ? ['caseiro'] : [])], tip: x.tip, name: x.name, items: x.items.map((i) => (i.g ? { ...i, fixed: true } : { ...i })), core: x.items.filter((i) => !i.g).map((i) => i.foodId) });
  }
  const rated = cand.map((c) => {
    const o = boost({ ...c, items: solveOpt(c.items, target, mealKey) }, target, mealKey, gen);
    const r = rate(o, target, mealKey, gen, used);
    return { ...o, ...r, score: r.score + (usedTpl.has(c.tplId) ? 0.4 : 0) + rand() * 0.12 };
  }).sort((a, b) => a.score - b.score);
  const out = [];
  const seenTpl = new Set();
  const seenProt = new Set();
  const mainProt = (o) => o.items.find((i) => has(i.foodId, 'maxse') || [9003, 9019, 9006, 449, 9014, 584, 9015].includes(i.foodId))?.foodId;
  // 1ª passada exige modelo e proteína diferentes; as seguintes relaxam para completar
  for (const pass of [0, 1, 2]) {
    for (const o of rated) {
      if (out.length >= count) break;
      if (out.includes(o)) continue;
      if (pass < 2 && seenTpl.has(o.tplId)) continue;
      if (pass < 1 && seenProt.has(mainProt(o))) continue;
      if (out.some((x) => x.name === o.name)) continue;
      if (pass < 2 && !o.st.within.kcal) continue;
      out.push(o); seenTpl.add(o.tplId); seenProt.add(mainProt(o));
    }
  }
  return out;
}

const clean = (o) => ({ name: o.name, tip: o.tip, items: o.items.map(({ fixed, ...i }) => i) });

/**
 * Plano completo: { count, trainTime, gen, meals: [{ key, share, sel, opts, items }] }.
 * items é sempre a opção ativa (compatível com o resto do app).
 */
export function generatePlan({ count = 4, trainTime = 'noite', gen = defaultGen(), day, options = 3 }) {
  const d = newDiet({ count, trainTime });
  const tg = mealTargets(d, day);
  const used = new Map();
  const usedTpl = new Set();
  // as refeições grandes escolhem primeiro; os lanches se adaptam ao que sobrou
  const order = [...d.meals].sort((a, b) => b.share - a.share);
  const picked = {};
  for (const m of order) {
    const opts = mealOptions(m.key, tg[m.key], gen, { count: options, used, usedTpl });
    for (const o of opts) {
      usedTpl.add(o.tplId);
      for (const id of o.core) used.set(id, (used.get(id) ?? 0) + 1);
    }
    picked[m.key] = opts.map(clean);
  }
  return {
    ...d, gen, prefs: [],
    meals: d.meals.map((m) => ({ ...m, sel: 0, opts: picked[m.key], items: (picked[m.key][0]?.items ?? []).map((i) => ({ ...i })) })),
  };
}

// Troca a opção ativa de uma refeição.
export function selectOption(meal, i) {
  const o = meal.opts?.[i];
  return o ? { ...meal, sel: i, items: o.items.map((x) => ({ ...x })) } : meal;
}

// Dia i do rodízio (0…6): cada refeição usa a opção seguinte, para variar a semana.
export function rotationDay(diet, i) {
  return { ...diet, meals: diet.meals.map((m, k) => (m.opts?.length ? selectOption(m, (i + k) % m.opts.length) : m)) };
}

export const planTotals = (diet) => sumMacros(diet.meals.flatMap((m) => m.items));

// Recalcula as quantidades (opções e refeição ativa) quando as metas do dia mudam.
export function resolvePlan(diet, day) {
  const tg = mealTargets(diet, day);
  return {
    ...diet,
    meals: diet.meals.map((m) => ({
      ...m,
      items: solveMeal(m.items, tg[m.key], m.key),
      ...(m.opts ? { opts: m.opts.map((o) => ({ ...o, items: solveMeal(o.items, tg[m.key], m.key) })) } : {}),
    })),
  };
}

// Quantas refeições combinam com as calorias (refeição de 200 kcal não vira prato).
export const suggestedMeals = (kcal) => (kcal < 1700 ? 4 : kcal < 2600 ? 4 : kcal < 3200 ? 5 : 6);
