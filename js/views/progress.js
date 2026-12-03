// Histórico de treinos + progresso por exercício (gráfico, 1RM, recordes), volume semanal
// por grupo e calculadora de 1RM — tudo dentro da aba Histórico.
import { html, useState } from '../lib.js';
import { update, useStore, exerciseById, finishedSessions } from '../store.js';
import { MUSCLES, WEEKLY_SET_TARGET } from '../data/exercises.js';
import { exerciseHistory, bestE1rm, computePRs, sessionStats, weeklySets, sessionsInWeek, MAIN_LIFTS } from '../training.js';
import { loadForPct, oneRmEstimates, repsAtPct } from '../calc.js';
import { Icon, openModal, Sheet, Field, Seg, NumInput, Empty } from '../ui.js';
import { LineChart } from '../charts.js';
import { isCardio } from '../cardio.js';
import { go } from '../nav.js';
import { num, fmtDate, weekdayShort, addDays, weekStart, dateKey } from '../util.js';

const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

export function HistoryTab({ s, today }) {
  const [view, setView] = useState('treinos');
  return html`
    <div class="stack">
      <${Seg} value=${view} onChange=${setView} options=${[['treinos', 'Treinos'], ['exercicios', 'Exercícios']]} />
      ${view === 'treinos' ? html`<${SessionsList} s=${s} today=${today} />` : html`<${ExercisesList} s=${s} today=${today} />`}
    </div>
  `;
}

// --- Treinos -----------------------------------------------------------------------------

function WeekSummary({ s, today }) {
  const list = sessionsInWeek(s, today).filter((x) => !isCardio(x));
  const st = list.map((x) => sessionStats(s, x));
  const sets = st.reduce((a, x) => a + x.sets, 0);
  const vol = st.reduce((a, x) => a + x.volume, 0);
  return html`
    <button class="tr-week" onClick=${() => openVolume(today)}>
      <span class="tr-week-l">Esta semana <${Icon} name="chev" size="14" /></span>
      <div><b>${list.length}</b><span>treinos</span></div>
      <div><b>${sets}</b><span>séries</span></div>
      <div><b>${num(vol / 1000, 1)}</b><span>toneladas</span></div>
    </button>
  `;
}

function SessionsList({ s, today }) {
  const [limit, setLimit] = useState(20);
  const list = finishedSessions(s).filter((x) => !isCardio(x)).reverse();
  const prs = computePRs(s);
  if (!list.length) return html`<${Empty} title="Nenhum treino ainda" text="Seus treinos concluídos aparecem aqui, com volume e recordes." />`;
  let lastMonth = null;
  return html`
    <${WeekSummary} s=${s} today=${today} />
    <div class="tr-list">
      ${list.slice(0, limit).map((ses) => {
        const st = sessionStats(s, ses);
        const n = prs.filter((p) => p.sessionId === ses.id).length;
        const m = ses.date.slice(0, 7);
        const head = m !== lastMonth ? (lastMonth = m) : null;
        return html`
          ${head && html`<div class="tr-month" key=${'m' + m}>${MONTHS[Number(m.slice(5)) - 1]} ${m.slice(0, 4) !== today.slice(0, 4) ? m.slice(0, 4) : ''}</div>`}
          <button class="tr-hist" key=${ses.id} onClick=${() => go(`treino/sessao/${ses.id}`)}>
            <span class="tr-hist-d"><small>${weekdayShort(ses.date)}</small><b>${ses.date.slice(8)}</b></span>
            <span class="grow">
              <span class="tr-row-t">${ses.name}${n > 0 && html`<span class="tw-pr">${n} PR</span>`}</span>
              <span class="tr-row-s">${st.minutes ? `${st.minutes} min · ` : ''}${st.sets} séries · ${num(st.volume)} kg</span>
            </span>
            <${Icon} name="chev" size="16" />
          </button>`;
      })}
    </div>
    ${list.length > limit && html`<button class="more-btn" style="display:block;margin:8px auto 0" onClick=${() => setLimit((n) => n + 20)}>Ver mais (${list.length - limit})</button>`}
  `;
}

// --- Exercícios ------------------------------------------------------------------------------

function ExercisesList({ s, today }) {
  const [q, setQ] = useState('');
  const recent = {};
  for (const ses of finishedSessions(s)) for (const e of ses.exercises) recent[e.exId] = ses.date;
  const ids = Object.keys(recent).sort((a, b) => recent[b].localeCompare(recent[a]));
  const list = ids.map((id) => exerciseById(s, id)).filter((e) => !q || e.name.toLowerCase().includes(q.toLowerCase()));
  return html`
    <div class="row" style="gap:8px">
      <input class="input grow" type="search" placeholder="Buscar exercício…" value=${q} onInput=${(e) => setQ(e.target.value)} />
    </div>
    ${!ids.length
      ? html`<${Empty} title="Sem dados ainda" text="Complete treinos para acompanhar carga, 1RM estimado e recordes de cada exercício." />`
      : html`
        <div class="tr-list">
          ${list.map((e) => {
            const h = exerciseHistory(s, e.id);
            const last = h[h.length - 1];
            const best = h.length ? Math.max(...h.map((x) => x.e1rm)) : 0;
            return html`
              <button class="tr-hist" key=${e.id} onClick=${() => openExercise(e.id)}>
                <span class="grow">
                  <span class="tr-row-t">${e.name}</span>
                  <span class="tr-row-s">${last ? `Último ${fmtDate(last.date)}: ${num(last.topKg, 1)} kg × ${Math.max(...last.sets.map((x) => Number(x.reps) || 0))}` : ''}</span>
                </span>
                <span class="tr-e1rm"><b>${num(best, 0)}</b><small>1RM est.</small></span>
              </button>`;
          })}
        </div>`}
    <div class="row wrap" style="gap:6px">
      <button class="tr-link" onClick=${() => openVolume(today)}><${Icon} name="chart" size="14" />Volume por grupo</button>
      <button class="tr-link" onClick=${() => openRmCalc()}><${Icon} name="target" size="14" />Calculadora de 1RM</button>
    </div>
  `;
}

export function openExercise(exId) {
  openModal((close) => html`<${ExerciseSheet} exId=${exId} close=${close} />`);
}

function ExerciseSheet({ exId, close }) {
  const s = useStore();
  const def = exerciseById(s, exId);
  const [metric, setMetric] = useState('e1rm');
  const h = exerciseHistory(s, exId);
  const prs = computePRs(s).filter((p) => p.exId === exId);
  const cfg = s.exerciseSettings?.[exId] ?? {};
  const est = bestE1rm(s, exId);
  const ref = Number(cfg.oneRm) || est;
  const setCfg = (patch) => update((st) => {
    st.exerciseSettings ??= {};
    st.exerciseSettings[exId] = { ...(st.exerciseSettings[exId] ?? {}), ...patch };
  });
  const first = h[0];
  const last = h[h.length - 1];
  return html`
    <${Sheet} title=${def.name} onClose=${close} full>
      ${!h.length && html`<p class="small muted">Ainda sem séries registradas neste exercício.</p>`}
      ${h.length > 0 && html`
        <div class="tw-summary">
          <div><b>${num(est, 1)}</b><span>1RM est. (kg)</span></div>
          <div><b>${num(Math.max(...h.map((x) => x.topKg)), 1)}</b><span>maior carga</span></div>
          <div><b>${last.e1rm >= first.e1rm ? '+' : ''}${num(last.e1rm - first.e1rm, 1)}</b><span>desde o início</span></div>
          <div><b>${prs.length}</b><span>PRs</span></div>
        </div>
        ${h.length > 1 && html`
          <${Seg} value=${metric} onChange=${setMetric} options=${[['e1rm', '1RM est.'], ['topKg', 'Carga'], ['volume', 'Volume']]} />
          <div class="card tight"><${LineChart} points=${h.map((x) => ({ date: x.date, y: x[metric] }))} unit=" kg" decimals=${metric === 'volume' ? 0 : 1} /></div>`}
      `}
      <${Field} label="1RM de referência (para %RM)" hint=${est ? `Vazio = usa o estimado (${num(est, 1)} kg).` : 'Sem histórico: informe para o app calcular as cargas em %.'}>
        <${NumInput} value=${cfg.oneRm ?? null} onInput=${(v) => setCfg({ oneRm: v })} unit="kg" step="0.5" placeholder=${est ? num(est, 1) : '—'} />
      <//>
      ${ref > 0 && html`
        <details class="fold"><summary><span>Cargas por % (1RM ${num(ref, 1)} kg)</span></summary>
          <table class="rm-table"><tbody>
            ${[95, 90, 85, 80, 75, 70, 65, 60].map((p) => html`<tr><td>${p}%</td><td><b>${num(loadForPct(p, ref), 1)} kg</b></td><td>~${repsAtPct(p)} reps</td></tr>`)}
          </tbody></table>
        </details>`}
      ${h.length > 0 && html`
        <div class="tr-sec-head"><h3>Sessões</h3></div>
        <div class="tr-list">
          ${h.slice().reverse().slice(0, 20).map((x) => html`
            <button class="tr-hist" onClick=${() => { close(); go(`treino/sessao/${x.sessionId}`); }}>
              <span class="tr-hist-d"><small>${weekdayShort(x.date)}</small><b>${x.date.slice(8)}</b></span>
              <span class="grow"><span class="tr-row-s mono">${x.sets.map((st) => `${num(st.kg, 1)}×${st.reps}${st.rpe ? '@' + st.rpe : ''}`).join('  ')}</span></span>
              <span class="tr-e1rm"><b>${num(x.e1rm, 0)}</b><small>1RM</small></span>
            </button>`)}
        </div>`}
      <p class="tiny muted">1RM estimado pela fórmula de Epley; com RPE, as reps em reserva (10 − RPE) entram no cálculo.</p>
    <//>
  `;
}

// --- Volume semanal por grupo ----------------------------------------------------------------

function openVolume(today) {
  openModal((close) => html`<${VolumeSheet} today=${today || dateKey()} close=${close} />`);
}

function VolumeSheet({ today, close }) {
  const s = useStore();
  const [offset, setOffset] = useState(0);
  const ws = addDays(weekStart(today), offset * 7);
  const sets = weeklySets(s, ws);
  const max = Math.max(WEEKLY_SET_TARGET.max + 4, ...Object.values(sets));
  const { min: lo, max: hi } = WEEKLY_SET_TARGET;
  return html`
    <${Sheet} title="Séries por grupo" onClose=${close}>
      <div class="date-nav">
        <button onClick=${() => setOffset(offset - 1)} aria-label="Semana anterior">‹</button>
        <div class="lbl">${offset === 0 ? 'Esta semana' : `${fmtDate(ws)} – ${fmtDate(addDays(ws, 6))}`}</div>
        <button onClick=${() => setOffset(Math.min(0, offset + 1))} disabled=${offset === 0} aria-label="Próxima semana">›</button>
      </div>
      <p class="tiny muted">Faixa destacada = ${lo}–${hi} séries/semana (referência para hipertrofia). Exercício secundário conta meia série.</p>
      ${Object.entries(MUSCLES).map(([k, l]) => html`
        <div class="muscle-row">
          <span>${l}</span>
          <div class="bar">
            <span class="zone" style=${`left:${(lo / max) * 100}%;width:${((hi - lo) / max) * 100}%`}></span>
            <i style=${`width:${Math.min(100, (sets[k] / max) * 100)}%;background:${sets[k] >= lo ? 'var(--ink)' : 'var(--ink-2)'}`}></i>
          </div>
          <span class="mono small right"><b>${num(sets[k], sets[k] % 1 ? 1 : 0)}</b></span>
        </div>
      `)}
    <//>
  `;
}

// --- Calculadora de 1RM e "Meus 1RM" ---------------------------------------------------------

export function openRmCalc() {
  openModal((close) => html`<${RmSheet} close=${close} />`);
}

function RmSheet({ close }) {
  const s = useStore();
  const [kg, setKg] = useState(100);
  const [reps, setReps] = useState(5);
  const [rpe, setRpe] = useState(null);
  const est = oneRmEstimates(kg || 0, reps || 0, rpe);
  const base = est.avg;
  const configured = Object.entries(s.exerciseSettings ?? {}).filter(([, c]) => c.oneRm).map(([id]) => id);
  const lifts = [...new Set([...MAIN_LIFTS, ...configured])];
  const setCfg = (exId, patch) => update((st) => {
    st.exerciseSettings ??= {};
    st.exerciseSettings[exId] = { ...(st.exerciseSettings[exId] ?? {}), ...patch };
  });
  return html`
    <${Sheet} title="1RM" onClose=${close} full>
      <div class="grid-3">
        <${Field} label="Carga"><${NumInput} value=${kg} onInput=${setKg} unit="kg" step="0.5" /><//>
        <${Field} label="Reps"><${NumInput} value=${reps} onInput=${setReps} step="1" /><//>
        <${Field} label="RPE"><${NumInput} value=${rpe} onInput=${setRpe} step="0.5" placeholder="—" /><//>
      </div>
      <div class="tw-summary"><div><b>${num(base, 1)}</b><span>1RM estimado (kg)</span></div><div class="wide"><span>Epley ${num(est.epley, 1)} · Brzycki ${num(est.brzycki, 1)} · Lombardi ${num(est.lombardi, 1)}</span></div></div>
      ${base > 0 && html`<table class="rm-table"><tbody>${[95, 90, 85, 80, 75, 70, 65, 60].map((p) => html`<tr><td>${p}%</td><td><b>${num(loadForPct(p, base), 1)} kg</b></td><td>~${repsAtPct(p)} reps</td></tr>`)}</tbody></table>`}
      <div class="tr-sec-head"><h3>Meus 1RM</h3></div>
      <p class="tiny muted">Usados nos programas com %RM, 5/3/1 e Juggernaut. Vazio = estimado pelo histórico.</p>
      <div class="tr-list">
        ${lifts.map((id) => {
          const e = bestE1rm(s, id);
          return html`
            <div class="tr-row" key=${id}>
              <span class="tr-row-main static"><span class="tr-row-t">${exerciseById(s, id).name}</span><span class="tr-row-s">${e ? `Estimado: ${num(e, 1)} kg` : 'Sem histórico'}</span></span>
              <span style="width:110px"><${NumInput} value=${s.exerciseSettings?.[id]?.oneRm ?? null} onInput=${(v) => setCfg(id, { oneRm: v })} unit="kg" step="0.5" placeholder=${e ? num(e, 1) : '1RM'} /></span>
            </div>`;
        })}
      </div>
    <//>
  `;
}

