// O que o gerador de plano precisa saber de cada alimento, além dos macros:
// porção que alguém de fato come (mín/máx), custo relativo, e para quem serve.
//
// [id, nome curto, mín g, máx g (café/lanche), máx g (almoço/jantar), custo 1–3, marcas]
// marcas: m carne bovina · a ave · x porco · s peixe/fruto do mar · e ovo · l lactose
//         g glúten · n castanha/amendoim · h mel · r pronto em até 5 min
const ROWS = [
  // proteínas
  [410, 'frango grelhado', 80, 150, 250, 2, 'a'],
  [398, 'coxa de frango', 100, 200, 300, 1, 'a'],
  [413, 'sobrecoxa assada', 100, 200, 250, 1, 'a'],
  [377, 'patinho grelhado', 80, 150, 220, 2, 'm'],
  [9018, 'carne moída', 75, 150, 225, 2, 'm'],
  [346, 'contra-filé', 80, 150, 220, 3, 'm'],
  [351, 'carne de panela', 80, 150, 220, 2, 'm'],
  [363, 'lagarto', 80, 150, 220, 2, 'm'],
  [370, 'alcatra', 80, 150, 220, 3, 'm'],
  [383, 'picanha sem gordura', 80, 150, 200, 3, 'm'],
  [432, 'lombo suíno', 80, 150, 220, 2, 'x'],
  [9009, 'tilápia', 100, 200, 300, 2, 's'],
  [301, 'merluza assada', 100, 200, 300, 2, 's'],
  [308, 'pescada', 100, 200, 250, 2, 's'],
  [317, 'salmão', 100, 150, 200, 3, 's'],
  [277, 'atum', 60, 120, 180, 2, 'sr'],
  [318, 'sardinha', 80, 150, 220, 1, 's'],
  [284, 'camarão', 100, 200, 300, 3, 's'],
  [488, 'ovos', 50, 200, 200, 1, 'er'],
  [9008, 'claras', 60, 240, 240, 2, 'er'],
  [584, 'tofu', 90, 240, 300, 3, ''],
  [9015, 'proteína de soja', 75, 150, 250, 1, ''],
  [9010, 'peito de peru', 30, 90, 90, 2, 'ar'],
  [9003, 'whey', 30, 60, 60, 3, 'lr'],
  [9019, 'proteína vegetal', 30, 60, 60, 3, 'r'],
  [9006, 'iogurte grego', 100, 300, 300, 2, 'lr'],
  [449, 'iogurte natural', 170, 340, 340, 1, 'lr'],
  [9014, 'cottage', 50, 200, 200, 3, 'lr'],
  [469, 'ricota', 30, 120, 120, 2, 'lr'],
  [461, 'queijo minas', 30, 60, 60, 2, 'lr'],
  [463, 'mozarela', 20, 60, 60, 2, 'lr'],
  [464, 'parmesão', 5, 20, 20, 2, 'lr'],
  // carboidratos
  [3, 'arroz branco', 75, 200, 350, 1, ''],
  [1, 'arroz integral', 75, 200, 350, 1, ''],
  [5, 'arroz', 75, 200, 350, 1, ''],
  [9013, 'macarrão', 100, 220, 350, 1, 'g'],
  [88, 'batata-doce', 100, 300, 450, 1, ''],
  [91, 'batata cozida', 130, 300, 500, 1, ''],
  [129, 'mandioca', 90, 200, 350, 1, ''],
  [102, 'cará', 90, 250, 400, 2, ''],
  [533, 'cuscuz', 100, 250, 350, 1, 'r'],
  [62, 'polenta', 100, 200, 350, 1, ''],
  [45, 'milho verde', 40, 100, 120, 1, 'r'],
  [561, 'feijão', 70, 140, 280, 1, ''],
  [567, 'feijão preto', 70, 140, 280, 1, ''],
  [577, 'lentilha', 70, 140, 280, 1, ''],
  [9012, 'grão-de-bico', 70, 140, 250, 2, ''],
  [560, 'ervilha', 40, 100, 120, 1, 'r'],
  [53, 'pão francês', 50, 150, 100, 1, 'gr'],
  [52, 'pão integral', 50, 150, 100, 2, 'gr'],
  [48, 'pão de aveia', 50, 150, 100, 2, 'gr'],
  [9005, 'tapioca', 40, 120, 120, 1, 'r'],
  [7, 'aveia', 15, 90, 60, 1, 'r'],
  [9011, 'granola', 20, 60, 40, 2, 'gr'],
  [13, 'cream cracker', 18, 48, 48, 1, 'gr'],
  [140, 'pão de queijo', 50, 100, 100, 2, 'lr'],
  [9007, 'creme de arroz', 30, 90, 60, 3, 'r'],
  // frutas
  [182, 'banana', 70, 210, 140, 1, 'r'],
  [179, 'banana nanica', 100, 200, 100, 1, 'r'],
  [225, 'mamão', 170, 340, 170, 1, 'r'],
  [226, 'papaia', 155, 310, 155, 2, 'r'],
  [222, 'maçã', 130, 260, 130, 1, 'r'],
  [239, 'morangos', 96, 240, 180, 3, 'r'],
  [214, 'laranja', 180, 360, 180, 1, 'r'],
  [164, 'abacaxi', 75, 225, 150, 1, 'r'],
  [256, 'uva', 90, 210, 120, 3, 'r'],
  [228, 'manga', 150, 300, 150, 2, 'r'],
  [235, 'melancia', 200, 400, 200, 1, 'r'],
  [207, 'kiwi', 75, 150, 150, 3, 'r'],
  [197, 'goiaba', 170, 340, 170, 1, 'r'],
  [243, 'pera', 150, 300, 150, 2, 'r'],
  [168, 'açaí', 100, 200, 100, 2, 'r'],
  [236, 'melão', 115, 345, 230, 2, 'r'],
  // gorduras
  [260, 'azeite', 4, 10, 16, 2, 'r'],
  [163, 'abacate', 60, 150, 120, 1, 'r'],
  [589, 'castanha-do-pará', 8, 24, 16, 3, 'nr'],
  [588, 'castanha de caju', 10, 30, 20, 3, 'nr'],
  [558, 'amendoim', 15, 40, 20, 1, 'nr'],
  [9004, 'pasta de amendoim', 15, 45, 30, 2, 'nr'],
  [9016, 'chia', 10, 15, 10, 3, 'r'],
  [594, 'linhaça', 10, 20, 10, 2, 'r'],
  [261, 'manteiga', 5, 10, 10, 1, 'lr'],
  // livres e bebidas
  [9002, 'leite desnatado', 100, 300, 200, 1, 'lr'],
  [9001, 'leite integral', 100, 300, 200, 1, 'lr'],
  [9017, 'bebida de aveia', 100, 300, 200, 3, 'r'],
  [582, 'leite de soja', 100, 300, 200, 2, 'r'],
  [507, 'mel', 7, 20, 10, 2, 'hr'],
  [471, 'café', 50, 200, 100, 1, 'r'],
  [78, 'alface', 20, 60, 80, 1, 'r'], [79, 'alface', 20, 60, 80, 1, 'r'], [77, 'alface americana', 20, 60, 80, 1, 'r'],
  [157, 'tomate', 30, 100, 150, 1, 'r'], [161, 'tomate', 30, 100, 150, 1, 'r'],
  [100, 'brócolis', 50, 100, 150, 2, ''], [109, 'cenoura', 40, 80, 120, 1, ''], [110, 'cenoura ralada', 20, 60, 100, 1, 'r'],
  [70, 'abobrinha', 50, 100, 150, 1, ''], [72, 'abobrinha', 50, 100, 150, 1, ''], [112, 'chuchu', 50, 100, 150, 1, ''],
  [97, 'beterraba', 40, 80, 120, 1, ''], [115, 'couve', 30, 50, 80, 1, ''], [118, 'couve-flor', 50, 100, 150, 2, ''],
  [64, 'abóbora', 60, 120, 200, 1, ''], [142, 'pepino', 40, 100, 120, 1, 'r'], [149, 'repolho', 30, 60, 100, 1, 'r'],
  [150, 'repolho roxo', 30, 60, 100, 1, 'r'], [162, 'vagem', 40, 80, 120, 1, ''], [95, 'berinjela', 50, 100, 150, 1, ''], [119, 'espinafre', 30, 50, 80, 1, ''],
  [159, 'molho de tomate', 40, 80, 100, 1, 'r'],
];

export const TRAITS = new Map(ROWS.map(([id, name, min, maxL, maxM, cost, f]) => [id, { id, name, min, maxL, maxM, cost, f }]));
export const traitOf = (id) => TRAITS.get(id) ?? null;
export const has = (id, flags) => { const t = TRAITS.get(id); return !!t && [...flags].some((c) => t.f.includes(c)); };

export const DIET_RULES = {
  vegetariano: { label: 'Vegetariano', no: 'maxs' },
  vegano: { label: 'Vegano', no: 'maxselh' },
  semlactose: { label: 'Sem lactose', no: 'l' },
  semgluten: { label: 'Sem glúten', no: 'g' },
  semporco: { label: 'Sem porco', no: 'x' },
  sempeixe: { label: 'Sem peixe', no: 's' },
  semovo: { label: 'Sem ovo', no: 'e' },
  semcastanha: { label: 'Sem amendoim e castanhas', no: 'n' },
};

export function allowed(id, { restrictions = [], avoid = [] } = {}) {
  if (avoid.includes(id)) return false;
  return restrictions.every((r) => !DIET_RULES[r] || !has(id, DIET_RULES[r].no));
}

// Alimentos que o usuário marca como "gosto" ou "não como" no gerador.
export const PICKER = [
  { label: 'Carnes, aves e peixes', ids: [410, 413, 377, 9018, 370, 351, 432, 9009, 317, 277, 318, 284] },
  { label: 'Ovos, laticínios e vegetais', ids: [488, 9008, 9006, 449, 9014, 461, 9003, 9019, 584, 9015, 9010] },
  { label: 'Arroz, massas e raízes', ids: [3, 1, 9013, 88, 91, 129, 533, 561, 567, 577, 9012] },
  { label: 'Café da manhã e lanches', ids: [53, 52, 9005, 7, 9011, 140, 9007, 9004, 163, 589] },
  { label: 'Frutas', ids: [182, 225, 222, 239, 214, 164, 256, 228, 235, 207, 197, 168] },
];
