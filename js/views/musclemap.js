// CORPO › MAPA: o físico por grupo muscular (medidas, força, volume e equilíbrio) no mesmo
// mapa do montador de treino. Tocar num grupo abre tudo o que o app sabe sobre ele.
import { html, useState, useMemo } from '../lib.js';
import { getState, latestWeight, currentBf, exerciseById } from '../store.js';
import { muscleReport, measureReport, symmetry, shapeIndex, ffmi, suggestFocus, daysSinceAssessment, MEASURES, GRADES, LIFTS } from '../physique.js';
import { LANDMARKS } from '../data/gendb.js';
import { MUSCLES } from '../data/exercises.js';
import { volumeZone, defaultPrio } from '../generator.js';
import { composition, bfClass } from '../calc.js';
import { Icon, openModal, Sheet, Seg, Empty } from '../ui.js';
import { LineChart } from '../charts.js';
import { BodyMap } from './bodymap.js';
import { openBuilder } from './builder.js';
import { openExercise } from './progress.js';
import { openAssessment } from './assessment.js';
import { fmtDate, num } from '../util.js';

export const sgn = (v, d = 1) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${num(Math.abs(v), d)}`;
export const gradeLegend = [['d-x', 'Sem dado'], ...GRADES.map((l, i) => [`d-${i}`, l])];

export const MODES = {
  medidas: { label: 'Medidas', cls: (r) => (r.sizeGrade == null ? 'd-x' : `d-${r.sizeGrade}`), legend: gradeLegend, text: 'Tamanho de cada grupo em relação à sua altura.' },
  forca: { label: 'Força', cls: (r) => (r.strengthGrade == null ? 'd-x' : `d-${r.strengthGrade}`), legend: gradeLegend, text: 'Melhor 1RM estimado dos últimos 6 meses em relação ao seu peso.' },
  volume: { label: 'Volume', cls: (r) => `z-${volumeZone(r.m, r.volume)}`, legend: [['z-off', 'Sem séries'], ['z-baixo', 'Baixo'], ['z-manter', 'Manutenção'], ['z-ideal', 'Ideal'], ['z-alto', 'Alto'], ['z-excesso', 'Demais']], text: 'Média de séries por semana nas últimas 4 semanas.' },
  equilibrio: { label: 'Equilíbrio', cls: (r) => (r.balance ? `b-${r.balance.state}` : 'd-x'), legend: [['d-x', 'Sem dado'], ['b-atras', 'Atrás'], ['b-ok', 'Proporcional'], ['b-frente', 'Na frente']], text: 'Cada parte comparada com o resto do seu próprio corpo.' },
};

export function focusBuilder(muscles) {
  const prio = defaultPrio('hipertrofia');
  for (const m of muscles) prio[m] = 'foco';
  openBuilder(null, { preset: { prio, bodyFocus: muscles } });
}

export function MapTab({ s, today }) {
  const rep = useMemo(() => muscleReport(s, today), [s, s.updatedAt, today]);
  const meas = useMemo(() => measureReport(s, today), [s, s.updatedAt, today]);
  const has = { medidas: Object.values(rep).some((r) => r.size != null), forca: Object.values(rep).some((r) => r.strength != null), volume: Object.values(rep).some((r) => r.volume > 0), equilibrio: Object.values(rep).some((r) => r.balance) };
  const [mode, setMode] = useState(has.medidas ? 'medidas' : has.volume ? 'volume' : 'medidas');
  const M = MODES[mode];
  const focus = suggestFocus(rep);
  const ago = daysSinceAssessment(s, today);
  const missing = { medidas: 'Faça uma avaliação com fita para colorir o mapa.', forca: 'Registre supino, agachamento, terra, remada, desenvolvimento ou barra fixa para ver sua força aqui.', volume: 'Nenhuma série nas últimas 4 semanas.', equilibrio: 'Precisa de pelo menos 4 medidas (peitoral, ombros, braço, coxa…).' }[mode];
  return html`
    <div class="stack">
      <section class="card ph-card">
        <${Seg} value=${mode} onChange=${setMode} options=${Object.entries(MODES).map(([k, m]) => [k, m.label])} />
        <${BodyMap} cls=${(m) => M.cls(rep[m])} onTap=${(m) => openMuscle(m)} legend=${M.legend} />
        <p class="small muted center">${has[mode] ? `${M.text} Toque num grupo para detalhes.` : missing}</p>
      </section>

      ${ago == null
        ? html`<${Empty} title="Faça sua primeira avaliação" text="Com fita métrica dá para medir gordura, massa magra e o tamanho de cada grupo muscular. Leva uns 5 minutos." action=${html`<button class="btn primary" onClick=${() => openAssessment()}>Começar avaliação</button>`} />`
        : ago >= 28 && html`<button class="tr-hint" onClick=${() => openAssessment()}><span class="grow"><b>Hora de reavaliar</b><span class="tr-row-s">A última foi há ${ago} dias. Medir a cada 2 a 4 semanas mostra se o plano está funcionando.</span></span><${Icon} name="chev" /></button>`}

      ${focus.length > 0 && html`
        <section class="card ph-focus">
          <h3>Onde focar agora</h3>
          ${focus.map((f) => html`<button key=${f.m} onClick=${() => openMuscle(f.m)}><b>${f.label}</b><span>${f.why.join('; ')}</span></button>`)}
          <button class="btn dark" onClick=${() => focusBuilder(focus.map((f) => f.m))}><${Icon} name="target" size="16" />Montar treino com esse foco</button>
        </section>`}

      <${ShapeCard} s=${s} meas=${meas} />
      ${Object.keys(meas).length > 0 && html`<${MeasureTable} meas=${meas} />`}
      ${symmetry(meas).length > 0 && html`<${SymmetryCard} meas=${meas} />`}
    </div>
  `;
}

function ShapeCard({ s, meas }) {
  const kg = latestWeight(s);
  const bf = currentBf(s);
  const sex = s.profile.sex;
  const c = composition(kg, bf);
  const f = ffmi(kg, bf, s.profile.height, sex);
  const idx = shapeIndex(s, meas);
  if (!c && !idx.whtr) return null;
  return html`
    <section class="card">
      <h3>Composição e forma</h3>
      <dl class="ph-idx">
        ${c && html`<div><dt>Gordura</dt><dd>${num(bf, 1)}%</dd><small>${bfClass(bf, sex)}</small></div>`}
        ${c && html`<div><dt>Massa magra</dt><dd>${num(c.leanKg, 1)} kg</dd><small>${num(c.fatKg, 1)} kg de gordura</small></div>`}
        ${f && html`<div><dt>FFMI</dt><dd>${num(f.value, 1)}</dd><small>${GRADES[f.grade]} · massa magra pela altura</small></div>`}
        ${idx.whtr && html`<div><dt>Cintura ÷ altura</dt><dd>${num(idx.whtr.value, 2)}</dd><small>${idx.whtr.risk ? 'Acima de 0,50: atenção à saúde' : 'Abaixo de 0,50, faixa saudável'}</small></div>`}
        ${idx.vtaper && html`<div><dt>Ombro ÷ cintura</dt><dd>${num(idx.vtaper.value, 2)}</dd><small>Referência estética: ${num(idx.vtaper.target, 2)}</small></div>`}
      </dl>
    </section>`;
}

function MeasureTable({ meas }) {
  return html`
    <section class="card">
      <h3>Perímetros</h3>
      <div class="ph-meas">
        ${Object.values(meas).map((r) => {
          const less = MEASURES[r.key].less;
          const good = r.delta && !['neck', 'hip'].includes(r.key) ? (less ? r.delta < 0 : r.delta > 0) : null;
          return html`
            <button key=${r.key} onClick=${() => openMeasure(r.key)}>
              <span class="grow"><b>${MEASURES[r.key].label}</b><small>${r.next ? `${less ? '−' : '+'}${num(Math.abs(r.next.cm - r.value), 1)} cm para ${GRADES[r.next.grade]}` : 'No topo da escala'}</small></span>
              ${r.delta ? html`<em class=${good == null ? '' : good ? 'ok' : 'danger'}>${sgn(r.delta)}</em>` : ''}
              <span class="mono"><b>${num(r.value, 1)}</b> cm</span>
              <i class=${`bm-sw d-${r.grade ?? 'x'}`} title=${GRADES[r.grade] ?? ''}></i>
            </button>`;
        })}
      </div>
    </section>`;
}

function SymmetryCard({ meas }) {
  return html`
    <section class="card">
      <h3>Simetria</h3>
      <div class="ph-sym">
        ${symmetry(meas).map((x) => html`
          <div key=${x.label}><span>${x.label}</span><b class="mono">${num(x.right, 1)} | ${num(x.left, 1)}</b>
          <small class=${x.ok ? 'ok' : 'danger'}>${x.ok ? 'Equilibrado' : `Lado ${x.weak} ${num(x.pct, 1)}% menor`}</small></div>`)}
      </div>
      <p class="tiny muted">Direito | esquerdo, em cm. Até 2,5% de diferença é variação normal de medida. Acima disso, comece os unilaterais pelo lado menor.</p>
    </section>`;
}

export function openMeasure(key) {
  openModal((close) => {
    const s = getState();
    const r = measureReport(s)[key];
    const M = MEASURES[key];
    return html`
      <${Sheet} title=${M.label} onClose=${close}>
        <div class="tw-summary">
          <div><b>${num(r.value, 1)}</b><span>cm hoje</span></div>
          <div><b>${r.total == null ? '—' : sgn(r.total)}</b><span>desde ${fmtDate(r.points[0].date)}</span></div>
          <div><b>${GRADES[r.grade] ?? '—'}</b><span>para sua altura</span></div>
        </div>
        ${r.points.length > 1 && html`<div class="card tight"><${LineChart} points=${r.points} unit=" cm" goal=${r.next?.cm} /></div>`}
        ${r.next && html`<p class="small">Próximo marco: <b>${GRADES[r.next.grade]}</b> com ${num(r.next.cm, 1)} cm.</p>`}
        <p class="small muted">${M.hint}</p>
      <//>`;
  });
}

// --- Detalhe do grupo ------------------------------------------------------------------------

export function openMuscle(m) {
  openModal((close) => html`<${MuscleSheet} m=${m} close=${close} />`);
}

function MuscleSheet({ m, close }) {
  const s = getState();
  const r = useMemo(() => muscleReport(s)[m], [m]);
  const L = LANDMARKS[m];
  const zone = volumeZone(m, r.volume);
  const zText = { off: 'sem séries', baixo: 'abaixo da manutenção', manter: 'só manutenção', ideal: 'na faixa que faz crescer', alto: 'alto, cuide da recuperação', excesso: 'acima do recuperável' }[zone];
  const scale = L.mrv + 4;
  const pc = (x) => `${Math.min(100, (x / scale) * 100)}%`;
  return html`
    <${Sheet} title=${MUSCLES[m]} full onClose=${close} footer=${html`<button class="btn primary block" onClick=${() => { close(); focusBuilder([m]); }}><${Icon} name="target" size="16" />Montar treino com foco em ${MUSCLES[m].toLowerCase()}</button>`}>
      <div class="ph-tiles">
        <div class=${`d-${r.sizeGrade ?? 'x'}`}><small>Medida</small><b>${r.sizeGrade == null ? '—' : GRADES[r.sizeGrade]}</b></div>
        <div class=${`d-${r.strengthGrade ?? 'x'}`}><small>Força</small><b>${r.strengthGrade == null ? '—' : GRADES[r.strengthGrade]}</b></div>
        <div class=${`z-${zone}`}><small>Volume</small><b>${num(r.volume, 0)} séries</b></div>
      </div>

      <section class="ph-sec">
        <h3>Volume</h3>
        <div class="gb-lm">
          <i class="gb-lm-mev" style=${`left:${pc(L.mv)};width:calc(${pc(L.mev)} - ${pc(L.mv)})`}></i>
          <i class="gb-lm-mav" style=${`left:${pc(L.mev)};width:calc(${pc(L.mav[1])} - ${pc(L.mev)})`}></i>
          <i class="gb-lm-hi" style=${`left:${pc(L.mav[1])};width:calc(${pc(L.mrv)} - ${pc(L.mav[1])})`}></i>
          <b class=${`gb-lm-v z-${zone}`} style=${`left:${pc(r.volume)}`}></b>
        </div>
        <p class="small muted">Média de ${num(r.volume, 1)} séries por semana: ${zText}. Mínimo efetivo ${L.mev}, ideal ${L.mav[0]} a ${L.mav[1]}, máximo ${L.mrv}.</p>
      </section>

      <section class="ph-sec">
        <h3>Força</h3>
        ${r.lifts.map((x) => html`
          <div class="ph-lift" key=${x.key}>
            <div class="row-sb"><b>${LIFTS[x.key].label}</b><span class="mono">${num(x.rm, 0)} kg · ${num(x.ratio, 2)}× peso</span></div>
            <${GradeBar} score=${x.score} />
            <small>${x.next ? `${GRADES[x.next.grade]} a partir de ${num(x.next.kg, 1)} kg${LIFTS[x.key].body ? ' (corpo + carga)' : ''}` : 'No topo da escala'}</small>
          </div>`)}
        ${!r.lifts.length && html`<p class="small muted">Sem levantamento de referência registrado para este grupo.</p>`}
        ${r.trend && html`
          <p class="small">Carga nas últimas 8 semanas: <b class=${r.trend.pct >= 0.5 ? 'ok' : r.trend.pct <= -0.5 ? 'danger' : ''}>${sgn(r.trend.pct)}%</b></p>
          <div class="tr-list">${r.trend.list.slice(0, 5).map((x) => html`<button class="tr-hist" key=${x.exId} onClick=${() => openExercise(x.exId)}><span class="grow"><span class="tr-row-t">${exerciseById(s, x.exId).name}</span><span class="tr-row-s">1RM estimado ${num(x.from, 0)} → ${num(x.to, 0)} kg</span></span><b class="mono">${sgn(x.pct)}%</b></button>`)}</div>`}
      </section>

      <section class="ph-sec">
        <h3>Medidas</h3>
        ${r.measures.map((x) => html`
          <div class="ph-lift" key=${x.key}>
            <div class="row-sb"><b>${MEASURES[x.key].label}</b><span class="mono">${num(x.value, 1)} cm${x.total ? ` (${sgn(x.total)})` : ''}</span></div>
            <${GradeBar} score=${x.score} />
            <small>${x.next ? `${GRADES[x.next.grade]} com ${num(x.next.cm, 1)} cm` : 'No topo da escala'}</small>
          </div>`)}
        ${!r.measures.length && html`<p class="small muted">Sem medida deste grupo ainda. <button class="link-btn" onClick=${() => { close(); openAssessment(); }}>Medir agora</button></p>`}
        ${r.balance && html`<p class="small">${r.balance.state === 'ok' ? 'Proporcional ao resto do corpo.' : `${num(Math.abs(r.balance.pct), 0)}% ${r.balance.state === 'atras' ? 'atrás' : 'à frente'} do resto do corpo. Proporcional seria ${num(r.balance.ideal, 1)} cm.`}</p>`}
      </section>
    <//>`;
}

export function GradeBar({ score }) {
  const v = score ?? 0;
  return html`<div class="ph-bar" role="img" aria-label=${`Nota ${num(v, 1)} de 5`}>${[0, 1, 2, 3, 4].map((i) => html`<i key=${i}><u style=${`width:${Math.min(1, Math.max(0, v - i)) * 100}%`}></u></i>`)}</div>`;
}
