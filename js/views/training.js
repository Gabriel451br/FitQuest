// TREINO: três abas — Treinar (programa + rotinas), Programas (meus + loja) e Histórico
// (treinos + progresso por exercício). A sessão em andamento fica em workout.js.
import { html, useState } from '../lib.js';
import { update } from '../store.js';
import { Icon } from '../ui.js';
import { startSession, nextWorkout } from '../actions.js';
import { ACTIVITIES, isCardio, sessionType } from '../cardio.js';
import { CardioHome, CardioLive } from './cardio.js';
import { CaliHome } from './cali.js';
import { ProgramCard, MyPrograms } from './programs.js';
import { StoreSection } from './store.js';
import { RoutinesSection } from './routines.js';
import { SessionView } from './workout.js';
import { HistoryTab } from './progress.js';
import { activeProgram } from '../programs.js';
import { go } from '../nav.js';
import { useNow } from '../ui.js';

export function TrainingView({ s, params, today }) {
  if (params[0] === 'sessao') {
    const id = params[1] ?? s.activeSessionId;
    const ses = s.sessions.find((x) => x.id === id);
    if (ses && isCardio(ses)) return html`<${CardioLive} s=${s} ses=${ses} />`;
    if (ses) return html`<${SessionView} s=${s} ses=${ses} />`;
  }
  const tab = ['programas', 'historico'].includes(params[0]) ? params[0] : 'treinar';
  return html`<${TrainingHome} s=${s} today=${today} tab=${tab} />`;
}

const TABS = [['treinar', 'Treinar'], ['programas', 'Programas'], ['historico', 'Histórico']];

function TrainingHome({ s, today, tab }) {
  const cat = s.settings.trainCat && (ACTIVITIES[s.settings.trainCat] || s.settings.trainCat === 'cali') ? s.settings.trainCat : 'strength';
  const setCat = (c) => update((st) => { st.settings.trainCat = c; });
  const active = s.sessions.find((x) => x.id === s.activeSessionId && !x.finishedAt);
  return html`
    <div class="stack tr">
      <div class="page-head"><h1>Treino</h1></div>
      ${active && html`<${ActiveBanner} ses=${active} />`}
      <div class="cat-row" role="tablist" aria-label="Categoria de treino">
        ${Object.entries(ACTIVITIES).map(([k, a]) => html`
          <button role="tab" aria-selected=${cat === k} class=${`cat ${cat === k ? 'on' : ''}`} onClick=${() => setCat(k)}>
            <${Icon} name=${a.icon} /><span>${a.short}</span>
          </button>
        `).flatMap((b, i) => (i === 0 ? [b, html`
          <button role="tab" aria-selected=${cat === 'cali'} class=${`cat ${cat === 'cali' ? 'on' : ''}`} onClick=${() => setCat('cali')}>
            <${Icon} name="home" /><span>Calistenia</span>
          </button>`] : [b]))}
      </div>
      ${cat === 'cali' ? html`<${CaliHome} s=${s} today=${today} />` : cat === 'strength'
        ? html`
          <div class="tabs" role="tablist">
            ${TABS.map(([k, l]) => html`<button role="tab" aria-selected=${tab === k} class=${tab === k ? 'on' : ''} onClick=${() => go(k === 'treinar' ? 'treino' : `treino/${k}`)}>${l}</button>`)}
          </div>
          ${tab === 'treinar' && html`<${TrainTab} s=${s} today=${today} />`}
          ${tab === 'programas' && html`<div class="stack"><${MyPrograms} s=${s} /><${StoreSection} s=${s} /></div>`}
          ${tab === 'historico' && html`<${HistoryTab} s=${s} today=${today} />`}
        `
        : html`<${CardioHome} key=${cat} s=${s} type=${cat} today=${today} />`}
    </div>
  `;
}

function ActiveBanner({ ses }) {
  const now = useNow(15000);
  const min = Math.max(0, Math.round((now - ses.startedAt) / 60000));
  return html`
    <button class="tr-active" onClick=${() => go('treino/sessao')}>
      <span class="grow"><small>Em andamento · ${ACTIVITIES[sessionType(ses)].label} · ${min} min</small><b>${ses.name}</b></span>
      <span class="btn primary sm">Continuar</span>
    </button>
  `;
}

function TrainTab({ s, today }) {
  const prog = activeProgram(s);
  const cali = prog?.kind === 'cali';
  const nw = prog && !cali ? null : nextWorkout(s);
  return html`
    <div class="stack">
      ${cali
        ? html`
          <button class="tr-hint" onClick=${() => update((st) => { st.settings.trainCat = 'cali'; })}>
            <span class="grow"><b>Seguindo: calistenia</b><span class="tr-row-s">Seu programa ativo está na categoria Calistenia. Para voltar a um programa de musculação, siga-o em Programas.</span></span>
            <${Icon} name="chev" />
          </button>`
        : prog
        ? html`<${ProgramCard} s=${s} today=${today} />`
        : html`
          <button class="tr-hint" onClick=${() => go('treino/programas')}>
            <span class="grow"><b>Siga um programa</b><span class="tr-row-s">Periodização em blocos com cargas e semanas calculadas para você.</span></span>
            <${Icon} name="chev" />
          </button>`}
      <button class="tr-free" onClick=${() => startSession(null, today)}><${Icon} name="plus" size="18" />Treino livre</button>
      <${RoutinesSection} s=${s} today=${today} nextId=${nw?.id} />
    </div>
  `;
}
