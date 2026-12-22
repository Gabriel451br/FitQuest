import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scoreOn, bfFolds, measureReport, symmetry, balance, strengthReport, muscleReport, suggestFocus, compareAssessments, ffmi, volumeAverage, strengthTrend } from '../js/physique.js';
import { progressReport, strengthIndex, etaDays } from '../js/insights.js';
import { emptyState, currentBf } from '../js/selectors.js';
import { addDays } from '../js/util.js';

const T = '2026-06-30';
function base(goal = 'cut') {
  const s = emptyState();
  s.profile = { name: 'T', sex: 'M', birthYear: 1994, height: 178, activity: 'moderado', goal, trainDays: 3, startWeight: 85, createdAt: 0 };
  return s;
}
const ses = (date, ex) => ({ id: date + Object.keys(ex), date, name: 'x', startedAt: 1, finishedAt: 2, exercises: Object.entries(ex).map(([exId, [kg, reps, n = 3]]) => ({ exId, sets: Array.from({ length: n }, () => ({ kg, reps, done: true })) })) });

test('nota 0–5 por marcos, crescente e decrescente', () => {
  assert.equal(scoreOn([1, 2, 3, 4, 5], 3), 3);
  assert.equal(scoreOn([1, 2, 3, 4, 5], 3.5), 3.5);
  assert.equal(scoreOn([1, 2, 3, 4, 5], 9), 5);
  assert.equal(scoreOn([0.55, 0.51, 0.48, 0.455, 0.43], 0.48), 3);
  assert.ok(scoreOn([0.55, 0.51, 0.48, 0.455, 0.43], 0.6) < 1);
});

test('dobras Jackson & Pollock em faixa plausível', () => {
  const m3 = bfFolds({ protocol: 'jp3', sex: 'M', ageYears: 30, folds: { chest: 12, abdomen: 20, thigh: 14 } });
  assert.ok(m3 > 12 && m3 < 16, `${m3}`);
  const f7 = bfFolds({ protocol: 'jp7', sex: 'F', ageYears: 30, folds: { chest: 10, axilla: 12, triceps: 18, subscap: 14, abdomen: 20, supra: 16, thigh: 24 } });
  assert.ok(f7 > 19 && f7 < 25, `${f7}`);
  assert.equal(bfFolds({ protocol: 'jp3', sex: 'M', ageYears: 30, folds: { chest: 12 } }), null);
});

test('medidas: última leitura de cada uma, mesmo em avaliações incompletas', () => {
  const s = base();
  s.assessments = [
    { id: 'a', date: '2026-05-01', kg: 85, waist: 90, neck: 39, bf: 20, method: 'navy', m: { armR: 36, armL: 34.5 }, photos: [] },
    { id: 'b', date: '2026-06-01', kg: 84, waist: 88, neck: null, bf: null, m: { armR: 36.5 }, photos: [] },
  ];
  const r = measureReport(s);
  assert.equal(r.waist.value, 88);
  assert.equal(r.waist.delta, -2);
  assert.equal(r.neck.value, 39);
  assert.equal(r.armR.delta, 0.5);
  assert.ok(r.armR.next.cm > 36.5);
  assert.equal(symmetry(r)[0].weak, 'esquerdo');
  assert.equal(currentBf(s), 20, 'usa a última avaliação com % de gordura');
});

test('equilíbrio aponta o grupo atrasado', () => {
  const s = base();
  s.assessments = [{ id: 'a', date: '2026-06-01', kg: 84, waist: 84, neck: 39.5, bf: 15, m: { chest: 106, shoulders: 125, armR: 38, armL: 38, thighR: 56, thighL: 56, calfR: 31, calfL: 31 }, photos: [] }];
  const b = balance(s);
  assert.equal(b.calf.state, 'atras');
  assert.equal(b.arm.state, 'ok');
  assert.ok(suggestFocus(muscleReport(s, T)).some((x) => x.m === 'panturrilha'));
});

test('força: múltiplo do peso do dia, variações convertidas e séries longas ignoradas', () => {
  const s = base();
  s.weights = [{ date: '2026-01-01', kg: 80 }];
  s.sessions = [ses('2026-06-01', { 'supino-reto': [100, 1], agachamento: [60, 20], 'barra-fixa': [0, 5] }), ses('2026-06-02', { 'agachamento-frontal': [98.4, 1] })];
  const r = strengthReport(s);
  assert.equal(r.supino.rm, 100);
  assert.equal(r.supino.ratio, 1.25);
  assert.equal(r.supino.grade, 3);
  assert.equal(Math.round(r.agachamento.rm), 120);
  assert.equal(r.barra.grade, 1);
});

test('volume médio não pune quem começou agora', () => {
  const s = base();
  s.sessions = [ses(addDays(T, -3), { 'supino-reto': [80, 8, 4] }), ses(T, { 'supino-reto': [80, 8, 4] })];
  assert.equal(volumeAverage(s, { today: T }).peito, 8);
});

test('comparação: recomposição, perda com músculo e veredito', () => {
  const s = base();
  const a = { date: '2026-05-01', kg: 85, bf: 20, waist: 90, method: 'navy', m: { armR: 36 } };
  const ok = compareAssessments(s, a, { date: '2026-06-01', kg: 84.5, bf: 17, waist: 86, method: 'navy', m: { armR: 36.6 } });
  assert.match(ok.verdict, /Recomposição/);
  assert.equal(ok.waist, -4);
  const bad = compareAssessments(s, a, { date: '2026-06-01', kg: 80, bf: 19, waist: 87, method: 'navy' });
  assert.match(bad.verdict, /massa magra/);
  assert.match(compareAssessments(s, a, { ...a, date: '2026-05-04', bf: 17 }).verdict, /Só 3 dias/);
});

test('FFMI', () => {
  const f = ffmi(80, 12, 178, 'M');
  assert.ok(f.value > 22 && f.value < 22.6, `${f.value}`);
});

function project({ goal = 'cut', rate = -0.5, gain = 0.1, kcal = 2300, p = 190 } = {}) {
  const s = base(goal);
  for (let i = 60; i >= 0; i -= 2) s.weights.push({ date: addDays(T, -i), kg: 85 + (rate * (60 - i)) / 7 });
  for (let i = 56, n = 0; i >= 0; i -= 2, n++) s.sessions.push(ses(addDays(T, -i), n % 2 ? { 'supino-reto': [80 * (1 + gain * (1 - i / 56)), 8, 5], 'remada-curvada': [70, 8, 6] } : { agachamento: [100 * (1 + gain * (1 - i / 56)), 8, 5], rdl: [90, 8, 4] }));
  for (let i = 1; i <= 28; i++) s.diary[addDays(T, -i)] = { meals: { almoco: [{ id: 'q', foodId: 'quick', g: 0, inl: { name: 'x', kcal, p, c: 200, f: 60 } }] } };
  s.assessments = [{ id: 'z', date: addDays(T, -5), kg: 81, bf: 16, waist: 84, neck: 39, method: 'navy', photos: [] }];
  return s;
}

test('diagnóstico: cruza peso, dieta e força', () => {
  const titles = (o) => progressReport(project(o), { today: T }).insights.map((i) => i.title).join(' | ');
  assert.match(titles({}), /Secando sem perder força/);
  assert.match(titles({ rate: 0, kcal: 3000 }), /meta não está sendo cumprida/);
  assert.match(titles({ rate: -1.4, gain: -0.1 }), /rápido demais/);
  assert.match(titles({ goal: 'bulk', rate: 0.5, gain: 0 }), /sem ganhar força/);
  assert.match(titles({ p: 90 }), /Proteína abaixo/);
  assert.equal(progressReport(project({}), { today: T }).status.key, 'rumo');
  assert.equal(progressReport(project({ rate: 0, kcal: 3000 }), { today: T }).status.key, 'ajustar');
});

test('sem dados não quebra e pede registros', () => {
  const r = progressReport(base(), { today: T });
  assert.equal(r.status.key, 'dados');
  assert.ok(r.insights.length >= 1);
  assert.deepEqual(strengthIndex(base(), addDays(T, -56), T), []);
});

test('índice de força e previsão de meta', () => {
  const s = project({ gain: 0.1 });
  const i = strengthIndex(s, addDays(T, -56), T);
  assert.ok(i[i.length - 1].y > 2 && i[i.length - 1].y < 8, `${i[i.length - 1].y}`);
  assert.ok(strengthTrend(s, { today: T }).peito.pct > 3);
  assert.equal(etaDays(85, 80, -0.5), 70);
  assert.equal(etaDays(85, 80, 0.5), null);
});
