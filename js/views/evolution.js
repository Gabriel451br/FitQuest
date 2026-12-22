// CORPO › EVOLUÇÃO: tudo num lugar só. Veredito do período, linha do tempo de peso, força e
// cintura no mesmo gráfico, carga por grupo no mapa, dieta e metas.
import { html, useState, useMemo } from '../lib.js';
import { progressReport, strengthIndex } from '../insights.js';
import { weightTrend } from '../energy.js';
import { GOALS } from '../calc.js';
import { MUSCLES } from '../data/exercises.js';
import { Icon, Seg } from '../ui.js';
import { TrendChart, LineChart } from '../charts.js';
import { BodyMap } from './bodymap.js';
import { openMuscle, focusBuilder, sgn } from './musclemap.js';
import { openReport, openAssessment } from './assessment.js';
import { openBuilder } from './builder.js';
import { openWeightLog } from './body.js';
import { Goals } from './goals.js';
import { openWeighIn } from '../actions.js';
import { go } from '../nav.js';
import { num } from '../util.js';

const PERIODS = [[28, '4 sem'], [56, '8 sem'], [84, '12 sem'], [182, '6 meses']];

export function runAct(act, r) {
  if (act.go) return go(act.go);
  if (act.do === 'weigh') return openWeighIn();
  if (act.do === 'assess') return openAssessment();
  if (act.do === 'report') return openReport(r.body.last.id, r.body.ref.id);
  if (act.do === 'builder') return openBuilder();
  if (act.do === 'focus') return focusBuilder(act.muscles);
}

export function InsightList({ r, limit = 99 }) {
  return html`<div class="ev-ins">${r.insights.slice(0, limit).map((i) => html`
    <div class=${`ev-in ${i.tone}`} key=${i.title}>
      <span class="ev-ic" aria-hidden="true"><${Icon} name=${i.tone === 'good' ? 'check' : i.tone === 'warn' ? 'bolt' : 'dots'} size="15" /></span>
      <div class="grow"><b>${i.title}</b><p>${i.text}</p>${i.act && html`<button class="link-btn" onClick=${() => runAct(i.act, r)}>${i.act.label}</button>`}</div>
    </div>`)}</div>`;
}

export function EvolutionTab({ s, today }) {
  const [days, setDays] = useState(56);
  const r = useMemo(() => progressReport(s, { days, today }), [s, s.updatedAt, days, today]);
  const tr = useMemo(() => weightTrend(s.weights, today).filter((x) => x.date >= r.start), [r]);
  const idx = useMemo(() => strengthIndex(s, r.start, today), [r]);
  const rel = (pts) => (pts.length ? pts.map((p) => ({ date: p.date, y: (p.y / pts[0].y - 1) * 100 })) : []);
  const series = [
    { label: 'Força', cls: 't-forca', points: idx.length ? [{ date: r.start, y: 0 }, ...idx] : [] },
    { label: 'Peso', cls: 't-peso', points: rel(tr.filter((_, i) => i % 3 === 0 || i === tr.length - 1).map((x) => ({ date: x.date, y: x.trend }))) },
    { label: 'Cintura', cls: 't-cintura', points: rel(r.waist) },
  ];
  const trend = (m) => { const x = r.strength?.muscles[m]; return !x ? 'd-x' : x.pct >= 1 ? 'g-up' : x.pct <= -1 ? 'g-down' : 'g-same'; };
  const rows = Object.entries(r.strength?.muscles ?? {}).sort((a, b) => b[1].pct - a[1].pct);
  const D = r.diet;
  return html`
    <div class="stack">
      <${Seg} value=${days} onChange=${setDays} options=${PERIODS} />

      <section class=${`card ev-head ${r.status.key}`}>
        <div class="row-sb"><span class="ev-status">${r.status.label}</span><span class="small muted">${GOALS[r.goal]?.label}</span></div>
        <h2>${r.status.text}</h2>
        <div class="ev-nums">
          <div><small>Peso</small><b>${r.weight ? sgn(r.weight.kg) : '—'}</b><span>kg</span></div>
          <div><small>Força</small><b>${r.strength ? sgn(r.strength.pct) : '—'}</b><span>%</span></div>
          <div><small>Massa magra</small><b>${r.body?.lean != null ? sgn(r.body.lean) : '—'}</b><span>kg</span></div>
          <div><small>Cintura</small><b>${r.body?.waist != null ? sgn(r.body.waist) : '—'}</b><span>cm</span></div>
        </div>
      </section>

      <section class="card">
        <h3>Tudo na mesma linha</h3>
        <p class="small muted">Mudança em % desde o início do período.</p>
        <${TrendChart} series=${series} />
      </section>

      <section class="stack-sm">
        <div class="section-head"><h2>O que os dados dizem</h2></div>
        <${InsightList} r=${r} />
      </section>

      <section class="card">
        <h3>Carga por grupo</h3>
        ${rows.length ? html`
          <${BodyMap} cls=${trend} onTap=${openMuscle} legend=${[['g-up', 'Subindo'], ['g-same', 'Estável'], ['g-down', 'Caindo'], ['d-x', 'Sem dado']]} />
          <div class="ev-rows">${rows.map(([m, x]) => html`<button key=${m} onClick=${() => openMuscle(m)}><span class="grow">${MUSCLES[m]}</span><small>${num(r.volume[m], 0)} séries/sem</small><b class=${x.pct >= 1 ? 'ok' : x.pct <= -1 ? 'danger' : ''}>${sgn(x.pct)}%</b></button>`)}</div>`
          : html`<p class="small muted">Repita os mesmos exercícios por pelo menos 3 treinos para ver a tendência de carga.</p>`}
        <button class="btn sm" onClick=${() => go('treino/historico')}><${Icon} name="chart" size="14" />Histórico por exercício</button>
      </section>

      <section class="card">
        <div class="card-title"><h3>Peso</h3><button class="btn xs dark" onClick=${() => openWeighIn()}><${Icon} name="plus" size="14" />Pesar</button></div>
        <${LineChart} points=${tr.map((x) => ({ date: x.date, y: x.trend }))} unit=" kg" />
        ${r.weight && html`<p class="small">Tendência agora: <b>${sgn(r.weight.now, 2)} kg por semana</b>. Plano: ${sgn(r.plan, 2)} kg.</p>`}
        <button class="link-btn" onClick=${openWeightLog}>Ver pesagens</button>
      </section>

      <section class="card">
        <div class="card-title"><h3>Dieta</h3><span class="small muted">últimos ${D?.of ?? 28} dias</span></div>
        ${D ? html`
          <div class="ev-rows static">
            <div><span class="grow">Dias registrados</span><b>${D.days} de ${D.of}</b></div>
            <div><span class="grow">Calorias por dia</span><small>meta ${num(D.tKcal)}</small><b>${num(D.kcal)}</b></div>
            <div><span class="grow">Proteína por dia</span><small>meta ${num(D.tP)} g</small><b>${num(D.p)} g</b></div>
            <div><span class="grow">Dias com calorias na meta</span><b>${D.kcalDays} de ${D.days}</b></div>
          </div>` : html`<p class="small muted">Nenhum dia de dieta registrado neste período.</p>`}
      </section>

      <${Goals} s=${s} />
    </div>
  `;
}
