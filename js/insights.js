// Leitura cruzada do projeto do físico (pura): junta dieta, peso, treino, força e medidas de um
// período e diz o que está funcionando, o que não está e o que fazer. Usada na Evolução e na Home.
import { GOALS } from './calc.js';
import { LANDMARKS, BIG } from './data/gendb.js';
import { MUSCLES } from './data/exercises.js';
import { weightTrend, DEFAULT_RATE } from './energy.js';
import { sumMacros } from './foods.js';
import { autoTargets, targets, targetsFor, finishedSessions } from './selectors.js';
import { strengthTrend, volumeAverage, assessmentsAsc, compareAssessments, measureOf, daysSinceAssessment } from './physique.js';
import { isWorking, setE1rm } from './training.js';
import { isCardio } from './cardio.js';
import { addDays, diffDays, dateKey, num } from './util.js';

const avg = (l) => (l.length ? l.reduce((a, b) => a + b, 0) / l.length : null);
const signed = (v, d = 1) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${num(Math.abs(v), d)}`;

/** Índice de força: média de (1RM estimado ÷ 1RM do início) entre os exercícios, semana a semana. */
export function strengthIndex(s, start, today) {
  const hist = {};
  for (const ses of finishedSessions(s)) {
    if (ses.date < start || ses.date > today) continue;
    for (const ex of ses.exercises ?? []) {
      const sets = ex.sets.filter((x) => isWorking(x) && Number(x.kg) > 0);
      if (sets.length) (hist[ex.exId] ??= []).push({ date: ses.date, v: Math.max(...sets.map(setE1rm)) });
    }
  }
  const list = Object.values(hist).filter((h) => h.length >= 3 && diffDays(h[h.length - 1].date, h[0].date) >= 14);
  if (!list.length) return [];
  const base = list.map((h) => Math.max(...h.filter((x) => diffDays(x.date, h[0].date) <= 10).map((x) => x.v)));
  const out = [];
  const end = diffDays(today, start);
  const marks = [];
  for (let d = end; d >= 7; d -= 7) marks.unshift(d);
  for (const d of marks) {
    const day = addDays(start, d);
    // melhor das últimas 2 semanas de cada exercício (ou a última marca conhecida)
    const r = list.map((h, i) => {
      const past = h.filter((x) => x.date <= day);
      if (!past.length) return null;
      const near = past.filter((x) => diffDays(day, x.date) <= 14);
      return (near.length ? Math.max(...near.map((x) => x.v)) : past[past.length - 1].v) / base[i];
    }).filter(Boolean);
    if (r.length) out.push({ date: day, y: (avg(r) - 1) * 100 });
  }
  return out;
}

export function progressReport(s, { days = 56, today = dateKey() } = {}) {
  const start = addDays(today, -days);
  const p = s.profile;
  const weeks = days / 7;
  const auto = autoTargets(s);
  const base = targets(s);

  // Peso: ritmo real da tendência × planejado
  const tr = weightTrend(s.weights, today).filter((x) => x.date >= start);
  let weight = null;
  if (tr.length > 1) {
    const span = diffDays(tr[tr.length - 1].date, tr[0].date);
    const kg = tr[tr.length - 1].trend - tr[0].trend;
    // ritmo atual = últimas 3 semanas; é o que mostra se o plano de agora funciona
    const recent = tr.filter((x) => x.date >= addDays(today, -21));
    const rs = recent.length > 1 ? diffDays(recent[recent.length - 1].date, recent[0].date) : 0;
    const perWeek = span ? (kg / span) * 7 : 0;
    const now = rs >= 10 ? ((recent[recent.length - 1].trend - recent[0].trend) / rs) * 7 : perWeek;
    weight = { from: tr[0].trend, to: tr[tr.length - 1].trend, kg, perWeek, now, enough: span >= 10 && s.weights.filter((w) => w.date >= addDays(today, -21)).length >= 3 };
  }
  const plan = (auto?.rate ?? DEFAULT_RATE[p.goal] ?? 0) * (weight?.to ?? auto?.kg ?? 0);

  // Dieta nas últimas 2 a 4 semanas
  const nDays = Math.min(days, 28);
  const logged = [];
  for (let i = 1; i <= nDays; i++) {
    const d = addDays(today, -i);
    const e = s.diary?.[d];
    const t = sumMacros(Object.values(e?.meals ?? {}).flat());
    if (t.kcal > 0 && !e.partial) { const g = targetsFor(s, d, base); logged.push({ d, ...t, tKcal: g?.kcal ?? 0, tP: g?.protein ?? 0 }); }
  }
  const diet = logged.length ? { days: logged.length, of: nDays, pct: logged.length / nDays, kcal: avg(logged.map((x) => x.kcal)), tKcal: avg(logged.map((x) => x.tKcal)), p: avg(logged.map((x) => x.p)), tP: avg(logged.map((x) => x.tP)), protDays: logged.filter((x) => x.p >= x.tP * 0.9).length, kcalDays: logged.filter((x) => Math.abs(x.kcal - x.tKcal) <= x.tKcal * 0.1).length } : null;

  // Treino
  const ses = finishedSessions(s).filter((x) => x.date > start && x.date <= today);
  const lift = ses.filter((x) => !isCardio(x));
  const first = finishedSessions(s)[0]?.date;
  const activeWeeks = first ? Math.max(1, Math.min(weeks, diffDays(today, first) / 7)) : weeks;
  const training = { n: ses.length, perWeek: ses.length / activeWeeks, target: p.trainDays ?? 3, lift: lift.length, never: !(s.sessions ?? []).some((x) => x.finishedAt) };
  const muscles = strengthTrend(s, { days, today });
  const vals = Object.values(muscles);
  const strength = vals.length ? { pct: avg(vals.map((m) => m.pct)), muscles, up: Object.entries(muscles).filter(([, m]) => m.pct >= 1).length, down: Object.entries(muscles).filter(([, m]) => m.pct <= -1).length } : null;
  const volume = volumeAverage(s, { today, weeks: Math.min(4, weeks) });

  // Avaliações: a mais próxima do início × a última
  const as = assessmentsAsc(s).filter((a) => a.date <= today);
  const last = as[as.length - 1];
  const ref = as.filter((a) => a.id !== last?.id).sort((a, b) => Math.abs(diffDays(a.date, start)) - Math.abs(diffDays(b.date, start)))[0];
  const body = last && ref && diffDays(last.date, ref.date) >= 7 && last.date >= start ? { ref, last, ...compareAssessments(s, ref, last) } : null;
  const waist = as.filter((a) => a.date >= addDays(start, -10)).map((a) => ({ date: a.date, y: measureOf(a, 'waist') })).filter((x) => x.y);

  const r = { days, start, today, goal: p.goal, weight, plan, diet, training, strength, volume, body, waist, assessedAgo: daysSinceAssessment(s, today) };
  r.insights = diagnose(r);
  r.status = statusOf(r);
  return r;
}

// tone: good | warn | info; w = importância; act = rota ou ação da tela
function diagnose(r) {
  const out = [];
  const add = (w, tone, title, text, act = null) => out.push({ w, tone, title, text, act });
  const { weight: W, plan, diet: D, training: T, strength: F, volume: V, body: B, goal } = r;
  const over = D ? D.kcal - D.tKcal : null;
  const okLog = D && D.pct >= 0.5;
  const kgw = (v) => `${signed(v, 2)} kg por semana`;

  if (W?.enough) {
    const diff = W.now - plan;
    if (goal === 'cut') {
      if (W.now > -0.1) {
        if (okLog && over > 120) add(10, 'warn', 'O peso parou porque a meta não está sendo cumprida', `Você está comendo em média ${num(over)} kcal acima da meta. Feche os dias antes de cortar mais.`, { label: 'Ver diário', go: 'dieta' });
        else if (okLog) add(10, 'warn', 'O peso parou mesmo cumprindo a dieta', 'Seu gasto real está menor que o estimado. Faça o check-in para recalcular as calorias.', { label: 'Recalcular gasto', go: 'dieta/gasto' });
        else add(10, 'warn', 'O peso parou e faltam registros', `Só ${D?.days ?? 0} dos últimos ${D?.of ?? 28} dias têm dieta registrada. Sem isso não dá para saber se o problema é a meta ou a execução.`, { label: 'Registrar refeições', go: 'dieta' });
      } else if (W.now < plan * 1.6 && W.now < -0.5) {
        const weak = F && F.pct < -0.5;
        add(weak ? 10 : 7, 'warn', 'Perdendo rápido demais', `${kgw(W.now)}, contra ${kgw(plan)} do plano${weak ? `, e a força caiu ${num(-F.pct, 1)}%. Isso é sinal de perda de músculo` : ''}. Suba um pouco as calorias.`, { label: 'Ajustar metas', go: 'dieta/gasto' });
      } else if (F && F.pct >= 0) add(9, 'good', 'Secando sem perder força', `${kgw(W.now)} com a carga em ${signed(F.pct)}%. É o melhor sinal de que o músculo está preservado.`);
      else add(6, 'good', 'Peso caindo no ritmo', `${kgw(W.now)}; o plano é ${kgw(plan)}.`);
    } else if (goal === 'bulk') {
      if (W.now < 0.03) add(10, 'warn', 'O peso não está subindo', okLog && over < -120 ? `Você está comendo ${num(-over)} kcal abaixo da meta.` : `Para ganhar massa, a tendência deveria subir ${kgw(plan)}. Faça o check-in para recalcular.`, { label: 'Ver metas', go: 'dieta/gasto' });
      else if (F && F.pct < 1 && W.now > plan * 1.3) add(9, 'warn', 'Ganhando peso sem ganhar força', `${kgw(W.now)} e carga em ${signed(F.pct)}%. Parte grande disso tende a ser gordura: reduza o superávit e revise a progressão.`, { label: 'Ajustar metas', go: 'dieta/gasto' });
      else if (W.now > plan * 1.8 && W.now > 0.4) add(7, 'warn', 'Subindo rápido demais', `${kgw(W.now)}, contra ${kgw(plan)} do plano. O excesso vira gordura.`, { label: 'Ajustar metas', go: 'dieta/gasto' });
      else if (F && F.pct >= 1) add(9, 'good', 'Ganhando peso e força juntos', `${kgw(W.now)} e carga em ${signed(F.pct)}%.`);
      else add(5, 'good', 'Peso subindo no ritmo', `${kgw(W.now)}; o plano é ${kgw(plan)}.`);
    } else if (Math.abs(diff) > 0.3) add(7, 'warn', W.now > 0 ? 'O peso está subindo' : 'O peso está caindo', `${kgw(W.now)}. Para ${goal === 'recomp' ? 'recomposição' : 'manter'}, o esperado é ${kgw(plan)}.`, { label: 'Ver metas', go: 'dieta/gasto' });
    else add(5, 'good', 'Peso dentro do plano', `${kgw(W.now)}.`);
  } else add(6, 'info', 'Pese-se mais vezes', 'Três ou mais pesagens por semana deixam a tendência confiável. É ela que ajusta suas calorias.', { label: 'Registrar peso', do: 'weigh' });

  if (B && B.lean != null) {
    if (B.fat < -0.4 && B.lean > 0.3) add(9, 'good', 'Recomposição confirmada', `Entre as avaliações: ${signed(B.fat)} kg de gordura e ${signed(B.lean)} kg de massa magra.`, { label: 'Ver relatório', do: 'report' });
    else if (B.fat < -0.4 && B.lean < -0.4 && -B.lean / (-B.lean - B.fat) > 0.35) add(9, 'warn', 'Parte do peso perdido foi músculo', B.verdict, { label: 'Ver relatório', do: 'report' });
    else if (B.waist < -0.5) add(5, 'good', `Cintura ${signed(B.waist)} cm`, B.verdict, { label: 'Ver relatório', do: 'report' });
  }

  if (D && okLog && D.p < D.tP * 0.85) add(F && F.pct < 0 ? 9 : 7, 'warn', 'Proteína abaixo da meta', `Média de ${num(D.p)} g para uma meta de ${num(D.tP)} g${F && F.pct < 0 ? ', e a força está caindo' : ''}.`, { label: 'Ver plano alimentar', go: 'dieta/dieta' });
  else if (D && okLog && D.protDays / D.days >= 0.8) add(3, 'good', 'Proteína em dia', `Meta batida em ${D.protDays} de ${D.days} dias registrados.`);

  if (T.never) add(8, 'info', 'Comece pelo treino', 'Com duas semanas de treinos registrados o app compara força, volume e peso para você.', { label: 'Montar treino', do: 'builder' });
  else if (T.perWeek < T.target * 0.7) add(8, 'warn', 'Treinando menos do que o planejado', `${num(T.perWeek, 1)} treinos por semana; o plano é ${T.target}. ${T.perWeek < 2.5 ? 'Um treino de corpo todo rende mais nessa frequência.' : 'Uma divisão com menos dias pode encaixar melhor.'}`, { label: 'Montar treino', do: 'builder' });

  if (F) {
    const low = Object.entries(F.muscles).filter(([m, x]) => BIG.has(m) && x.pct < 0.5 && V[m] < LANDMARKS[m].mev).map(([m]) => m);
    const high = Object.entries(F.muscles).filter(([m, x]) => x.pct < 0 && V[m] > LANDMARKS[m].mrv).map(([m]) => m);
    if (low.length) add(7, 'warn', `${low.map((m) => MUSCLES[m]).join(' e ')}: carga parada e pouco volume`, `Abaixo do mínimo efetivo de ${low.map((m) => LANDMARKS[m].mev).join(' e ')} séries por semana. Suba 2 a 4 séries.`, { label: 'Montar com esse foco', do: 'focus', muscles: low });
    if (high.length) add(7, 'warn', `${high.map((m) => MUSCLES[m]).join(' e ')}: volume demais`, 'A carga está caindo com o volume acima do recuperável. Faça um deload e volte com menos séries.');
    if (F.pct >= 2 && !out.some((x) => x.title.includes('força'))) add(6, 'good', `Força ${signed(F.pct)}% no período`, `${F.up} ${F.up === 1 ? 'grupo subiu' : 'grupos subiram'} de carga.`);
    else if (F.pct < -1.5 && goal !== 'cut') add(8, 'warn', `Força ${signed(F.pct)}% no período`, 'Cheque sono, calorias e se o último deload já passou de 8 semanas.');
  }
  if (r.assessedAgo == null || r.assessedAgo > 35) add(4, 'info', r.assessedAgo == null ? 'Falta a primeira avaliação' : 'Avaliação desatualizada', r.assessedAgo == null ? 'Sem medidas, só dá para acompanhar o peso, e peso não diferencia gordura de músculo.' : `A última foi há ${r.assessedAgo} dias.`, { label: 'Avaliar agora', do: 'assess' });
  return out.sort((a, b) => b.w - a.w);
}

function statusOf(r) {
  const G = GOALS[r.goal]?.label ?? '';
  if (!r.weight?.enough && !r.strength) return { key: 'dados', label: 'Faltam dados', text: 'Registre peso, refeições e treinos por 2 semanas para o app avaliar seu projeto.' };
  const top = r.insights.find((i) => i.tone !== 'info');
  const warn = r.insights.filter((i) => i.tone === 'warn' && i.w >= 8).length;
  return warn ? { key: 'ajustar', label: 'Precisa de ajuste', text: top.title, goal: G } : { key: 'rumo', label: 'No rumo', text: top?.title ?? 'Continue assim.', goal: G };
}

/** Previsão para bater uma meta de peso, pelo ritmo atual (dias) ou null. */
export function etaDays(cur, target, perWeek) {
  if (!cur || !target || !perWeek) return null;
  const left = target - cur;
  if (Math.abs(left) < 0.05) return 0;
  if (Math.sign(left) !== Math.sign(perWeek) || Math.abs(perWeek) < 0.05) return null;
  const d = Math.round((left / perWeek) * 7);
  return d <= 730 ? d : null;
}
