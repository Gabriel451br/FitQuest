// Níveis de atleta, de Estreante a Lenda. Para subir é preciso ter PONTOS e cumprir os REQUISITOS
// dos pilares. Pontos premiam quem trabalha; requisitos exigem resultado de verdade: força, shape
// e medidas. Puro, sem DOM.
import { strengthReport, measureReport, shapeIndex, bfScore, ffmi, LIFTS, GRADES, MEASURES, assessmentsAsc } from './physique.js';
import { currentBf, latestWeight } from './selectors.js';
import { bestE1rm } from './training.js';
import { exerciseById } from './selectors.js';
import { addDays, diffDays, dateKey, num } from './util.js';

export const PILLARS = {
  forca: { label: 'Força', desc: 'Média dos seus 3 melhores levantamentos em relação ao peso do corpo.' },
  forma: { label: 'Shape', desc: 'Percentual de gordura, massa magra pela altura e cintura.' },
  medidas: { label: 'Medidas', desc: 'Tamanho dos grupos musculares para a sua altura.' },
  nutricao: { label: 'Dieta', desc: 'Semanas dentro da meta nas últimas 12.' },
  constancia: { label: 'Disciplina', desc: 'Semanas de treino completas nas últimas 12.' },
};

// [nome, feminino, cor, frase, pontos, requisitos (nota 0–5 por pilar)]
const T = [
  ['Estreante', null, '#9aa0a6', 'Todo mundo começa aqui.', 0, {}],
  ['Desafiante', null, '#3fa66b', 'Entrou para valer.', 300, { constancia: 1 }],
  ['Competidor', 'Competidora', '#2f8fd8', 'Já tem força de base.', 1000, { constancia: 2, forca: 1 }],
  ['Guerreiro', 'Guerreira', '#4b5fe0', 'Treina, come e mostra resultado.', 2500, { constancia: 2, nutricao: 1, forca: 1.7, forma: 1 }],
  ['Gladiador', 'Gladiadora', '#8a4fd8', 'Forte em todas as frentes.', 5000, { constancia: 2.5, nutricao: 1.5, forca: 2.3, forma: 1.8, medidas: 1.5 }],
  ['Finalista', null, '#d94f8c', 'Entre os melhores da academia.', 9000, { constancia: 3, nutricao: 2, forca: 2.8, forma: 2.4, medidas: 2.1 }],
  ['Campeão', 'Campeã', '#e2a91b', 'Físico e força de destaque.', 15000, { constancia: 3, nutricao: 2.5, forca: 3.3, forma: 2.9, medidas: 2.6 }],
  ['Invicto', 'Invicta', '#e8702a', 'Ninguém tira do trilho.', 24000, { constancia: 3.5, nutricao: 3, forca: 3.8, forma: 3.3, medidas: 3.1 }],
  ['Titã', null, '#d8322f', 'Números de outro patamar.', 36000, { constancia: 3.5, nutricao: 3, forca: 4.3, forma: 3.8, medidas: 3.6 }],
  ['Lenda', null, '#c6ff00', 'O topo. Poucos chegam.', 55000, { constancia: 4, nutricao: 3.5, forca: 4.7, forma: 4.2, medidas: 4 }],
];
export const LEVELS = T.map(([name, fem, color, line, points, req], i) => ({ level: i + 1, name, fem, color, line, points, req }));
export const levelAt = (n) => LEVELS[Math.max(1, Math.min(LEVELS.length, Math.round(n) || 1)) - 1];
export const nameOf = (L, sex) => (sex === 'F' && L.fem) || L.name;
// Nomes publicados pela versão anterior, na mesma ordem
const OLD = ['Areia', 'Concreto', 'Granito', 'Titânio', 'Ferro', 'Cobre', 'Chumbo', 'Tungstênio', 'Ósmio', 'Nêutron'];
/** Nível de outra pessoa pelo nome publicado (faixas e patentes antigas não valem → null). */
export const levelByName = (name) => (name && (LEVELS.find((l) => l.name === name || l.fem === name) ?? LEVELS[OLD.indexOf(name)])) || null;

export const POINTS = { train: 20, trainWeek: 100, dietWeek: 100, pr: 40, prWeekCap: 3, assessment: 80, assessmentGap: 21, goal: 150, gradeLift: 120, gradeMeasure: 60 };

const mean = (l) => l.reduce((a, b) => a + b, 0) / l.length;
const r1 = (v) => Math.round(v * 10) / 10;
const GROUPS = { braço: ['armR', 'armL'], antebraço: ['foreR', 'foreL'], peitoral: ['chest'], ombros: ['shoulders'], coxa: ['thighR', 'thighL'], panturrilha: ['calfR', 'calfL'] };

/** Notas 0–5 de cada pilar + o caminho mais curto para melhorar. weeks: { ok:{treino,dieta} } das últimas 12. */
export function pillarReport(s, { trainWeeks = 0, dietWeeks = 0 } = {}) {
  const out = {};
  // Força
  const str = strengthReport(s);
  const majors = Object.keys(LIFTS).filter((k) => !LIFTS[k].minor);
  const have = majors.filter((k) => str[k]).map((k) => str[k]).sort((a, b) => b.score - a.score);
  const top = have.slice(0, 3);
  let hint;
  if (top.length < 3) hint = `Registre ${majors.filter((k) => !str[k]).slice(0, 3 - top.length).map((k) => LIFTS[k].label.toLowerCase()).join(' e ')} em séries de até 10 reps.`;
  else {
    const near = top.concat(have.slice(3)).filter((x) => x.next).map((x) => ({ x, gap: x.next.ratio / x.ratio })).sort((a, b) => a.gap - b.gap)[0];
    const kgNow = latestWeight(s);
    if (near && LIFTS[near.x.key].body) hint = `Barra fixa com +${num(Math.max(0, near.x.next.ratio * kgNow - kgNow), 0)} kg para 1 rep: ${GRADES[near.x.next.grade]}.`;
    else if (near) hint = `${LIFTS[near.x.key].label}: 1RM de ${num(near.x.next.kg, 1)} kg para chegar a ${GRADES[near.x.next.grade]} (hoje ~${num(near.x.ratio * kgNow, 0)}).`;
  }
  out.forca = { score: r1(top.reduce((a, x) => a + x.score, 0) / 3), hint, detail: have };

  // Forma
  const p = s.profile ?? {};
  const bf = currentBf(s);
  const kg = latestWeight(s);
  const rep = measureReport(s);
  const f = bf != null ? ffmi(kg, bf, p.height, p.sex) : null;
  const wh = shapeIndex(s, rep).whtr;
  const parts = [bf != null && { k: 'bf', v: bfScore(bf, p.sex) }, f && { k: 'ffmi', v: f.score }, wh && { k: 'waist', v: wh.score }].filter(Boolean);
  const worst = [...parts].sort((a, b) => a.v - b.v)[0];
  out.forma = {
    score: bf == null ? 0 : r1(mean(parts.map((x) => x.v))),
    hint: bf == null ? 'Faça uma avaliação com percentual de gordura.' : worst.k === 'bf' ? 'Baixar o percentual de gordura é o que mais move sua nota.' : worst.k === 'waist' ? `Reduzir a cintura${rep.waist?.next ? ` para ${num(rep.waist.next.cm ?? rep.waist.value, 1)} cm` : ''} é o que mais move sua nota.` : 'Ganhar massa magra é o que mais move sua nota.',
    detail: { bf, ffmi: f?.value ?? null, waist: rep.waist?.value ?? null },
  };

  // Medidas
  const gs = Object.entries(GROUPS).map(([label, ks]) => { const v = ks.map((k) => rep[k]?.score).filter((x) => x != null); return v.length ? { label, v: mean(v) } : null; }).filter(Boolean);
  const closest = Object.values(GROUPS).flat().filter((k) => rep[k]?.next?.cm).map((k) => ({ k, d: rep[k].next.cm - rep[k].value, g: rep[k].next.grade })).filter((x) => x.d > 0).sort((a, b) => a.d - b.d)[0];
  out.medidas = {
    score: gs.length ? r1(gs.reduce((a, x) => a + x.v, 0) / Math.max(4, gs.length)) : 0,
    hint: gs.length < 4 ? `Meça pelo menos 4 grupos (${gs.length} até agora).` : closest ? `${MEASURES[closest.k].label}: +${num(closest.d, 1)} cm para ${GRADES[closest.g] ?? 'o próximo marco'}.` : null,
    detail: gs,
  };
  out.nutricao = { score: r1(Math.min(5, dietWeeks / 2)), weeks: dietWeeks, hint: 'Semana na meta: 5 dias registrados, média de calorias a até 8% e proteína acima de 90%.' };
  out.constancia = { score: r1(Math.min(5, trainWeeks / 2)), weeks: trainWeeks, hint: `Semana completa: ${p.trainDays ?? 3} treinos.` };
  return out;
}

const reqsFor = (L, points, pil) => [
  { key: 'pontos', label: 'Pontos', have: points, need: L.points, ok: points >= L.points, hint: 'Treinos, semanas completas, recordes, avaliações e desafios somam pontos.' },
  ...Object.entries(L.req).map(([k, need]) => {
    const h = pil[k];
    const wk = k === 'nutricao' || k === 'constancia';
    const left = wk ? Math.ceil(need * 2) - h.weeks : 0;
    return {
      key: k, label: PILLARS[k].label, ok: h.score >= need, ...(wk ? { have: h.weeks, need: Math.ceil(need * 2), unit: 'semanas' } : { have: h.score, need }),
      hint: wk && left > 0 ? `${left === 1 ? 'Falta 1 semana' : `Faltam ${left} semanas`} nas últimas 12. ${h.hint}` : h.hint,
    };
  }),
];

/** Nível atual (o alcançado nunca cai) e o que falta para o próximo. */
export function athleteLevel(points, pil, stored = 0, sex = 'M') {
  let n = 1;
  while (n < LEVELS.length && reqsFor(LEVELS[n], points, pil).every((r) => r.ok)) n++;
  n = Math.max(n, Math.min(LEVELS.length, stored || 0), 1);
  const named = (L) => ({ ...L, name: nameOf(L, sex) });
  const cur = named(LEVELS[n - 1]);
  const next = LEVELS[n] ? named(LEVELS[n]) : null;
  const reqs = next ? reqsFor(next, points, pil) : [];
  return {
    ...cur, title: cur.name, next, reqs, missing: reqs.filter((r) => !r.ok).length,
    pct: next ? mean(reqs.map((r) => Math.min(1, r.need ? Math.max(0, r.have) / r.need : 1))) : 1,
  };
}

// --- Desafios: contratos de 4 a 8 semanas com resultado medido -----------------------------------

const WK = (n) => n * 7;
const bestLift = (s, exId, from, to) => Math.max(0, ...(s.sessions ?? []).filter((x) => x.finishedAt && x.date >= from && x.date <= to).map((x) => bestE1rm({ ...s, sessions: [x] }, exId)));
const measureNow = (s, k, from) => { const a = assessmentsAsc(s).filter((x) => x.date > from); const v = a.map((x) => (MEASURES[k].top ? x[k] : x.m?.[k])).filter((x) => x > 0); return v.length ? Number(v[v.length - 1]) : null; };

export const CONTRACTS = {
  forca: { label: 'Mais 5% no seu levantamento', weeks: 6, pts: 500, pillar: 'forca', pick: ['agachamento', 'supino-reto', 'levantamento-terra', 'desenvolvimento'], desc: 'Suba 5% o 1RM estimado de um básico.' },
  cintura: { label: 'Cintura 2 cm menor', weeks: 6, pts: 500, pillar: 'forma', desc: 'Confirmado por uma nova avaliação.' },
  braco: { label: 'Meio centímetro de braço', weeks: 8, pts: 500, pillar: 'medidas', desc: 'Média dos dois braços, em uma nova avaliação.' },
  proteina: { label: 'Proteína blindada', weeks: 4, pts: 350, pillar: 'nutricao', desc: 'Bata a proteína em 24 dos 28 dias.' },
  dieta: { label: 'Quatro semanas na meta', weeks: 5, pts: 400, pillar: 'nutricao', desc: 'Feche 4 semanas dentro da meta. Você pode errar uma.' },
  treino: { label: 'Bloco sem falhas', weeks: 6, pts: 400, pillar: 'constancia', desc: 'Complete 6 semanas de treino seguidas.' },
};

/** Ponto de partida de um contrato; null = falta dado para começar. */
export function startContract(s, key, today = dateKey(), lift = null) {
  const C = CONTRACTS[key];
  const c = { key, start: today, end: addDays(today, WK(C.weeks)) };
  if (key === 'forca') { const b = bestLift(s, lift, addDays(today, -90), today); return b ? { ...c, lift, base: b, target: Math.round(b * 1.05 * 10) / 10 } : null; }
  const rep = measureReport(s);
  if (key === 'cintura') return rep.waist ? { ...c, base: rep.waist.value, target: r1(rep.waist.value - 2) } : null;
  if (key === 'braco') { const v = ['armR', 'armL'].map((k) => rep[k]?.value).filter(Boolean); return v.length ? { ...c, base: r1(mean(v)), target: r1(mean(v) + 0.5) } : null; }
  return c;
}

/** days/weeks: do computeGame. → { cur, target, pct, met, label, left, over } */
export function contractStatus(s, c, { days, weeks }, today = dateKey()) {
  const C = CONTRACTS[c.key];
  const until = c.end < today ? c.end : today;
  const left = Math.max(0, diffDays(c.end, today));
  let cur = 0; let target = c.target; let label = ''; let pct = 0; let met = false;
  if (c.key === 'forca') {
    cur = Math.max(c.base, bestLift(s, c.lift, addDays(c.start, 1), until));
    pct = (cur - c.base) / (target - c.base); met = cur >= target;
    label = `${exerciseById(s, c.lift).name}: ${num(cur, 1)} de ${num(target, 1)} kg`;
  } else if (c.key === 'cintura') {
    cur = measureNow(s, 'waist', c.start) ?? c.base; pct = (c.base - cur) / (c.base - target); met = cur <= target; label = `${num(cur, 1)} cm, alvo ${num(target, 1)} cm`;
  } else if (c.key === 'braco') {
    const v = ['armR', 'armL'].map((k) => measureNow(s, k, c.start)).filter(Boolean);
    cur = v.length ? r1(mean(v)) : c.base; pct = (cur - c.base) / (target - c.base); met = cur >= target; label = `${num(cur, 1)} cm, alvo ${num(target, 1)} cm`;
  } else if (c.key === 'proteina') {
    target = 24; for (let d = c.start; d <= until && d < c.end; d = addDays(d, 1)) if (days[d]?.q.protein) cur++;
    label = `${cur} de ${target} dias`; pct = cur / target; met = cur >= target;
  } else {
    // só semanas que começam depois da assinatura
    const list = Object.entries(weeks).filter(([ws]) => ws >= c.start && addDays(ws, 6) <= addDays(c.end, 6)).sort((a, b) => a[0].localeCompare(b[0]));
    target = c.key === 'dieta' ? 4 : 6;
    if (c.key === 'dieta') cur = list.filter(([, w]) => w.dietOk).length;
    else for (const [, w] of list) { if (w.trainOk) cur++; else if (w.past) cur = 0; }
    cur = Math.min(target, cur); label = `${cur} de ${target} semanas`; pct = cur / target; met = cur >= target;
  }
  // semanas inteiras e avaliações precisam de alguns dias de folga depois do prazo
  return { cur, target, label, met, left, pct: Math.max(0, Math.min(1, pct)), over: !met && today > addDays(c.end, 7), pts: C.pts };
}

/** Pontos únicos por marca de força e de medida já alcançada. */
export function gradePoints(s) {
  const out = [];
  for (const [k, v] of Object.entries(strengthReport(s))) if (v.grade > 0) out.push({ date: v.date, pts: v.grade * POINTS.gradeLift, label: `${LIFTS[k].label}: ${GRADES[v.grade]}`, pillar: 'forca' });
  const rep = measureReport(s);
  const last = assessmentsAsc(s).at(-1)?.date;
  for (const [label, ks] of Object.entries(GROUPS)) { const g = Math.max(0, ...ks.map((k) => rep[k]?.grade ?? 0)); if (g > 0) out.push({ date: last, pts: g * POINTS.gradeMeasure, label: `Medida de ${label}: ${GRADES[g]}`, pillar: 'medidas' }); }
  return out;
}
