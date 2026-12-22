// CORPO: mapa do físico, evolução cruzada, avaliações e fotos.
import { html, useState, useEffect } from '../lib.js';
import { update, useStore } from '../store.js';
import { getPhoto } from '../photos.js';
import { Icon, openModal, Sheet, Seg, Empty, Stat } from '../ui.js';
import { openWeighIn } from '../actions.js';
import { MapTab } from './musclemap.js';
import { EvolutionTab } from './evolution.js';
import { openAssessment, AssessmentList, POSES } from './assessment.js';
import { fmtDate, num } from '../util.js';
import { go } from '../nav.js';

const TABS = [['mapa', 'Mapa'], ['evolucao', 'Evolução'], ['avaliacoes', 'Avaliações'], ['fotos', 'Fotos']];

export function BodyView({ s, params = [], today }) {
  const tab = TABS.some(([k]) => k === params[0]) ? params[0] : 'mapa';
  return html`
    <div class="stack">
      <div class="page-head">
        <h1>Corpo</h1>
        <button class="btn primary sm" onClick=${() => openAssessment()}><${Icon} name="plus" />Avaliação</button>
      </div>
      <div class="tabs" role="tablist">
        ${TABS.map(([k, l]) => html`<button role="tab" aria-selected=${tab === k} class=${tab === k ? 'on' : ''} onClick=${() => go(k === 'mapa' ? 'corpo' : `corpo/${k}`)}>${l}</button>`)}
      </div>
      ${tab === 'mapa' && html`<${MapTab} s=${s} today=${today} />`}
      ${tab === 'evolucao' && html`<${EvolutionTab} s=${s} today=${today} />`}
      ${tab === 'avaliacoes' && html`<${AssessmentList} s=${s} />`}
      ${tab === 'fotos' && html`<${PhotoCompare} s=${s} />`}
    </div>
  `;
}

// --- Fotos: antes x depois -----------------------------------------------------------------

function PhotoCompare({ s }) {
  const withPhotos = [...s.assessments].filter((a) => a.photos?.length).sort((a, b) => a.date.localeCompare(b.date));
  const [pose, setPose] = useState('front');
  const [aId, setA] = useState(withPhotos[0]?.id);
  const [bId, setB] = useState(withPhotos[withPhotos.length - 1]?.id);
  const [imgs, setImgs] = useState({});
  const A = withPhotos.find((x) => x.id === aId);
  const B = withPhotos.find((x) => x.id === bId);

  useEffect(() => {
    (async () => {
      const out = {};
      for (const a of [A, B]) {
        const p = a?.photos.find((x) => x.pose === pose);
        if (p) out[a.id] = (await getPhoto(p.id))?.data;
      }
      setImgs(out);
    })();
  }, [aId, bId, pose, s.assessments]);

  if (!withPhotos.length) return html`<${Empty} title="Sem fotos ainda" text="Adicione fotos nas avaliações para comparar antes e depois lado a lado." action=${html`<button class="btn primary" onClick=${() => openAssessment()}><${Icon} name="camera" />Nova avaliação</button>`} />`;

  const pickSel = (val, set) => html`
    <select class="input" value=${val} onChange=${(e) => set(e.target.value)}>
      ${withPhotos.map((a) => html`<option value=${a.id}>${fmtDate(a.date, { year: true })}</option>`)}
    </select>
  `;
  return html`
    <div class="stack">
      <${Seg} value=${pose} onChange=${setPose} options=${POSES} />
      <div class="grid-2">${pickSel(aId, setA)}${pickSel(bId, setB)}</div>
      <div class="compare">
        ${[A, B].map((a) => html`
          <figure>
            ${imgs[a?.id] ? html`<img src=${imgs[a.id]} alt="" />` : html`<div class="photo-slot" style="border:0">Sem foto</div>`}
            <figcaption>${a ? `${fmtDate(a.date)} · ${num(a.kg, 1)}kg${a.bf != null ? ` · ${num(a.bf, 1)}%` : ''}` : '—'}</figcaption>
          </figure>
        `)}
      </div>
      ${A && B && A.id !== B.id && html`
        <div class="grid-3">
          <${Stat} v=${`${B.kg - A.kg >= 0 ? '+' : ''}${num(B.kg - A.kg, 1)}`} unit="kg" l="Peso" />
          <${Stat} v=${`${B.waist - A.waist >= 0 ? '+' : ''}${num(B.waist - A.waist, 1)}`} unit="cm" l="Cintura" />
          <${Stat} v=${A.bf != null && B.bf != null ? `${B.bf - A.bf >= 0 ? '+' : ''}${num(B.bf - A.bf, 1)}` : '—'} unit="pp" l="Gordura" />
        </div>
      `}
    </div>
  `;
}

// --- Peso -----------------------------------------------------------------------------------

export function openWeightLog() {
  openModal((close) => html`<${WeightLog} close=${close} />`);
}

function WeightLog({ close }) {
  const s = useStore();
  const list = [...s.weights].reverse();
  return html`
    <${Sheet} title="Pesagens" full onClose=${close} footer=${html`<button class="btn primary block" onClick=${() => openWeighIn()}><${Icon} name="plus" />Registrar peso</button>`}>
      <div class="list">
        ${list.map((w, i) => {
          const prev = list[i + 1];
          const d = prev ? w.kg - prev.kg : null;
          return html`
            <div class="li" key=${w.date}>
              <span class="mono small grow">${fmtDate(w.date, { year: true })}</span>
              ${d != null && html`<span class="mono tiny muted">${d > 0 ? '+' : ''}${num(d, 1)}</span>`}
              <b class="mono">${num(w.kg, 1)} kg</b>
              <button class="x-btn" aria-label="Excluir" onClick=${() => update((st) => { st.weights = st.weights.filter((x) => x.date !== w.date); })}>×</button>
            </div>`;
        })}
      </div>
    <//>
  `;
}
