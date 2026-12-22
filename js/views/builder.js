// MONTADOR DE TREINO (Musculação › Montar): treino personalizado sem precisar de periodização.
// Objetivo → rotina → foco (levantamentos / mapa muscular) → volume por grupo → intensidade e
// progressão → exercícios (sugeridos, editáveis) → revisar e seguir.
import { html, useState, useMemo } from '../lib.js';
import { update, getState } from '../store.js';
import { Icon, openModal, Sheet, NumInput, Seg, Check, toast, confirmDialog } from '../ui.js';
import { followProgram, ARCHIVE } from '../actions.js';
import { instantiateProgram } from '../data/programs.js';
import { MUSCLES } from '../data/exercises.js';
import { LANDMARKS, MUSCLE_ORDER, PRIORITIES, LEVELS, GOALS, SPORTS, EQUIP, EQUIP_PRESETS, GEN_META, FOCUS_LIFTS, SPLITS, splitsFor, TECHNIQUES, REFERENCES, MAIN_PROGS, ACC_PROGS } from '../data/gendb.js';
import { METHODS, METHOD_TYPES } from '../data/methods.js';
import { muscleReport, suggestFocus } from '../physique.js';
import { methodCfg, methodDays, defaultCfg, defaultSplit, defaultPrio, defaultWeekdays, suggestedSets, weeklyTargets, volumeZone, planVolume, buildPlan, fitToTime, dayMinutes, alternatives, exercisesOf, newItem, itemSummary, toTemplate, planName, exName, rpeText, available, WEEKDAYS, planRules } from '../generator.js';
import { PROGRESSIONS, blockProgress } from '../programs.js';
import { SCHEMES } from '../periodization.js';
import { oneRmRef } from '../training.js';
import { BodyMap } from './bodymap.js';
import { openProgram } from './programs.js';
import { openTemplates } from './routines.js';
import { uid, dateKey } from '../util.js';
import { MICROS } from '../macro.js';

export const genPrograms = (s) => (s.programs ?? []).filter((p) => p.kind === 'gen');
const daysLabel = (k) => { const d = methodDays(k); return `${d.join(' ou ')} dias · ${METHODS[k].weeks} semanas`; };
const progInfo = (k) => SCHEMES[k] ?? PROGRESSIONS[k] ?? { label: k, desc: '' };

// --- Aba Montar -------------------------------------------------------------------------------

export function BuildTab({ s }) {
  const list = genPrograms(s).slice().reverse();
  return html`
    <div class="stack">
      <div class="gb-hero">
        <span class="cl-kicker">Montador de treino</span>
        <h2>Seu treino, do seu jeito.</h2>
        <p>Parta do seu objetivo ou de um método pronto. O app monta os dias, o volume por grupo e a progressão, e você ajusta tudo.</p>
        <button class="btn primary block" onClick=${() => openBuilder()}><${Icon} name="plus" size="16" />Montar treino personalizado</button>
      </div>
      <section class="tr-sec">
        <div class="tr-sec-head"><h3>Métodos</h3></div>
        <div class="gb-meths">${Object.entries(METHODS).map(([k, m]) => html`<button key=${k} onClick=${() => openBuilder(null, { preset: { method: k } })}><b>${m.label}</b><small>${m.tag}</small><span>${daysLabel(k)}</span></button>`)}</div>
      </section>
      ${list.length > 0 && html`
        <section class="tr-sec">
          <div class="tr-sec-head"><h3>Meus treinos montados</h3></div>
          <div class="tr-list">
            ${list.map((p) => {
              const on = s.activeProgramId === p.id;
              const bp = blockProgress(s, p);
              const st = p.status === 'done' ? 'Concluído' : on ? `Seguindo · semana ${Math.min(bp?.week ?? 1, bp?.weeks ?? 1)}/${bp?.weeks ?? '—'}` : p.status === 'ready' ? 'Pronto para seguir' : 'Pausado';
              return html`
                <div class="gb-row" key=${p.id}>
                  <button class="grow gb-row-main" onClick=${() => openProgram(p.id)}>
                    <span class="tr-row-t">${p.name}${on && html`<i class="tr-dot"></i>`}</span>
                    <span class="tr-row-s">${st} · ${(p.gen?.days ?? []).map((d) => WEEKDAYS[d.weekday] ?? d.code).join(' ')}</span>
                  </button>
                  <button class="btn sm" onClick=${() => openBuilder(p.id)}><${Icon} name="edit" size="14" />Editar</button>
                  ${!on && p.status !== 'done' && html`<button class="btn sm primary" onClick=${() => follow(p.id)}>Seguir</button>`}
                </div>`;
            })}
          </div>
        </section>`}
      <button class="tr-free" onClick=${() => openTemplates()}><${Icon} name="copy" size="16" />Divisões clássicas prontas (ABC, PPL, Upper/Lower)</button>
    </div>
  `;
}

export const followGen = (id) => follow(id);

async function follow(id) {
  const s = getState();
  const cur = (s.programs ?? []).find((x) => x.id === s.activeProgramId && x.status !== 'done');
  if (cur && cur.id !== id && !(await confirmDialog(`Seguir este treino pausa "${cur.name}". O progresso dele fica salvo e você pode voltar quando quiser.`, { ok: 'Seguir', danger: false }))) return false;
  followProgram(id);
  toast('Treino ativo ✔');
  return true;
}

// --- Assistente --------------------------------------------------------------------------------

/**
 * opts.preset: campos iniciais do cfg (p.ex. vindo de um mesociclo da periodização: goal, micros,
 * mesoCode); opts.onSaved(id): chamado com o id do programa salvo (para vincular ao mesociclo).
 */
export function openBuilder(programId = null, opts = {}) {
  openModal((close) => html`<${Builder} programId=${programId} close=${close} opts=${opts} />`);
}

const STEPS = [['objetivo', 'Objetivo'], ['rotina', 'Rotina'], ['foco', 'Foco'], ['volume', 'Volume'], ['intensidade', 'Intensidade'], ['exercicios', 'Exercícios'], ['revisar', 'Revisar']];
// campos que mudam o plano gerado (se mudarem, os exercícios são sugeridos de novo)
const planKey = (c) => JSON.stringify([c.method, c.method ? c.days : null, c.goal, c.level, c.sport, c.split, c.weekdays, c.equip, c.focusLifts, c.prio, c.sets, c.ref, c.mainProg, c.accProg, c.warmup, c.feeder, c.topset, c.techOn, c.techs]);

function Builder({ programId, close, opts = {} }) {
  const s = getState();
  const prog = programId ? (s.programs ?? []).find((p) => p.id === programId) : null;
  const [cfg, setCfg] = useState(() => {
    if (prog?.gen?.cfg) return { ...structuredClone(prog.gen.cfg), ...(opts.preset ?? {}) };
    const pre = opts.preset ?? {};
    const c = pre.method ? methodCfg(pre.method, pre) : defaultCfg(pre.goal ?? 'hipertrofia', pre);
    return { ...c, oneRm: prefillRm(s, c.focusLifts, {}) };
  });
  const [days, setDays] = useState(() => (prog?.gen?.days ? structuredClone(prog.gen.days) : null));
  const [key, setKey] = useState(() => (prog?.gen?.cfg ? planKey(prog.gen.cfg) : null));
  const [step, setStep] = useState(prog ? 'exercicios' : 'objetivo');
  const i = STEPS.findIndex(([k]) => k === step);
  const set = (patch) => setCfg((c) => ({ ...c, ...(typeof patch === 'function' ? patch(c) : patch) }));

  const go = async (to) => {
    if (cfg.method && cfg.weekdays.length !== cfg.days && to !== 'objetivo') { setStep('rotina'); toast(`Marque ${methodDays(cfg.method).join(' ou ')} dias para este método`); return; }
    if (to === 'exercicios' || to === 'revisar') {
      const k = planKey(cfg);
      if (!days || k !== key) {
        if (days && key && !(await confirmDialog('Você mudou as escolhas: os exercícios serão sugeridos de novo (as edições manuais se perdem).', { ok: 'Sugerir de novo', danger: false }))) { setStep('exercicios'); return; }
        setDays(buildPlan(cfg).days);
        setKey(k);
      }
    }
    setStep(to);
  };
  const next = () => go(STEPS[i + 1][0]);
  const back = () => (i > 0 ? setStep(STEPS[i - 1][0]) : close());

  const save = async (andFollow) => {
    const ok = saveProgram(prog, cfg, days, andFollow);
    if (!ok) return;
    close();
    opts.onSaved?.(ok.id);
    if (andFollow && ok.id) await follow(ok.id);
    toast(prog ? 'Treino atualizado' : 'Treino criado 💪');
  };

  return html`
    <${Sheet} title=${prog ? 'Editar treino' : 'Montar treino'} onClose=${close} full
      sub=${html`<div class="gb-steps">${STEPS.map(([k, l], j) => html`<button class=${`${j === i ? 'on' : ''} ${j < i ? 'done' : ''}`} onClick=${() => go(k)}>${l}</button>`)}</div>`}>
      <div class="gb-wiz">
        ${step === 'objetivo' && html`<${GoalStep} s=${s} cfg=${cfg} setCfg=${setCfg} />`}
        ${step === 'rotina' && html`<${RoutineStep} cfg=${cfg} set=${set} />`}
        ${step === 'foco' && html`<${FocusStep} s=${s} cfg=${cfg} set=${set} />`}
        ${step === 'volume' && html`<${VolumeStep} cfg=${cfg} set=${set} />`}
        ${step === 'intensidade' && html`<${IntensityStep} cfg=${cfg} set=${set} />`}
        ${step === 'exercicios' && days && html`<${ExercisesStep} cfg=${cfg} days=${days} setDays=${setDays} regen=${() => { setDays(buildPlan(cfg).days); setKey(planKey(cfg)); }} />`}
        ${step === 'revisar' && days && html`<${ReviewStep} cfg=${cfg} set=${set} days=${days} />`}
        <div class="cl-nav gb-nav">
          <button class="btn" onClick=${back}>${i === 0 ? 'Cancelar' : 'Voltar'}</button>
          ${step !== 'revisar'
            ? html`<button class="btn primary grow" onClick=${next}>Continuar</button>`
            : html`
              ${!prog && html`<button class="btn" onClick=${() => save(false)}>Só salvar</button>`}
              <button class="btn primary grow" onClick=${() => save(!prog || getState().activeProgramId !== prog.id)}>${prog ? (getState().activeProgramId === prog.id ? 'Salvar alterações' : 'Salvar e seguir') : 'Criar e seguir'}</button>`}
        </div>
      </div>
    <//>
  `;
}

function prefillRm(s, lifts, cur) {
  const out = { ...cur };
  for (const id of lifts ?? []) if (out[id] == null) { const v = oneRmRef(s, id); if (v > 0) out[id] = Math.round(v); }
  return out;
}

// --- Passo 1: objetivo ---------------------------------------------------------------------------

function GoalStep({ s, cfg, setCfg }) {
  const pickGoal = (goal, sport = cfg.sport) => setCfg((c) => {
    const d = defaultCfg(goal, { days: c.days, level: c.level, sport, weekdays: c.weekdays, minutes: GOALS[goal].main && c.minutes < 75 ? 75 : c.minutes, equip: c.equip });
    const prio = { ...d.prio };
    for (const m of c.bodyFocus ?? []) prio[m] = 'foco';
    return { ...d, prio, ...(c.bodyFocus ? { bodyFocus: c.bodyFocus } : {}), split: defaultSplit(c.days, goal, c.level), oneRm: prefillRm(s, d.focusLifts, c.oneRm ?? {}) };
  });
  const [mode, setMode] = useState(cfg.method ? 'metodo' : 'objetivo');
  const [type, setType] = useState('todos');
  const pickMethod = (k) => setCfg((c) => { const d = methodCfg(k, { ...c, level: METHODS[k].level }); return { ...d, oneRm: prefillRm(s, d.focusLifts, c.oneRm ?? {}) }; });
  const seg = html`<${Seg} value=${mode} onChange=${(v) => { setMode(v); if (v === 'objetivo' && cfg.method) pickGoal(cfg.goal); }} options=${[['objetivo', 'Por objetivo'], ['metodo', 'Por método']]} />`;
  if (mode === 'metodo') return html`
    ${seg}
    <div class="chips">${METHOD_TYPES.map(([k, l]) => html`<button class=${`chip ${type === k ? 'on' : ''}`} onClick=${() => setType(k)}>${l}</button>`)}</div>
    <div class="cl-goals">
      ${Object.entries(METHODS).filter(([, m]) => type === 'todos' || m.type === type).map(([k, m]) => html`
        <button key=${k} class=${`cl-opt gb-meth ${cfg.method === k ? 'on' : ''}`} aria-pressed=${cfg.method === k} onClick=${() => pickMethod(k)}>
          <span class="cl-radio"></span>
          <span class="grow"><b>${m.label}</b><small>${m.tag}</small><small class="gb-meth-i">${daysLabel(k)} · ${LEVELS[m.level].label}</small>${cfg.method === k && html`<span class="gb-meth-d">${m.desc}</span>`}</span>
        </button>`)}
    </div>
    ${!cfg.method && html`<p class="tr-row-s">Escolha um método para continuar por aqui, ou volte para “Por objetivo”.</p>`}
  `;
  return html`
    ${seg}
    <p class="cl-lead">Qual é o objetivo principal deste treino?</p>
    <div class="cl-goals">
      ${Object.entries(GOALS).map(([k, g]) => html`
        <button key=${k} class=${`cl-opt ${cfg.goal === k ? 'on' : ''}`} aria-pressed=${cfg.goal === k} onClick=${() => pickGoal(k)}>
          <span class="gb-emo">${g.icon}</span>
          <span class="grow"><b>${g.label}</b><small>${g.hint}</small></span>
          <span class="cl-radio"></span>
        </button>`)}
    </div>
    ${cfg.goal === 'especifico' && html`
      <div class="gb-block">
        <h4>Esporte</h4>
        <div class="chips">${Object.entries(SPORTS).map(([k, sp]) => html`<button class=${`chip ${cfg.sport === k ? 'on' : ''}`} onClick=${() => pickGoal('especifico', k)}>${sp.label}</button>`)}</div>
      </div>`}
    <div class="gb-block">
      <h4>Nível</h4>
      <${Seg} value=${cfg.level} onChange=${(v) => setCfg((c) => ({ ...c, level: v, split: defaultSplit(c.days, c.goal, v) }))} options=${Object.entries(LEVELS).map(([k, l]) => [k, l.label])} />
      <p class="tr-row-s">${LEVELS[cfg.level].hint}. O nível ajusta o volume sugerido por grupo.</p>
    </div>
  `;
}

// --- Passo 2: rotina -----------------------------------------------------------------------------

function RoutineStep({ cfg, set }) {
  const toggleDay = (d) => set((c) => {
    const w = c.weekdays.includes(d) ? c.weekdays.filter((x) => x !== d) : [...c.weekdays, d].sort();
    if (w.length < 2 || w.length > 6) { toast(w.length < 2 ? 'Mínimo de 2 dias' : 'Máximo de 6 dias'); return {}; }
    const days = w.length;
    if (c.method && days !== c.days) {
      if (!methodDays(c.method).includes(days)) { toast(`${METHODS[c.method].label} usa ${methodDays(c.method).join(' ou ')} dias. Troque um dia por outro.`); return { weekdays: w }; }
      return { weekdays: w, days };
    }
    if (c.method) return { weekdays: w };
    return { weekdays: w, days, split: days === c.days ? c.split : defaultSplit(days, c.goal, c.level) };
  });
  const toggleEq = (k) => set((c) => ({ equip: c.equip.includes(k) ? c.equip.filter((x) => x !== k) : [...c.equip, k] }));
  const preset = Object.entries(EQUIP_PRESETS).find(([, v]) => v.length === cfg.equip.length && v.every((x) => cfg.equip.includes(x)))?.[0] ?? null;
  return html`
    <div class="gb-block">
      <h4>Dias de treino</h4>
      <div class="gb-week">${WEEKDAYS.map((d, j) => html`<button key=${j} class=${cfg.weekdays.includes(j) ? 'on' : ''} aria-pressed=${cfg.weekdays.includes(j)} onClick=${() => toggleDay(j)}>${d}</button>`)}</div>
      <p class="tr-row-s">${cfg.weekdays.length} dias por semana. Dica: evite dias seguidos treinando os mesmos grupos.</p>
    </div>
    ${cfg.method ? html`<div class="gb-block">
      <h4>Dias do ${METHODS[cfg.method].label}</h4>
      <div class="gb-mdays">${(METHODS[cfg.method].plans[cfg.days] ?? []).map((d, j) => html`<div key=${j}><small>${WEEKDAYS[cfg.weekdays[j]] ?? '—'}</small><b>${d.code}</b><span>${d.name}</span></div>`)}</div>
    </div>` : html`<div class="gb-block">
      <h4>Divisão</h4>
      <div class="cl-goals">
        ${splitsFor(cfg.days).map((k) => {
          const sp = SPLITS[k];
          return html`
            <button key=${k} class=${`cl-opt ${cfg.split === k ? 'on' : ''}`} onClick=${() => set({ split: k })}>
              <span class="cl-radio"></span>
              <span class="grow"><b>${sp.label}${k === defaultSplit(cfg.days, cfg.goal, cfg.level) ? html` <span class="gb-tag">sugerida</span>` : ''}</b><small>${sp.desc} ${sp.d.map((d) => d.code + ': ' + d.name).join(' · ')}</small></span>
            </button>`;
        })}
      </div>
    </div>`}
    <div class="gb-block">
      <h4>Tempo por treino</h4>
      <${Seg} value=${cfg.minutes} onChange=${(v) => set({ minutes: v })} options=${[[45, '45 min'], [60, '60 min'], [75, '75 min'], [90, '90 min']]} />
    </div>
    <div class="gb-block">
      <h4>Equipamentos</h4>
      <${Seg} value=${preset} onChange=${(v) => set({ equip: [...EQUIP_PRESETS[v]] })} options=${[['completa', 'Academia completa'], ['basica', 'Academia básica'], ['casa', 'Casa (halteres)']]} />
      <div class="chips gb-eq">${EQUIP.map(([k, l]) => html`<button key=${k} class=${`chip ${cfg.equip.includes(k) ? 'on' : ''}`} onClick=${() => toggleEq(k)}>${l}</button>`)}</div>
    </div>
  `;
}

// --- Passo 3: foco -------------------------------------------------------------------------------

const PRIO_CYCLE = { normal: 'foco', foco: 'manter', manter: 'off', off: 'normal' };
const PRIO_LABEL = Object.fromEntries(PRIORITIES.map(([k, l]) => [k, l]));

function FocusStep({ s, cfg, set }) {
  const G = GOALS[cfg.goal];
  const [sel, setSel] = useState(null);
  const setPrio = (m, v) => set((c) => {
    const sets = { ...c.sets }; delete sets[m];
    return { prio: { ...c.prio, [m]: v }, sets };
  });
  const toggleLift = (id) => set((c) => {
    const f = c.focusLifts.includes(id) ? c.focusLifts.filter((x) => x !== id) : [...c.focusLifts, id];
    return { focusLifts: f, oneRm: prefillRm(s, f, c.oneRm ?? {}) };
  });
  const focos = MUSCLE_ORDER.filter((m) => cfg.prio[m] === 'foco');
  const method = METHODS[cfg.method];
  const sug = useMemo(() => suggestFocus(muscleReport(s, dateKey())).slice(0, 3), []);
  return html`
    ${method && cfg.focusLifts.length > 0 && html`
      <div class="gb-block">
        <h4>Seus máximos</h4>
        <p class="tr-row-s">As cargas do ${method.label} saem daqui. Pode ser uma estimativa.</p>
        <div class="gb-rms">${cfg.focusLifts.map((id) => html`
          <label key=${id} class="gb-rm"><span>${exName(id)}</span>
            <span class="gb-rm-in"><${NumInput} value=${cfg.oneRm?.[id] ?? null} onInput=${(v) => set((c) => ({ oneRm: { ...c.oneRm, [id]: v } }))} unit="kg 1RM" step="2.5" placeholder="—" /></span>
          </label>`)}</div>
      </div>`}
    ${sug.length > 0 && html`
      <div class="gb-block gb-sug">
        <h4>Pela sua avaliação e seu histórico</h4>
        ${sug.map((x) => html`<p key=${x.m}><b>${MUSCLES[x.m]}</b>: ${x.why.join(', ')}</p>`)}
        <button class="btn sm" onClick=${() => { set((c) => ({ prio: { ...c.prio, ...Object.fromEntries(sug.map((x) => [x.m, 'foco'])) }, sets: {}, bodyFocus: sug.map((x) => x.m) })); toast('Foco aplicado'); }}><${Icon} name="target" size="14" />Usar como foco</button>
      </div>`}
    ${G.main && !method && html`
      <div class="gb-block">
        <h4>Levantamentos foco</h4>
        <p class="tr-row-s">Ganham dia pesado (top set) e dia de volume/variação. Escolha 1 ou mais.</p>
        <div class="chips">${Object.keys(FOCUS_LIFTS).filter((id) => available(id, cfg.equip)).map((id) => html`<button key=${id} class=${`chip ${cfg.focusLifts.includes(id) ? 'on' : ''}`} onClick=${() => toggleLift(id)}>${exName(id)}</button>`)}</div>
        ${cfg.focusLifts.length > 0 && html`
          <div class="gb-rms">
            ${cfg.focusLifts.map((id) => html`
              <label key=${id} class="gb-rm"><span>${exName(id)}</span>
                <span class="gb-rm-in"><${NumInput} value=${cfg.oneRm?.[id] ?? null} onInput=${(v) => set((c) => ({ oneRm: { ...c.oneRm, [id]: v } }))} unit="kg 1RM" step="2.5" placeholder="—" /></span>
              </label>`)}
            <p class="tr-row-s">1RM (ou estimado). Vazio = o app estima pelo seu histórico; sem histórico, use o RPE para achar a carga.</p>
          </div>`}
        ${cfg.focusLifts.length === 0 && html`<p class="cl-note">Escolha pelo menos um levantamento foco.</p>`}
      </div>`}
    <div class="gb-block">
      <h4>Grupos musculares</h4>
      <p class="tr-row-s">Toque no corpo para mudar a prioridade: Normal → Foco → Manter → Não treinar.</p>
      <${BodyMap} sel=${sel} cls=${(m) => `p-${cfg.prio[m] ?? 'normal'}`} onTap=${(m) => { setSel(m); setPrio(m, PRIO_CYCLE[cfg.prio[m] ?? 'normal']); }}
        legend=${[['p-foco', 'Foco'], ['p-normal', 'Normal'], ['p-manter', 'Manter'], ['p-off', 'Não treinar']]} />
      ${focos.length > 0 && html`<p class="gb-focos">Foco: <b>${focos.map((m) => MUSCLES[m]).join(', ')}</b> — entram no início do treino e com mais séries.</p>`}
      <div class="gb-prios">
        ${MUSCLE_ORDER.map((m) => html`
          <div class=${`gb-prio ${sel === m ? 'sel' : ''}`} key=${m}>
            <span>${MUSCLES[m]}</span>
            <div class="gb-pseg">${PRIORITIES.map(([k, l]) => html`<button class=${`${cfg.prio[m] === k ? 'on' : ''} p-${k}`} title=${l} onClick=${() => { setSel(m); setPrio(m, k); }}>${k === 'off' ? '–' : l}</button>`)}</div>
          </div>`)}
      </div>
      <button class="tr-link" onClick=${() => set({ prio: method ? methodCfg(cfg.method, { days: cfg.days }).prio : defaultPrio(cfg.goal, cfg.sport), sets: {} })}>Restaurar padrão</button>
    </div>
  `;
}

// --- Passo 4: volume -----------------------------------------------------------------------------

function VolumeStep({ cfg, set }) {
  const targets = weeklyTargets(cfg);
  const plan = useMemo(() => buildPlan(cfg), [JSON.stringify(cfg)]);
  const total = Object.values(targets).reduce((a, b) => a + b, 0);
  const maxMin = Math.max(...plan.minutes);
  const over = maxMin > cfg.minutes * 1.12;
  const setSets = (m, v) => set((c) => ({ sets: { ...c.sets, [m]: Math.max(0, Math.min(LANDMARKS[m].mrv + 6, v)) } }));
  const fit = () => { const f = fitToTime(cfg); if (f) { set({ sets: f }); toast('Volume ajustado ao tempo'); } };
  return html`
    <div class=${`gb-cap ${over ? 'warn' : ''}`}>
      <div><b>${total}</b><small>séries diretas/semana</small></div>
      <div><b>~${maxMin}</b><small>min no treino mais longo (meta ${cfg.minutes})</small></div>
      ${over && html`<button class="btn sm primary" onClick=${fit}>Ajustar ao tempo</button>`}
    </div>
    <${BodyMap} cls=${(m) => `z-${volumeZone(m, targets[m])}`} legend=${[['z-baixo', 'Abaixo do mínimo'], ['z-manter', 'Manutenção'], ['z-ideal', 'Ideal'], ['z-alto', 'Alto'], ['z-excesso', 'Acima do máximo']]} />
    <p class="tr-row-s">Séries por semana em cada grupo. Faixas: <b>MV</b> manutenção · <b>MEV</b> mínimo efetivo · <b>ideal</b> (MAV) · <b>máx</b> recuperável (MRV). Exercícios em que o grupo é secundário contam meia série.</p>
    <div class="gb-vols">
      ${MUSCLE_ORDER.map((m) => {
        const L = LANDMARKS[m];
        const v = targets[m];
        const scale = L.mrv + 4;
        const pc = (x) => `${Math.min(100, (x / scale) * 100)}%`;
        const z = volumeZone(m, v);
        const custom = cfg.sets?.[m] != null;
        return html`
          <div class="gb-vol" key=${m}>
            <div class="gb-vol-h">
              <span class="grow"><b>${MUSCLES[m]}</b> <small class=${`gb-pr p-${cfg.prio[m]}`}>${PRIO_LABEL[cfg.prio[m]]}</small>${custom ? html` <button class="tr-link" onClick=${() => set((c) => { const x = { ...c.sets }; delete x[m]; return { sets: x }; })}>sugerido: ${cfg.method ? weeklyTargets({ ...cfg, sets: {} })[m] : suggestedSets(cfg, m)}</button>` : ''}</span>
              <span class="gb-step">
                <button aria-label="Menos" onClick=${() => setSets(m, v - 1)}>−</button>
                <b class=${`z-t-${z}`}>${v}</b>
                <button aria-label="Mais" onClick=${() => setSets(m, v + 1)}>+</button>
              </span>
            </div>
            <div class="gb-lm">
              <i class="gb-lm-mev" style=${`left:${pc(L.mv)};width:calc(${pc(L.mev)} - ${pc(L.mv)})`}></i>
              <i class="gb-lm-mav" style=${`left:${pc(L.mev)};width:calc(${pc(L.mav[1])} - ${pc(L.mev)})`}></i>
              <i class="gb-lm-hi" style=${`left:${pc(L.mav[1])};width:calc(${pc(L.mrv)} - ${pc(L.mav[1])})`}></i>
              <b class=${`gb-lm-v z-${z}`} style=${`left:${pc(v)}`}></b>
            </div>
            <div class="gb-lm-n"><span>MV ${L.mv}</span><span>MEV ${L.mev}</span><span>ideal ${L.mav[0]}–${L.mav[1]}</span><span>máx ${L.mrv}</span></div>
          </div>`;
      })}
    </div>
    <button class="tr-link" onClick=${() => set({ sets: {} })}>Restaurar volumes sugeridos</button>
  `;
}

// --- Passo 5: intensidade, progressão, séries e técnicas ----------------------------------------

function IntensityStep({ cfg, set }) {
  const G = GOALS[cfg.goal];
  const pctRef = cfg.ref === 'pct' || cfg.ref === 'hibrido';
  const mainOpts = MAIN_PROGS.filter((k) => (pctRef ? ['pct', 'w531', 'jugg', 'linear'] : ['haack', 'topset', 'linear']).includes(k));
  const setRef = (ref) => set((c) => {
    const p = ref === 'pct' || ref === 'hibrido';
    const ok = p ? ['pct', 'w531', 'jugg', 'linear'] : ['haack', 'topset', 'linear'];
    return { ref, mainProg: ok.includes(c.mainProg) ? c.mainProg : ok[0] };
  });
  const method = METHODS[cfg.method];
  const toggleTech = (t) => set((c) => ({ techs: c.techs.includes(t) ? c.techs.filter((x) => x !== t) : [...c.techs, t] }));
  return html`
    ${method ? html`<div class="gb-block">
      <h4>Como o ${method.label} progride</h4>
      <ul class="gb-rules">${method.rules.map((r) => html`<li>${r}</li>`)}</ul>
      ${!cfg.micros?.length && method.weekPlan && html`<div class="gb-weeks">${method.weekPlan.map((x) => html`<div class=${x.deload ? 'dl' : ''}><b>${x.from === x.to ? `S${x.from}` : `S${x.from}–${x.to}`}</b><span>${x.text}</span></div>`)}</div>`}
    </div>` : html`<div class="gb-block">
      <h4>Referência de intensidade</h4>
      <${Seg} value=${cfg.ref} onChange=${setRef} options=${Object.entries(REFERENCES).map(([k, r]) => [k, r.label])} />
      <p class="tr-row-s">${REFERENCES[cfg.ref].hint}${!G.main && pctRef ? ' Em hipertrofia, %RM vale para os compostos; os isolados seguem por reps/RPE.' : ''}</p>
    </div>`}
    ${G.main && !method && html`
      <div class="gb-block">
        <h4>Progressão dos levantamentos foco</h4>
        <div class="cl-goals">${mainOpts.map((k) => html`
          <button key=${k} class=${`cl-opt ${cfg.mainProg === k ? 'on' : ''}`} onClick=${() => set({ mainProg: k })}>
            <span class="cl-radio"></span><span class="grow"><b>${progInfo(k).label}</b><small>${progInfo(k).desc}</small></span>
          </button>`)}</div>
      </div>`}
    ${!method?.own && html`<div class="gb-block">
      <h4>Progressão ${G.main || method ? 'dos acessórios' : 'dos exercícios'}</h4>
      <div class="cl-goals">${ACC_PROGS.map((k) => html`
        <button key=${k} class=${`cl-opt ${cfg.accProg === k ? 'on' : ''}`} onClick=${() => set({ accProg: k })}>
          <span class="cl-radio"></span><span class="grow"><b>${progInfo(k).label}</b><small>${progInfo(k).desc}</small></span>
        </button>`)}</div>
      <p class="tr-row-s">Durante o treino o app mostra a sugestão da próxima carga/reps de cada exercício por essa regra.</p>
    </div>`}
    ${cfg.micros?.length ? html`
    <div class="gb-block">
      <h4>Ciclo — mesociclo ${cfg.mesoCode ?? ''} da periodização</h4>
      <div class="mc-micros">${cfg.micros.map((m, j) => html`<span key=${j} class="mc-micro" style=${`--c:${MICROS[m]?.color}`}><small>S${j + 1}</small>${m}</span>`)}</div>
      <p class="tr-row-s">As ${cfg.micros.length} semanas seguem os microciclos do plano: ${[...new Set(cfg.micros)].map((m) => `${m} = ${MICROS[m]?.label.toLowerCase()}`).join(', ')}. Para mudar, edite o mesociclo na periodização.</p>
    </div>` : method?.weekPlan ? '' : html`
    <div class="gb-block">
      <h4>Ciclo</h4>
      <${Seg} value=${cfg.weeks} onChange=${(v) => set({ weeks: v })} options=${[[4, '4 sem'], [6, '6 sem'], [8, '8 sem'], [10, '10 sem'], [12, '12 sem']]} />
      <${Check} checked=${cfg.deload} onChange=${(v) => set({ deload: v })}>Deload na última semana</${Check}>
      <p class="tr-row-s">O esforço sobe semana a semana (${G.main ? 'top sets RPE 7,5 → 9' : rpeText('7', cfg.ref) + ' → ' + rpeText('9.5', cfg.ref)})${cfg.deload ? ' e a última semana é leve para recuperar' : ''}.</p>
    </div>`}
    <div class="gb-block">
      <h4>Estrutura das séries</h4>
      <${Check} checked=${cfg.warmup} onChange=${(v) => set({ warmup: v })}><b>Aquecimento (W)</b> nos compostos — 50–70% da carga, contas automáticas</${Check}>
      <${Check} checked=${cfg.feeder} onChange=${(v) => set({ feeder: v })}><b>Feeder sets (AP)</b> — aproximação 80–90% antes da série pesada</${Check}>
      <${Check} checked=${cfg.topset} onChange=${(v) => set({ topset: v })}><b>Top set + back-off (T/B)</b> ${G.main ? 'nos levantamentos foco' : 'no 1º composto do dia'}</${Check}>
    </div>
    <div class="gb-block">
      <h4>Técnicas avançadas</h4>
      <${Check} checked=${cfg.techOn} onChange=${(v) => set({ techOn: v })}>Usar técnicas avançadas</${Check}>
      ${cfg.techOn && html`
        <div class="chips">${Object.entries(TECHNIQUES).map(([k, t]) => html`<button key=${k} class=${`chip ${cfg.techs.includes(k) ? 'on' : ''}`} onClick=${() => toggleTech(k)}>${t.label}</button>`)}</div>
        <div class="gb-techs">${cfg.techs.map((k) => html`<p key=${k}><b>${TECHNIQUES[k].label}:</b> ${TECHNIQUES[k].desc}</p>`)}</div>
        <p class="tr-row-s">O app aplica com moderação (1–2 por treino, nos grupos foco e nos isolados) e não usa no deload. Dá para trocar em cada exercício no próximo passo.</p>`}
    </div>
  `;
}

// --- Passo 6: exercícios ---------------------------------------------------------------------------

const SET_BADGES = (e) => {
  const b = [];
  if (e.warm) b.push(['W', e.warm]);
  if (e.feed) b.push(['AP', e.feed]);
  if (e.prog === 'topset' || e.prog === 'haack' || e.groups?.some((g) => g.kind === 'top')) { b.push(['T', 1]); b.push(['B', (e.sets || 1) - 1]); }
  else b.push(['', e.sets]);
  return b;
};

function ExercisesStep({ cfg, days, setDays, regen }) {
  const vol = planVolume(days);
  const targets = weeklyTargets(cfg);
  const patch = (di, fn) => setDays((ds) => ds.map((d, j) => (j === di ? fn(structuredClone(d)) : d)));
  const openEdit = (di, ei) => openModal((close) => html`<${ExerciseEdit} cfg=${cfg} day=${days[di]} item=${days[di].exercises[ei]} close=${close}
    onSave=${(it) => patch(di, (d) => { d.exercises[ei] = it; return d; })}
    onRemove=${() => patch(di, (d) => { d.exercises.splice(ei, 1); return d; })}
    onMove=${(dir) => patch(di, (d) => { const j = ei + dir; if (j < 0 || j >= d.exercises.length) return d; [d.exercises[ei], d.exercises[j]] = [d.exercises[j], d.exercises[ei]]; return d; })} />`);
  const add = (di) => openModal((close) => html`<${AddExercise} cfg=${cfg} day=${days[di]} close=${close} onPick=${(id) => patch(di, (d) => { d.exercises.push(newItem(id, cfg)); return d; })} />`);
  return html`
    <div class="gb-volchips">
      ${MUSCLE_ORDER.filter((m) => targets[m] > 0 || vol[m] > 0).map((m) => html`
        <span key=${m} class=${`gb-vc z-${volumeZone(m, vol[m])} ${Math.abs(vol[m] - targets[m]) <= 1.5 ? 'hit' : vol[m] < targets[m] ? 'under' : 'over'}`} title="feito / meta">${MUSCLES[m]} <b>${vol[m]}</b>/${targets[m]}</span>`)}
    </div>
    <p class="tr-row-s">Séries por semana: planejado / meta do passo Volume. Toque num exercício para trocar, ajustar séries, técnica ou ordem.</p>
    ${days.map((d, di) => html`
      <section class="gb-day" key=${di}>
        <div class="gb-day-h"><b>${d.code} — ${d.name}</b><span>${WEEKDAYS[d.weekday] ?? ''} · ~${dayMinutes(d)} min</span></div>
        ${d.exercises.map((e, ei) => html`
          <button class=${`gb-ex ${e.superset ? 'ss' : ''}`} key=${ei} onClick=${() => openEdit(di, ei)}>
            ${e.superset ? html`<span class="cl-ss">${e.superset}</span>` : html`<span class="cl-ss none"></span>`}
            <span class="grow">
              <span class="gb-ex-n">${exName(e.exId)}${e.role === 'main' ? html` <span class="gb-tag">foco</span>` : e.role === 'power' ? html` <span class="gb-tag">potência</span>` : ''}</span>
              <span class="gb-ex-s">${itemSummary(e, cfg.ref)}</span>
              <span class="gb-badges">${SET_BADGES(e).map(([k, n]) => (n > 0 ? html`<i class=${`k-${k || 'x'}`}>${k ? `${k}${n > 1 ? '×' + n : ''}` : `${n} séries`}</i>` : ''))}${e.tech && html`<i class="k-tech">${TECHNIQUES[e.tech].short}</i>`}</span>
            </span>
            <${Icon} name="chev" size="16" />
          </button>`)}
        <button class="tr-link gb-add" onClick=${() => add(di)}><${Icon} name="plus" size="14" />Adicionar exercício</button>
      </section>`)}
    <button class="tr-free" onClick=${async () => { if (await confirmDialog('Sugerir todos os exercícios de novo? As edições manuais se perdem.', { ok: 'Sugerir de novo', danger: false })) regen(); }}><${Icon} name="swap" size="16" />Sugerir de novo</button>
  `;
}

function ExerciseEdit({ cfg, day, item, close, onSave, onRemove, onMove }) {
  const [it, setIt] = useState(() => structuredClone(item));
  const p = (patch) => setIt((x) => ({ ...x, ...patch }));
  const alts = alternatives(it.exId, cfg.equip, day.exercises.map((e) => e.exId)).slice(0, 8);
  const scheme = !!SCHEMES[it.prog];
  const done = () => { onSave(it); close(); };
  return html`
    <${Sheet} title=${exName(it.exId)} onClose=${close} footer=${html`<button class="btn primary block" onClick=${done}>Aplicar</button>`}>
      <div class="gb-edit">
        <p class="tr-row-s">${itemSummary(it, cfg.ref)} · ${progInfo(it.prog).label}</p>
        ${!scheme && html`
          <div class="gb-row2">
            <label><span>Séries</span><span class="gb-step"><button onClick=${() => p({ sets: Math.max(1, it.sets - 1) })}>−</button><b>${it.sets}</b><button onClick=${() => p({ sets: Math.min(8, it.sets + 1) })}>+</button></span></label>
            <label><span>Reps</span><input class="input" value=${it.reps} onInput=${(e) => p({ reps: e.target.value })} /></label>
            <label><span>${cfg.ref === 'rir' ? 'RPE (RIR = 10−RPE)' : 'RPE alvo'}</span><input class="input" value=${it.rpe ?? ''} onInput=${(e) => p({ rpe: e.target.value || null })} placeholder="ex.: 8" /></label>
            <label><span>Descanso (s)</span><input class="input" inputmode="numeric" value=${it.rest} onInput=${(e) => p({ rest: Number(e.target.value) || 0 })} /></label>
          </div>`}
        <div class="gb-row2">
          <label><span>Aquecimento (W)</span><span class="gb-step"><button onClick=${() => p({ warm: Math.max(0, (it.warm ?? 0) - 1) })}>−</button><b>${it.warm ?? 0}</b><button onClick=${() => p({ warm: Math.min(3, (it.warm ?? 0) + 1) })}>+</button></span></label>
          <label><span>Feeder (AP)</span><span class="gb-step"><button onClick=${() => p({ feed: Math.max(0, (it.feed ?? 0) - 1) })}>−</button><b>${it.feed ?? 0}</b><button onClick=${() => p({ feed: Math.min(2, (it.feed ?? 0) + 1) })}>+</button></span></label>
        </div>
        ${!scheme && html`
          <h4>Progressão</h4>
          <div class="chips">${[...new Set([...ACC_PROGS, 'topset'])].map((k) => html`<button class=${`chip ${it.prog === k ? 'on' : ''}`} onClick=${() => p({ prog: k })}>${progInfo(k).short ?? progInfo(k).label}</button>`)}</div>`}
        <h4>Técnica</h4>
        <div class="chips">
          <button class=${`chip ${!it.tech ? 'on' : ''}`} onClick=${() => p({ tech: null })}>Nenhuma</button>
          ${Object.entries(TECHNIQUES).filter(([k]) => k !== 'preexaustao' && k !== 'biset').map(([k, t]) => html`<button class=${`chip ${it.tech === k ? 'on' : ''}`} onClick=${() => p({ tech: k })}>${t.label}</button>`)}
        </div>
        ${it.tech && TECHNIQUES[it.tech] && html`<p class="tr-row-s">${TECHNIQUES[it.tech].desc}</p>`}
        <h4>Bi-set / superset</h4>
        <div class="chips">
          ${['', 'S1', 'S2', 'S3', 'S4'].map((k) => html`<button class=${`chip ${(it.superset ?? '') === k ? 'on' : ''}`} onClick=${() => p({ superset: k || null })}>${k || 'Nenhum'}</button>`)}
        </div>
        <p class="tr-row-s">Exercícios com o mesmo rótulo são feitos em sequência, descanso só no fim.</p>
        ${alts.length > 0 && html`
          <h4>Trocar por</h4>
          <div class="gb-alts">${alts.map((id) => html`<button key=${id} class="chip" onClick=${() => p({ exId: id })}>${exName(id)}</button>`)}</div>`}
        <div class="cl-nav">
          <button class="btn" onClick=${() => { onMove(-1); close(); }}><${Icon} name="up" size="14" />Subir</button>
          <button class="btn" onClick=${() => { onMove(1); close(); }}><${Icon} name="down" size="14" />Descer</button>
          <button class="btn danger grow" onClick=${() => { onRemove(); close(); }}><${Icon} name="trash" size="14" />Remover</button>
        </div>
      </div>
    <//>
  `;
}

function AddExercise({ cfg, day, close, onPick }) {
  const [m, setM] = useState(day.exercises.length ? null : 'peito');
  const muscles = MUSCLE_ORDER;
  const list = m ? exercisesOf(m, cfg.equip).filter((id) => !day.exercises.some((e) => e.exId === id)) : [];
  return html`
    <${Sheet} title="Adicionar exercício" onClose=${close}>
      <div class="chips">${muscles.map((k) => html`<button key=${k} class=${`chip ${m === k ? 'on' : ''}`} onClick=${() => setM(k)}>${MUSCLES[k]}</button>`)}</div>
      ${m && html`
        <div class="gb-alts gb-addlist">${list.map((id) => html`
          <button key=${id} class="gb-addi" onClick=${() => { onPick(id); close(); }}>
            <span class="grow"><b>${exName(id)}</b><small>${GEN_META[id].type === 'c' ? 'Composto' : 'Isolado'}</small></span><${Icon} name="plus" size="16" />
          </button>`)}</div>`}
      ${!m && html`<p class="tr-row-s">Escolha o grupo muscular.</p>`}
    <//>
  `;
}

// --- Passo 7: revisar --------------------------------------------------------------------------------

function ReviewStep({ cfg, set, days }) {
  const G = GOALS[cfg.goal];
  const plan = useMemo(() => buildPlan(cfg), [JSON.stringify(cfg)]);
  const mins = days.map((d) => dayMinutes(d));
  const warns = [...plan.warnings.filter((w) => !/^Treino /.test(w)), ...mins.map((t, j) => (t > cfg.minutes * 1.12 ? `Treino ${days[j].code} fica com ~${t} min (meta ${cfg.minutes}).` : null)).filter(Boolean)];
  return html`
    <div class="gb-block">
      <h4>Nome</h4>
      <input class="input" value=${cfg.name ?? planName(cfg)} onInput=${(e) => set({ name: e.target.value })} />
    </div>
    <div class="gb-sum">
      <div><small>Objetivo</small><b>${G.label}</b></div>
      <div><small>Dias</small><b>${days.map((d) => WEEKDAYS[d.weekday] ?? d.code).join(' · ')}</b></div>
      <div><small>${cfg.method ? 'Método' : 'Divisão'}</small><b>${METHODS[cfg.method]?.label ?? SPLITS[cfg.split]?.label}</b></div>
      <div><small>Ciclo</small><b>${cfg.micros?.length ? `${cfg.mesoCode ?? 'Mesociclo'} · ${cfg.micros.length} sem` : `${cfg.weeks} semanas${METHODS[cfg.method]?.weekPlan ? '' : cfg.deload ? ', com deload' : ''}`}</b></div>
      <div><small>Intensidade</small><b>${REFERENCES[cfg.ref].label}</b></div>
      <div><small>Tempo</small><b>${Math.min(...mins)}–${Math.max(...mins)} min</b></div>
    </div>
    ${warns.length > 0 && html`<div class="cl-note gb-warn">${warns.map((w) => html`<p>⚠ ${w}</p>`)}</div>`}
    <section class="tr-sec">
      <div class="tr-sec-head"><h3>Como progredir</h3></div>
      <ul class="gb-rules">${planRules(cfg).map((r) => html`<li>${r}</li>`)}</ul>
    </section>
  `;
}

// --- Salvar ------------------------------------------------------------------------------------------

const workoutData = (w, b) => ({
  type: 'strength', name: w.name, sessionMin: w.sessionMin, kind: 'gen',
  exercises: w.exercises.map((e) => ({ ...e, prog: e.prog ?? b.progression, rest: e.rest ?? 90 })),
});

function saveProgram(prog, cfg, days, andFollow) {
  const t = toTemplate(cfg, days);
  const b = t.blocks[0];
  let id = prog?.id ?? null;
  update((st) => {
    // 1RM informado e preferência de %RM para os levantamentos foco
    st.exerciseSettings ??= {};
    for (const [ex, kg] of Object.entries(cfg.oneRm ?? {})) {
      if (!(Number(kg) > 0) || !(cfg.focusLifts ?? []).includes(ex)) continue;
      st.exerciseSettings[ex] = { ...(st.exerciseSettings[ex] ?? {}), oneRm: Number(kg), ...(cfg.ref === 'pct' || cfg.ref === 'hibrido' ? { intensity: 'pct' } : {}) };
    }
    const gen = { cfg: structuredClone(cfg), days: structuredClone(days), updatedAt: Date.now() };
    if (!prog) {
      const made = instantiateProgram('gerador', uid, t);
      made.folder.kind = 'gen';
      for (const w of made.workouts) w.kind = 'gen';
      Object.assign(made.program, { kind: 'gen', gen: { ...gen, createdAt: Date.now(), folderId: made.folder.id } });
      (st.workoutFolders ??= []).push(made.folder);
      st.workouts.push(...made.workouts);
      (st.programs ??= []).push(made.program);
      id = made.program.id;
      return;
    }
    const p = st.programs.find((x) => x.id === prog.id);
    if (!p) return;
    const block = p.blocks[0];
    const folderId = p.gen?.folderId ?? st.workouts.find((w) => block.workoutIds.includes(w.id))?.folderId ?? null;
    const ids = b.workouts.map((w, j) => {
      const cur = block.workoutIds[j] && st.workouts.find((x) => x.id === block.workoutIds[j]);
      if (cur) { const keep = { id: cur.id, folderId: cur.folderId }; for (const k of Object.keys(cur)) delete cur[k]; Object.assign(cur, keep, workoutData(w, b)); return cur.id; }
      const nid = uid();
      st.workouts.push({ id: nid, folderId, ...workoutData(w, b) });
      return nid;
    });
    for (const old of block.workoutIds) if (!ids.includes(old)) { const w = st.workouts.find((x) => x.id === old); if (w) w.folderId = ARCHIVE; }
    Object.assign(block, { name: b.name, goal: b.goal, weeks: b.weeks, progression: b.progression, weekPlan: b.weekPlan, objective: b.objective, criteria: b.criteria, workoutIds: ids, perWeek: ids.length });
    Object.assign(p, { name: t.name, desc: t.desc, rules: t.rules, schedule: t.schedule, meta: { ...p.meta, days: t.days, sessionMin: t.sessionMin, goals: t.goals, level: t.level, tagline: t.tagline }, gen: { ...p.gen, ...gen } });
  });
  void andFollow;
  return { id };
}
