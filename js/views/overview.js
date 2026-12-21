// TREINO › GERAL: painel de todas as modalidades + periodização (macrociclo opcional, para quem quer
// planejar fases e integrar várias valências — views/macro.js). O treino do dia a dia fica em Musculação › Montar.
import { html } from '../lib.js';
import { Icon } from '../ui.js';
import { ACTIVITIES, sessionType } from '../cardio.js';
import { sessionsInWeek, weeklySets } from '../training.js';
import { MUSCLES } from '../data/exercises.js';
import { LANDMARKS } from '../data/gendb.js';
import { volumeZone } from '../generator.js';
import { activeProgram } from '../programs.js';
import { ProgramCard, MyPrograms } from './programs.js';
import { StoreSection } from './store.js';
import { MacroCard } from './macro.js';

export function OverviewHome({ s, today, setCat }) {
  const week = sessionsInWeek(s, today);
  const by = {};
  for (const x of week) {
    const t = sessionType(x);
    const min = x.finishedAt && x.startedAt ? Math.round((x.finishedAt - x.startedAt - (x.pausedMs || 0)) / 60000) : 0;
    by[t] = by[t] ?? { n: 0, min: 0 };
    by[t].n++; by[t].min += Math.max(0, min);
  }
  const totalMin = Object.values(by).reduce((a, b) => a + b.min, 0);
  const sets = weeklySets(s, today);
  const trained = Object.entries(sets).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
  const p = activeProgram(s);
  return html`
    <div class="stack">
      <section class="ov-week">
        <div class="ov-week-h"><small>Esta semana</small><b>${week.length} treino${week.length === 1 ? '' : 's'}</b><span>${totalMin} min</span></div>
        ${week.length
          ? html`<div class="ov-mods">${Object.entries(by).map(([t, v]) => html`
              <button key=${t} class="ov-mod" onClick=${() => setCat(t === 'strength' && week.some((x) => x.programId && s.programs?.find((q) => q.id === x.programId)?.kind === 'cali') ? 'cali' : t)}>
                <${Icon} name=${ACTIVITIES[t]?.icon ?? 'dots'} size="18" /><span><b>${v.n}×</b> ${ACTIVITIES[t]?.label ?? t}</span><small>${v.min} min</small>
              </button>`)}</div>`
          : html`<p class="tr-row-s">Nenhum treino registrado nesta semana ainda.</p>`}
        ${trained.length > 0 && html`
          <div class="ov-sets">
            <small>Séries por grupo (semana)</small>
            ${trained.slice(0, 13).map(([m, v]) => html`
              <div class="ov-set" key=${m}>
                <span>${MUSCLES[m]}</span>
                <span class="ov-bar"><i class=${`z-${volumeZone(m, v)}`} style=${`width:${Math.min(100, (v / (LANDMARKS[m]?.mrv || 20)) * 100)}%`}></i></span>
                <b>${Math.round(v * 10) / 10}</b>
              </div>`)}
          </div>`}
      </section>

      <${MacroCard} s=${s} today=${today} />

      ${p && html`
        <section class="tr-sec">
          <div class="tr-sec-head"><h3>Plano ativo</h3></div>
          <${ProgramCard} s=${s} today=${today} program=${p} />
        </section>`}

      <${MyPrograms} s=${s} />
      <${StoreSection} s=${s} />
    </div>
  `;
}
