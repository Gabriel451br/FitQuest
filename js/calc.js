// Cálculos puros: composição corporal, gasto energético, macros e força.
// Sem dependências de DOM para poder ser testado no Node.

export const ACTIVITY = {
  sedentario: { label: 'Sedentário', hint: 'Trabalho sentado, pouco movimento', factor: 1.2 },
  leve: { label: 'Leve', hint: 'Treino 1–3x/semana', factor: 1.375 },
  moderado: { label: 'Moderado', hint: 'Treino 3–5x/semana', factor: 1.55 },
  alto: { label: 'Alto', hint: 'Treino 6–7x/semana', factor: 1.725 },
  atleta: { label: 'Atleta', hint: 'Treino 2x/dia ou trabalho físico', factor: 1.9 },
};

export const GOALS = {
  cut: { label: 'Secar', hint: 'Perder gordura', kcalAdj: -0.2, proteinPerKg: 2.2 },
  recomp: { label: 'Recomposição', hint: 'Perder gordura e ganhar músculo', kcalAdj: -0.08, proteinPerKg: 2.2 },
  maintain: { label: 'Manter', hint: 'Manter peso e performance', kcalAdj: 0, proteinPerKg: 1.8 },
  bulk: { label: 'Ganhar massa', hint: 'Superávit controlado', kcalAdj: 0.1, proteinPerKg: 2.0 },
};

const round = (n, d = 0) => {
  const m = 10 ** d;
  return Math.round(n * m) / m;
};

export function age(birthYear, now = new Date()) {
  return birthYear ? now.getFullYear() - birthYear : 30;
}

export function bmi(kg, heightCm) {
  if (!kg || !heightCm) return null;
  const m = heightCm / 100;
  return round(kg / (m * m), 1);
}

export function bmiClass(v) {
  if (v == null) return '';
  if (v < 18.5) return 'Abaixo do peso';
  if (v < 25) return 'Normal';
  if (v < 30) return 'Sobrepeso';
  if (v < 35) return 'Obesidade I';
  if (v < 40) return 'Obesidade II';
  return 'Obesidade III';
}

// Protocolo da Marinha dos EUA (medidas em cm).
export function bfNavy({ sex, height, neck, waist, hip }) {
  if (!height || !neck || !waist) return null;
  let bf;
  if (sex === 'F') {
    if (!hip || waist + hip - neck <= 0) return null;
    bf = 495 / (1.29579 - 0.35004 * Math.log10(waist + hip - neck) + 0.221 * Math.log10(height)) - 450;
  } else {
    if (waist - neck <= 0) return null;
    bf = 495 / (1.0324 - 0.19077 * Math.log10(waist - neck) + 0.15456 * Math.log10(height)) - 450;
  }
  return clampBf(bf);
}

// Relative Fat Mass (Woolcott & Bergman, 2018): só altura e cintura.
export function bfRfm({ sex, height, waist }) {
  if (!height || !waist) return null;
  return clampBf((sex === 'F' ? 76 : 64) - 20 * (height / waist));
}

function clampBf(v) {
  if (!Number.isFinite(v)) return null;
  return round(Math.min(60, Math.max(3, v)), 1);
}

// Usa Navy quando há pescoço (e quadril, se mulher); senão RFM.
export function estimateBf(m) {
  const navy = bfNavy(m);
  const rfm = bfRfm(m);
  if (navy != null) return { bf: navy, method: 'navy', navy, rfm };
  if (rfm != null) return { bf: rfm, method: 'rfm', navy, rfm };
  return { bf: null, method: null, navy, rfm };
}

export function bfClass(bf, sex) {
  if (bf == null) return '';
  const t = sex === 'F' ? [14, 21, 25, 32] : [6, 14, 18, 25];
  if (bf < t[0]) return 'Essencial';
  if (bf < t[1]) return 'Atlético';
  if (bf < t[2]) return 'Fitness';
  if (bf < t[3]) return 'Médio';
  return 'Elevado';
}

export function composition(kg, bf) {
  if (!kg || bf == null) return null;
  const fat = (kg * bf) / 100;
  return { fatKg: round(fat, 1), leanKg: round(kg - fat, 1) };
}

// TMB: Katch-McArdle quando o BF é conhecido; senão Mifflin-St Jeor.
export function bmr({ sex, kg, height, ageYears, bf }) {
  if (bf != null && kg) return round(370 + 21.6 * (kg * (1 - bf / 100)));
  if (!kg || !height) return null;
  return round(10 * kg + 6.25 * height - 5 * ageYears + (sex === 'F' ? -161 : 5));
}

// Fórmulas de TMB com a indicação de cada uma (a mesma escolha que um nutricionista faz).
// ffm = massa livre de gordura; as que usam ffm só valem com % de gordura avaliado.
export const BMR_FORMULAS = {
  mifflin: { label: 'Mifflin-St Jeor', who: 'Eutróficos e pessoas com sobrepeso ou obesidade', calc: ({ sex, kg, height, age: a }) => 10 * kg + 6.25 * height - 5 * a + (sex === 'F' ? -161 : 5) },
  harris: { label: 'Harris-Benedict', who: 'Eutróficos', calc: ({ sex, kg, height, age: a }) => (sex === 'F' ? 655.1 + 9.563 * kg + 1.85 * height - 4.676 * a : 66.473 + 13.7516 * kg + 5.0033 * height - 6.755 * a) },
  katch: { label: 'Katch-McArdle', who: 'Quem treina e tem % de gordura avaliado', ffm: true, calc: ({ ffm }) => 370 + 21.6 * ffm },
  cunningham: { label: 'Cunningham', who: 'Atletas', ffm: true, calc: ({ ffm }) => 500 + 22 * ffm },
  tinsleyFfm: { label: 'Tinsley (massa magra)', who: 'Atletas de musculação', ffm: true, calc: ({ ffm }) => 25.9 * ffm + 284 },
  tinsleyKg: { label: 'Tinsley (peso)', who: 'Praticantes de musculação sem % de gordura', calc: ({ kg }) => 24.8 * kg + 10 },
  media: { label: 'Média Tinsley + Cunningham', who: 'Musculação com % de gordura avaliado', ffm: true, calc: ({ ffm }) => (25.9 * ffm + 284 + 500 + 22 * ffm) / 2 },
};

export function bmrBy(key, { sex, kg, height, ageYears, bf }) {
  const f = BMR_FORMULAS[key];
  if (!f || !kg || !height || (f.ffm && bf == null)) return null;
  return round(f.calc({ sex, kg, height, age: ageYears, ffm: bf != null ? kg * (1 - bf / 100) : null }));
}

// Qual fórmula combina com o perfil, e por quê.
export function recommendFormula({ sex, kg, height, bf, trainDays = 3 }) {
  const high = sex === 'F' ? 32 : 25;
  if (bf != null && bf >= high) return { key: 'mifflin', why: `Com ${String(bf).replace('.', ',')}% de gordura, as fórmulas de atleta superestimam. Mifflin é a mais segura.` };
  if (bf != null && trainDays >= 3) return { key: 'media', why: 'Você treina 3x ou mais e tem o % de gordura avaliado: a massa magra manda no gasto.' };
  if (bf != null) return { key: 'katch', why: 'Com o % de gordura avaliado dá para calcular pela massa magra.' };
  const b = bmi(kg, height) ?? 22;
  if (trainDays >= 4 && b < 28) return { key: 'tinsleyKg', why: 'Você treina bastante, mas ainda não tem % de gordura. Faça uma avaliação para usar a massa magra.' };
  return { key: 'mifflin', why: 'Sem % de gordura avaliado, Mifflin é a que menos erra na população geral.' };
}

// Rotina FORA do treino (o treino entra separado, em kcal).
export const ROUTINES = {
  sentado: { label: 'Sentado', hint: 'Escritório ou home office, até 5 mil passos', factor: 1.3 },
  leve: { label: 'Leve', hint: 'Anda um pouco, 5 a 8 mil passos', factor: 1.4 },
  ativo: { label: 'Em pé', hint: 'Em pé ou andando boa parte do dia, 8 a 12 mil passos', factor: 1.55 },
  pesado: { label: 'Braçal', hint: 'Trabalho físico, mais de 12 mil passos', factor: 1.75 },
};

// Gasto do treino: MET líquido (já descontado o repouso) × kg × horas.
export const TRAIN_KINDS = {
  musculacao: { label: 'Musculação / força', met: 5 },
  luta: { label: 'Luta (jiu, boxe, muay thai)', met: 8 },
  cardio: { label: 'Cardio moderado', met: 6 },
  corrida: { label: 'Corrida / HIIT', met: 9 },
  esporte: { label: 'Esporte coletivo', met: 7 },
};

export function trainingKcalDay(list, kg) {
  const wk = (list ?? []).reduce((a, t) => a + Math.max(0, (TRAIN_KINDS[t.kind]?.met ?? 5) - 1) * kg * ((Number(t.min) || 0) / 60) * (Number(t.days) || 0), 0);
  return round(wk / 7);
}

// Proteína sugerida (g/kg de peso) pelo objetivo, % de gordura e idade.
export function recommendProtein({ goal, bf, sex, ageYears = 30, trainDays = 3 }) {
  const lean = bf != null && bf < (sex === 'F' ? 22 : 14);
  let v = { cut: 2.2, recomp: 2.2, maintain: 1.8, bulk: 1.8 }[goal] ?? 1.8;
  const why = [];
  if (goal === 'cut' && lean) { v = 2.4; why.push('já magro e em déficit, o risco de perder músculo é maior'); }
  else if (goal === 'cut' || goal === 'recomp') why.push('em déficit, mais proteína protege a massa magra e segura a fome');
  else why.push('em manutenção ou superávit, 1,6 a 2,0 g/kg já cobre o crescimento');
  if (ageYears >= 50) { v = Math.min(2.4, v + 0.2); why.push('depois dos 50 o músculo responde menos a cada dose'); }
  if (trainDays < 2) v = Math.min(v, 1.6);
  return { perKg: round(v, 1), why: why.join('; ') };
}

export function tdee(bmrValue, activity) {
  if (!bmrValue) return null;
  return round(bmrValue * (ACTIVITY[activity]?.factor ?? 1.375));
}

// Metas diárias. Proteína por kg de peso, limitada pela massa magra em quem
// tem BF alto (evita metas exageradas); gordura 25% kcal com piso 0,6 g/kg.
export function macroTargets({ sex, kg, height, ageYears, bf, activity, goal }) {
  const b = bmr({ sex, kg, height, ageYears, bf });
  const t = tdee(b, activity);
  if (!t) return null;
  const g = GOALS[goal] ?? GOALS.maintain;
  const floor = sex === 'F' ? 1200 : 1500;
  const kcal = Math.max(floor, round((t * (1 + g.kcalAdj)) / 10) * 10);

  let proteinBase = kg;
  if (bf != null) {
    const lean = kg * (1 - bf / 100);
    proteinBase = Math.min(kg, lean / (sex === 'F' ? 0.75 : 0.85));
  }
  const protein = round(proteinBase * g.proteinPerKg);
  const fat = round(Math.max(0.6 * kg, (kcal * 0.25) / 9));
  const carbs = Math.max(0, round((kcal - protein * 4 - fat * 9) / 4));
  return {
    bmr: b,
    tdee: t,
    kcal,
    protein,
    fat,
    carbs,
    water: round(kg * 35 / 50) * 50,
    fiber: round((kcal / 1000) * 14),
  };
}

export const kcalFromMacros = (p, c, f) => round(p * 4 + c * 4 + f * 9);

// --- Força -----------------------------------------------------------------

// 1RM estimado (Epley). Com RPE, soma as repetições em reserva (10 - RPE).
export function e1rm(kg, reps, rpe) {
  if (!kg || !reps) return 0;
  const rir = rpe ? Math.max(0, 10 - rpe) : 0;
  const total = reps + rir;
  if (total <= 1) return round(kg, 1);
  return round(kg * (1 + total / 30), 1);
}

// Outras fórmulas clássicas (comparação na calculadora de RM).
export function brzycki(kg, reps) {
  if (!kg || !reps || reps >= 37) return 0;
  return reps === 1 ? kg : round((kg * 36) / (37 - reps), 1);
}

export function lombardi(kg, reps) {
  if (!kg || !reps) return 0;
  return round(kg * reps ** 0.1, 1);
}

// Reps aproximadas que se consegue fazer com X% do 1RM (Epley invertida).
export function repsAtPct(pct) {
  if (!pct || pct >= 100) return 1;
  return Math.max(1, Math.round(30 * (100 / pct - 1)));
}

export function oneRmEstimates(kg, reps, rpe) {
  const epley = e1rm(kg, reps, rpe);
  const rir = rpe ? Math.max(0, 10 - rpe) : 0;
  const r = reps + rir;
  const bz = brzycki(kg, r);
  const lb = lombardi(kg, r);
  const vals = [epley, bz, lb].filter((v) => v > 0);
  return { epley, brzycki: bz, lombardi: lb, avg: vals.length ? round(vals.reduce((a, b) => a + b, 0) / vals.length, 1) : 0 };
}

export function pctOf1rm(kg, oneRm) {
  if (!kg || !oneRm) return null;
  return round((kg / oneRm) * 100);
}

export function loadForPct(pct, oneRm, step = 2.5) {
  if (!pct || !oneRm) return null;
  return round(Math.round((oneRm * pct) / 100 / step) * step, 1);
}

export function setVolume(s) {
  return (Number(s.kg) || 0) * (Number(s.reps) || 0);
}
