// CALISTENIA: categoria própria dentro de Treino, separada da musculação.
// Assistente: equipamentos → objetivo/dias/tempo → peso → teste rápido de nível por padrão de
// movimento (sobe/desce a escada de variações) → prévia → programa pronto para seguir.
import { html, useState } from '../lib.js';
import { update, getState, latestWeight } from '../store.js';
import { Icon, openModal, Sheet, NumInput, Seg, toast, confirmDialog } from '../ui.js';
import { followProgram, startSession, ARCHIVE } from '../actions.js';
import { blockProgress } from '../programs.js';
import { instantiateProgram } from '../data/programs.js';
import { EQUIPMENT, VAR, CALI_GOALS } from '../data/calisthenics.js';
import { families, ladderSteps, testNext, chooseLevel, thresholds, buildCaliTemplate, approxLoad, familyOf, eqText } from '../calisthenics.js';
import { ProgramCard, openProgram } from './programs.js';
import { uid } from '../util.js';

const FAM = {
  push: ['Empurrar', 'Flexões'], pullV: ['Puxar vertical', 'Barra fixa'], pullH: ['Puxar horizontal', 'Remadas'],
  squat: ['Pernas', 'Agachamentos'], hinge: ['Posterior e glúteo', 'Pontes e nórdico'], pushV: ['Ombros', 'Pike e parada de mão'],
  dip: ['Mergulho', 'Tríceps e peito'], core: ['Core', 'Prancha e elevações'],
};

export const caliPrograms = (s) => (s.programs ?? []).filter((p) => p.kind === 'cali');
const currentCali = (s) => caliPrograms(s).filter((p) => p.status !== 'done').pop() ?? null;

export function CaliHome({ s, today }) {
  const p = currentCali(s);
  if (!p) return html`<${CaliIntro} s=${s} />`;
  const on = s.activeProgramId === p.id;
  const bp = blockProgress(s, p);
  const ids = bp?.block.workoutIds ?? [];
  const workouts = ids.map((id) => s.workouts.find((w) => w.id === id)).filter(Boolean);
  const mus = !on && s.activeProgramId && (s.programs ?? []).find((x) => x.id === s.activeProgramId && x.status !== 'done');
  return html`
    <div class="stack">
      ${on
        ? html`<${ProgramCard} s=${s} today=${today} program=${p} />`
        : html`
          <div class="cl-follow">
            <span class="grow"><b>${p.name}</b><span class="tr-row-s">${mus ? `Você está seguindo "${mus.name}" na musculação. Seguir a calistenia pausa ele (o progresso fica salvo).` : 'Siga para o app contar as semanas, o deload e a progressão.'}</span></span>
            <button class="btn primary sm" onClick=${() => { followProgram(p.id); toast('Seguindo a calistenia 💪'); }}>Seguir</button>
          </div>`}
      <section class="tr-sec">
        <div class="tr-sec-head"><h3>Treinos</h3><button class="tr-link" onClick=${() => openProgram(p.id)}>Ver programa</button></div>
        <div class="tr-list">
          ${workouts.map((w) => html`
            <div class="cl-w" key=${w.id}>
              <span class="grow">
                <span class="tr-row-t">${w.name}</span>
                <span class="tr-row-s">${w.exercises.map((e) => VAR[e.exId]?.name ?? e.exId).join(' · ')}</span>
              </span>
              <button class="btn sm" aria-label=${`Começar ${w.name}`} onClick=${() => startSession(w, today)}><${Icon} name="play" size="14" /></button>
            </div>`)}
        </div>
      </section>
      <${LevelsCard} s=${s} p=${p} />
      <button class="tr-free" onClick=${() => openWizard(p.cali)}><${Icon} name="edit" size="16" />Refazer teste / montar de novo</button>
    </div>
  `;
}

function CaliIntro({ s }) {
  return html`
    <div class="cl-intro">
      <span class="cl-kicker">Calistenia em casa</span>
      <h2>Treino montado para o seu nível.</h2>
      <p>Escolha o que você tem em casa, faça um teste rápido dos básicos e o app monta o programa: cada exercício já na variação certa e subindo de nível sozinho quando você evolui.</p>
      <ul>
        <li><b>Sem barra fixa?</b> Sem problema — remadas na mesa, toalha na porta e mochila substituem.</li>
        <li><b>20 a 45 min</b>, 2 a 4 vezes por semana, supersets nos treinos curtos.</li>
        <li><b>8 semanas</b> com deload e reteste no fim.</li>
      </ul>
      <button class="btn primary block" onClick=${() => openWizard(null)}>Montar meu treino</button>
    </div>
  `;
}

// Nível atual por padrão: a variação usada hoje nos treinos do programa.
function LevelsCard({ s, p }) {
  const eq = p.cali?.eq ?? [];
  const cur = {};
  for (const id of p.blocks.flatMap((b) => b.workoutIds)) {
    const w = s.workouts.find((x) => x.id === id);
    for (const e of w?.exercises ?? []) {
      const f = familyOf(e.exId);
      if (!f) continue;
      const steps = ladderSteps(f, eq);
      if (!cur[f] || steps.indexOf(e.exId) > steps.indexOf(cur[f])) cur[f] = e.exId;
    }
  }
  const fams = Object.keys(FAM).filter((f) => cur[f]);
  if (!fams.length) return null;
  return html`
    <section class="tr-sec">
      <div class="tr-sec-head"><h3>Seu nível</h3><span class="tr-row-s">${eqText(eq)}</span></div>
      <div class="cl-levels">
        ${fams.map((f) => {
          const steps = ladderSteps(f, eq);
          const i = steps.indexOf(cur[f]);
          return html`
            <div class="cl-level" key=${f}>
              <span class="grow"><small>${FAM[f][0]}</small><b>${VAR[cur[f]].name}</b></span>
              <span class="cl-ladder" title=${`Degrau ${i + 1} de ${steps.length}`}>${steps.map((_, k) => html`<i class=${k < i ? 'done' : k === i ? 'cur' : ''}></i>`)}</span>
            </div>`;
        })}
      </div>
    </section>
  `;
}

// --- Assistente -----------------------------------------------------------------------------

export function openWizard(prev) {
  openModal((close) => html`<${Wizard} prev=${prev} close=${close} />`);
}

const STEPS = ['eq', 'goal', 'test', 'preview'];

function Wizard({ prev, close }) {
  const s = getState();
  const [step, setStep] = useState('eq');
  const [cfg, setCfg] = useState(() => ({
    eq: prev?.eq ?? ['moveis'], goal: prev?.goal ?? 'hipertrofia', days: prev?.days ?? 3, minutes: prev?.minutes ?? 30,
    bw: latestWeight(s) ?? prev?.bw ?? null,
  }));
  const [tests, setTests] = useState({}); // fam → [{id, value}]
  const [levels, setLevels] = useState({}); // fam → exId
  const set = (k, v) => setCfg((c) => ({ ...c, [k]: v }));
  const fams = families(cfg.eq);
  const i = STEPS.indexOf(step);
  const back = () => (i > 0 ? setStep(STEPS[i - 1]) : close());

  const create = async () => {
    const old = currentCali(getState());
    if (old && !(await confirmDialog('Substituir o programa de calistenia atual? Os treinos antigos vão para o arquivo e o histórico continua salvo.', { ok: 'Substituir' }))) return;
    const t = buildCaliTemplate({ ...cfg, levels });
    let newId = null;
    update((st) => {
      for (const p of caliPrograms(st)) {
        if (p.status === 'done') continue;
        p.status = 'done';
        if (st.activeProgramId === p.id) st.activeProgramId = null;
        for (const id of p.blocks.flatMap((b) => b.workoutIds)) {
          const w = st.workouts.find((x) => x.id === id);
          if (w) w.folderId = ARCHIVE;
        }
      }
      const made = instantiateProgram('calistenia', uid, t);
      made.folder.kind = 'cali';
      for (const w of made.workouts) w.kind = 'cali';
      Object.assign(made.program, { kind: 'cali', cali: { ...cfg, levels, tests, createdAt: Date.now() } });
      (st.workoutFolders ??= []).push(made.folder);
      st.workouts.push(...made.workouts);
      (st.programs ??= []).push(made.program);
      newId = made.program.id;
    });
    followProgram(newId);
    close();
    toast('Programa de calistenia pronto! 🤸');
  };

  const title = { eq: 'O que você tem em casa?', goal: 'Objetivo e rotina', test: 'Teste de nível', preview: 'Seu programa' }[step];
  return html`
    <${Sheet} title=${title} onClose=${close} full sub=${`Passo ${i + 1} de ${STEPS.length}`}>
      <div class="cl-wiz">
        <div class="cl-steps">${STEPS.map((k, j) => html`<i class=${j <= i ? 'on' : ''}></i>`)}</div>
        ${step === 'eq' && html`<${EqStep} cfg=${cfg} set=${set} next=${() => setStep('goal')} />`}
        ${step === 'goal' && html`<${GoalStep} cfg=${cfg} set=${set} back=${back} next=${() => setStep('test')} />`}
        ${step === 'test' && html`<${TestStep} cfg=${cfg} fams=${fams} tests=${tests} setTests=${setTests} back=${back}
          done=${(t) => { setLevels(Object.fromEntries(fams.map((f) => [f, chooseLevel(f, cfg.eq, cfg.goal, t[f] ?? [])]))); setStep('preview'); }} />`}
        ${step === 'preview' && html`<${Preview} cfg=${cfg} fams=${fams} levels=${levels} setLevels=${setLevels} back=${() => { setTests({}); setStep('test'); }} create=${create} />`}
      </div>
    <//>
  `;
}

function EqStep({ cfg, set, next }) {
  const toggle = (k) => set('eq', cfg.eq.includes(k) ? cfg.eq.filter((x) => x !== k) : [...cfg.eq, k]);
  return html`
    <p class="cl-lead">Marque tudo o que dá para usar. Chão e peso do corpo já contam — <b>barra fixa é opcional</b>.</p>
    <div class="cl-eq">
      ${EQUIPMENT.map(([k, name, hint]) => html`
        <button key=${k} class=${`cl-opt ${cfg.eq.includes(k) ? 'on' : ''}`} aria-pressed=${cfg.eq.includes(k)} onClick=${() => toggle(k)}>
          <span class="cl-box">${cfg.eq.includes(k) && html`<${Icon} name="check" size="14" />`}</span>
          <span class="grow"><b>${name}</b><small>${hint}</small></span>
        </button>`)}
    </div>
    ${!cfg.eq.includes('barra') && html`<p class="cl-note">Sem barra fixa: as puxadas viram remadas (mesa, toalha na porta, mochila) e os exercícios de barra saem do teste.</p>`}
    <button class="btn primary block" onClick=${next}>Continuar</button>
  `;
}

function GoalStep({ cfg, set, back, next }) {
  return html`
    <div class="cl-goals">
      ${Object.entries(CALI_GOALS).map(([k, g]) => html`
        <button key=${k} class=${`cl-opt ${cfg.goal === k ? 'on' : ''}`} aria-pressed=${cfg.goal === k} onClick=${() => set('goal', k)}>
          <span class="cl-radio"></span>
          <span class="grow"><b>${g.label}</b><small>${g.hint} · ${g.reps[0]}–${g.reps[1]} reps · ${g.rest} s de descanso</small></span>
        </button>`)}
    </div>
    <div class="cl-field"><span>Dias por semana</span><${Seg} value=${cfg.days} onChange=${(v) => set('days', v)} options=${[[2, '2'], [3, '3'], [4, '4']]} /></div>
    <p class="tr-row-s">${cfg.days === 4 ? 'Superior / inferior alternados.' : `Corpo todo, ${cfg.days} treinos diferentes.`}</p>
    <div class="cl-field"><span>Tempo por treino</span><${Seg} value=${cfg.minutes} onChange=${(v) => set('minutes', v)} options=${[[20, '20 min'], [30, '30 min'], [45, '45 min'], [60, '60 min']]} /></div>
    <div class="cl-field"><span>Peso corporal</span><div class="cl-bw"><${NumInput} value=${cfg.bw} onInput=${(v) => set('bw', v)} unit="kg" step="0.1" /></div></div>
    <p class="tr-row-s">Usado para estimar quanto cada variação pesa (ex.: flexão ≈ 64% do corpo).</p>
    <div class="cl-nav"><button class="btn" onClick=${back}>Voltar</button><button class="btn primary grow" onClick=${next}>Começar o teste</button></div>
  `;
}

function TestStep({ cfg, fams, tests, setTests, back, done }) {
  const [fi, setFi] = useState(() => Math.max(0, fams.findIndex((f) => !tests[f])));
  const [val, setVal] = useState(null);
  const fam = fams[fi];
  const results = tests[fam] ?? [];
  const cur = testNext(fam, cfg.eq, cfg.goal, results);
  const v = VAR[cur];
  const th = cur ? thresholds(cfg.goal, cur) : null;

  const advanceFam = (all) => {
    setVal(null);
    if (fi + 1 < fams.length) setFi(fi + 1);
    else done(all);
  };
  const record = (value) => {
    const r = [...results, { id: cur, value: Number(value) || 0 }];
    const all = { ...tests, [fam]: r };
    setTests(all);
    setVal(null);
    if (!testNext(fam, cfg.eq, cfg.goal, r)) advanceFam(all);
  };
  const skip = () => { const all = { ...tests, [fam]: results }; setTests(all); advanceFam(all); };
  const prevFam = () => { setVal(null); if (fi > 0) setFi(fi - 1); else back(); };

  if (!fam || !cur) return html`<button class="btn primary block" onClick=${() => done(tests)}>Ver resultado</button>`;
  const load = approxLoad(cur, cfg.bw);
  return html`
    <div class="cl-test">
      <div class="cl-test-head">
        <small>${fi + 1} de ${fams.length} · ${FAM[fam][0]}</small>
        <h3>${v.name}</h3>
        <p>${v.cue}${load ? html` <span class="muted">≈ ${load} kg</span>` : ''}</p>
      </div>
      <div class="cl-test-do">
        <span><b>${v.iso ? 'Segure o máximo de segundos' : 'Faça o máximo de reps'}</b> com técnica limpa, sem roubar. ${/arqueiro|unilateral|bulgaro|skater|pistol|afundo|um-braco/.test(cur) ? 'Conte só um lado (o mais fraco).' : ''}</span>
        <span class="tr-row-s">${th.unit === 's' ? `${th.pass}+ s` : `${th.pass}+ reps`} → testa uma mais difícil · menos de ${th.accept}${th.unit === 's' ? ' s' : ''} → testa uma mais fácil.</span>
      </div>
      <div class="cl-test-in">
        <${NumInput} value=${val} onInput=${setVal} unit=${v.iso ? 's' : 'reps'} step="1" autofocus onKeyDown=${(e) => e.key === 'Enter' && val != null && record(val)} />
        <button class="btn primary" disabled=${val == null || val === ''} onClick=${() => record(val)}>OK</button>
      </div>
      <button class="btn ghost sm" onClick=${() => record(0)}>Não consigo nenhuma</button>
      ${results.length > 0 && html`
        <div class="cl-done">${results.map((r) => html`<span key=${r.id}>${VAR[r.id].name}: <b>${r.value}${VAR[r.id].iso ? ' s' : ''}</b></span>`)}</div>`}
      <p class="cl-note">Descanse 2–3 min entre um teste e outro. Pode testar em dias diferentes: o que você pular começa um degrau abaixo da referência.</p>
      <div class="cl-nav"><button class="btn" onClick=${prevFam}>Voltar</button><button class="btn ghost grow" onClick=${skip}>Pular este padrão</button></div>
    </div>
  `;
}

function Preview({ cfg, fams, levels, setLevels, back, create }) {
  const t = buildCaliTemplate({ ...cfg, levels });
  const g = CALI_GOALS[cfg.goal];
  const shift = (f, d) => {
    const steps = ladderSteps(f, cfg.eq);
    const k = Math.min(steps.length - 1, Math.max(0, steps.indexOf(levels[f]) + d));
    setLevels({ ...levels, [f]: steps[k] });
  };
  return html`
    <p class="cl-lead">Nível por padrão de movimento. Ajuste com ‹ › se achar fácil ou difícil demais.</p>
    <div class="cl-levels">
      ${fams.map((f) => {
        const steps = ladderSteps(f, cfg.eq);
        const k = steps.indexOf(levels[f]);
        const load = approxLoad(levels[f], cfg.bw);
        return html`
          <div class="cl-level" key=${f}>
            <button class="cl-arrow" aria-label="Mais fácil" disabled=${k <= 0} onClick=${() => shift(f, -1)}>‹</button>
            <span class="grow"><small>${FAM[f][0]}${load ? ` · ≈ ${load} kg` : ''}</small><b>${VAR[levels[f]]?.name ?? '—'}</b>
              <span class="cl-ladder">${steps.map((_, j) => html`<i class=${j < k ? 'done' : j === k ? 'cur' : ''}></i>`)}</span></span>
            <button class="cl-arrow" aria-label="Mais difícil" disabled=${k >= steps.length - 1} onClick=${() => shift(f, 1)}>›</button>
          </div>`;
      })}
    </div>
    <section class="tr-sec">
      <div class="tr-sec-head"><h3>${t.blocks[0].workouts.length} treinos · ~${cfg.minutes} min · ${g.label}</h3></div>
      ${t.blocks[0].workouts.map((w) => html`
        <div class="cl-pw" key=${w.name}>
          <b>${w.name}</b>
          ${w.exercises.map((e) => html`
            <div class="cl-pe" key=${e.exId}>
              ${e.superset ? html`<span class="cl-ss">${e.superset}</span>` : html`<span class="cl-ss none"></span>`}
              <span class="grow">${VAR[e.exId].name}${e.optional ? html` <span class="muted">(opcional)</span>` : ''}</span>
              <span class="muted">${e.sets} × ${e.reps}</span>
            </div>`)}
        </div>`)}
    </section>
    <p class="cl-note">${t.rules[1]}</p>
    <div class="cl-nav"><button class="btn" onClick=${back}>Refazer teste</button><button class="btn primary grow" onClick=${create}>Criar e seguir</button></div>
  `;
}

