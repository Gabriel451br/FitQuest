// Metas pessoais (peso, gordura, medidas, carga ou livres), com previsão pelo ritmo atual.
import { html, useState } from '../lib.js';
import { update, getState, latestWeight, currentBf, allExercises, exerciseById } from '../store.js';
import { bestE1rm } from '../training.js';
import { MEASURES, measureReport } from '../physique.js';
import { progressReport, etaDays } from '../insights.js';
import { Icon, openModal, Sheet, Field, NumInput, Seg, Bar, toast, confirmDialog, Empty } from '../ui.js';
import { addDays, fmtDate, num, uid, dateKey } from '../util.js';

const GOAL_TYPES = [['weight', 'Peso'], ['bf', 'Gordura'], ['measure', 'Medida'], ['lift', 'Carga'], ['custom', 'Livre']];

export function goalProgress(s, g) {
  if (g.type === 'weight') {
    const cur = latestWeight(s);
    const start = g.start ?? cur;
    const met = g.target < start ? cur <= g.target : cur >= g.target;
    const pct = start === g.target ? 1 : Math.max(0, Math.min(1, (start - cur) / (start - g.target)));
    return { cur, label: `${num(cur, 1)} / ${num(g.target, 1)} kg`, pct, met };
  }
  if (g.type === 'bf') {
    const cur = currentBf(s);
    if (cur == null) return { cur, label: `sem avaliação / ${num(g.target, 1)}%`, pct: 0, met: false };
    const start = g.start ?? cur;
    const total = Math.abs(start - g.target) || 1;
    return { cur, label: `${num(cur, 1)} / ${num(g.target, 1)}%`, pct: Math.max(0, Math.min(1, (start - cur) / total)), met: cur <= g.target };
  }
  if (g.type === 'measure') {
    const cur = measureReport(s)[g.measure]?.value ?? null;
    if (cur == null) return { cur, label: `sem medida / ${num(g.target, 1)} cm`, pct: 0, met: false };
    const start = g.start ?? cur;
    const down = g.target < start;
    return { cur, label: `${num(cur, 1)} / ${num(g.target, 1)} cm`, pct: start === g.target ? 1 : Math.max(0, Math.min(1, (cur - start) / (g.target - start))), met: down ? cur <= g.target : cur >= g.target };
  }
  if (g.type === 'lift') {
    const cur = bestE1rm(s, g.exId);
    return { cur, label: `${num(cur, 1)} / ${num(g.target, 1)} kg (1RM est.)`, pct: Math.min(1, cur / g.target), met: cur >= g.target };
  }
  return { cur: null, label: 'Marque quando concluir', pct: 0, met: true };
}

// Quando chega, no ritmo atual do peso.
function eta(s, g) {
  if (g.type !== 'weight') return null;
  const w = progressReport(s, { days: 28 }).weight;
  const d = w?.enough ? etaDays(w.to, g.target, w.now) : null;
  return d ? `No ritmo atual, por volta de ${fmtDate(addDays(dateKey(), d))}` : w?.enough && d == null ? 'O ritmo atual não leva a essa meta' : null;
}

export function Goals({ s }) {
  const open = s.goals.filter((g) => !g.completedAt);
  const done = s.goals.filter((g) => g.completedAt);
  const claim = (g) => {
    update((st) => { st.goals.find((x) => x.id === g.id).completedAt = Date.now(); });
  };
  const remove = async (g) => {
    if (!(await confirmDialog(`Remover a meta "${g.title}"?`, { ok: 'Remover' }))) return;
    update((st) => { st.goals = st.goals.filter((x) => x.id !== g.id); });
  };
  return html`
    <section class="stack-sm">
      <div class="section-head"><h2>Metas</h2><button class="btn sm dark" onClick=${() => openGoalForm()}><${Icon} name="plus" />Novo</button></div>
      ${!s.goals.length && html`<${Empty} title="Defina um alvo" text="Peso, gordura, uma medida, carga num exercício ou algo livre." />`}
      ${open.length > 0 && html`
        <div class="list">
          ${open.map((g) => {
            const p = goalProgress(s, g);
            return html`
              <div class="li" key=${g.id} style="flex-wrap:wrap">
                <span class="dot" style="width:14px;height:14px;background:var(--accent)"></span>
                <div class="grow">
                  <div class="t">${g.title}</div>
                  <div class="s mono">${p.label}</div>
                  ${eta(s, g) && html`<div class="s">${eta(s, g)}</div>`}
                </div>
                ${p.met
                  ? html`<button class="btn sm primary" onClick=${() => claim(g)}>Concluir</button>`
                  : html`<button class="x-btn" aria-label="Remover" onClick=${() => remove(g)}>×</button>`}
                ${g.type !== 'custom' && html`<div style="flex-basis:100%"><${Bar} value=${p.pct} max=${1} cls="sm acc" /></div>`}
              </div>
            `;
          })}
        </div>
      `}
      ${done.length > 0 && html`
        <div class="list">
          ${done.map((g) => html`
            <div class="li done" key=${g.id}>
              <span class="tag acc">✓</span>
              <span class="t grow" style="text-decoration:line-through">${g.title}</span>
              <span class="mono tiny">${fmtDate(dateKey(new Date(g.completedAt)))}</span>
            </div>
          `)}
        </div>
      `}
    </section>
  `;
}

export function openGoalForm() {
  openModal((close) => html`<${GoalForm} close=${close} />`);
}

function GoalForm({ close }) {
  const s = getState();
  const [type, setType] = useState('weight');
  const [target, setTarget] = useState(null);
  const [title, setTitle] = useState('');
  const [exId, setExId] = useState('supino-reto');
  const [measure, setMeasure] = useState('armR');
  const curM = measureReport(s)[measure]?.value ?? null;
  const save = () => {
    if (type !== 'custom' && !target) return toast('Informe o alvo');
    if (type === 'custom' && !title.trim()) return toast('Descreva a meta');
    const auto = {
      weight: `Chegar a ${num(target, 1)} kg`,
      bf: `Chegar a ${num(target, 1)}% de gordura`,
      lift: `${exerciseById(s, exId).name}: 1RM de ${num(target, 1)} kg`,
      measure: `${MEASURES[measure].label}: ${num(target, 1)} cm`,
      custom: title.trim(),
    }[type];
    const start = type === 'weight' ? latestWeight(s) : type === 'bf' ? currentBf(s) : type === 'measure' ? curM : null;
    update((st) => st.goals.push({ id: uid(), type, target, exId: type === 'lift' ? exId : null, ...(type === 'measure' ? { measure } : {}), title: title.trim() || auto, start, createdAt: Date.now(), completedAt: null }));
    close();
  };
  return html`
    <${Sheet} title="Nova meta" onClose=${close} footer=${html`<button class="btn primary block" onClick=${save}>Criar meta</button>`}>
      <${Seg} value=${type} onChange=${setType} options=${GOAL_TYPES} />
      ${type === 'weight' && html`<${Field} label="Peso alvo" hint=${`Atual: ${num(latestWeight(s), 1)} kg`}><${NumInput} value=${target} onInput=${setTarget} unit="kg" step="0.1" /><//>`}
      ${type === 'bf' && html`<${Field} label="% de gordura alvo" hint=${currentBf(s) != null ? `Atual: ${num(currentBf(s), 1)}%` : 'Faça uma avaliação para acompanhar'}><${NumInput} value=${target} onInput=${setTarget} unit="%" step="0.5" /><//>`}
      ${type === 'measure' && html`
        <${Field} label="Medida"><select class="input" value=${measure} onChange=${(e) => setMeasure(e.target.value)}>${Object.entries(MEASURES).map(([k, x]) => html`<option value=${k}>${x.label}</option>`)}</select><//>
        <${Field} label="Medida alvo" hint=${curM ? `Atual: ${num(curM, 1)} cm` : 'Meça na próxima avaliação para acompanhar'}><${NumInput} value=${target} onInput=${setTarget} unit="cm" step="0.5" /><//>`}
      ${type === 'lift' && html`
        <${Field} label="Exercício">
          <select class="input" value=${exId} onChange=${(e) => setExId(e.target.value)}>
            ${allExercises(s).map((e) => html`<option value=${e.id}>${e.name}</option>`)}
          </select>
        <//>
        <${Field} label="1RM estimado alvo" hint=${`Atual: ${num(bestE1rm(s, exId), 1)} kg`}><${NumInput} value=${target} onInput=${setTarget} unit="kg" step="2.5" /><//>
      `}
      <${Field} label=${type === 'custom' ? 'Meta' : 'Nome (opcional)'}>
        <input class="input" value=${title} onInput=${(e) => setTitle(e.target.value)} placeholder=${type === 'custom' ? 'Ex.: Correr 5 km sem parar' : ''} />
      <//>
    <//>
  `;
}
