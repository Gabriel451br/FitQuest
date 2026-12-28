// Sessão de musculação no estilo Strong/Hevy: barra de tempo/descanso, cabeçalho curto e,
// por exercício, uma tabela Série · Anterior · Kg · Reps (· RPE) · ✓. Ações secundárias
// ficam no menu ⋯ do exercício. A lógica de periodização (prescrição, sugestão de carga,
// deload) vem de actions.js / programs.js / periodization.js e não muda aqui.
import { html, useState, useEffect, useMemo } from '../lib.js';
import { update, getState, useStore, exerciseById, intensityFor } from '../store.js';
import { TECHNIQUES } from '../data/gendb.js';
import { lastPerformance, bestE1rm, computePRs, sessionPrFlags, sessionStats, suggestNext, SET_KINDS, setKind, isWarmup, oneRmRef } from '../training.js';
import { pctOf1rm, loadForPct } from '../calc.js';
import { Icon, openModal, Sheet, Field, Seg, Check, NumInput, NumField, toast, confirmDialog, useNow } from '../ui.js';
import { deleteSession, openSaveAsWorkout } from '../actions.js';
import { suggestProgression, loadStep, PROGRESSIONS, BLOCK_GOALS, weekGuide } from '../programs.js';
import { SCHEMES } from '../periodization.js';
import { MICROS } from '../macro.js';
import { LockPrompt } from './lockprompt.js';
import { pickExercise, editWorkout } from './routines.js';
import { openExercise } from './progress.js';
import '../lockscreen.js';
import { go } from '../nav.js';
import { alarm, prime, keepAwake } from '../sound.js';
import { SwipeRows } from '../swipe.js';
import { num, fmtDate } from '../util.js';

// --- Descanso (sobrevive a recarregar/fechar o app) ---------------------------------------

const REST_KEY = 'fitquest.restEnd';
let restEnd = Number(localStorage.getItem(REST_KEY)) || 0;
const restListeners = new Set();
export function startRest(sec) {
  restEnd = sec > 0 ? Date.now() + sec * 1000 : 0;
  try { localStorage.setItem(REST_KEY, String(restEnd)); } catch { /* ignore */ }
  restListeners.forEach((f) => f(restEnd));
}
const restLeft = () => Math.max(0, Math.ceil((restEnd - Date.now()) / 1000));
const mmss = (sec) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;

export function patchSession(id, fn) {
  update((s) => {
    const ses = s.sessions.find((x) => x.id === id);
    if (ses) fn(ses, s);
  });
}

export const newSet = (extra = {}) => ({ kg: null, reps: null, rpe: null, pct: null, done: false, kind: 'work', ...extra });

// Remove a série j e oferece desfazer (é fácil arrastar sem querer).
function removeSet(sesId, idx, j) {
  const ex = getState().sessions.find((x) => x.id === sesId)?.exercises[idx];
  const gone = ex?.sets[j];
  if (!gone) return;
  patchSession(sesId, (x) => x.exercises[idx].sets.splice(j, 1));
  toast('Série removida', '', {
    label: 'Desfazer',
    run: () => patchSession(sesId, (x) => {
      const e = x.exercises[idx];
      if (e?.exId === ex.exId) e.sets.splice(j, 0, structuredClone(gone));
    }),
  });
}

// Repete a série j logo abaixo dela, com os mesmos valores e ainda por fazer.
function repeatSet(sesId, idx, j) {
  patchSession(sesId, (x) => {
    const sets = x.exercises[idx].sets;
    sets.splice(j + 1, 0, { ...structuredClone(sets[j]), done: false, auto: { kg: true, reps: true, rpe: true, pct: true } });
  });
}

const SWIPE_KEY = 'fitquest.swipeTip';
const swipeKnown = () => { try { return !!localStorage.getItem(SWIPE_KEY); } catch { return false; } };
const learnSwipe = () => { try { localStorage.setItem(SWIPE_KEY, '1'); } catch { /* ignore */ } };

// Diretriz da semana do programa para a sessão (RPE alvo, deload, texto).
export function sessionGuide(s, ses) {
  if (!ses.programId) return null;
  const p = (s.programs ?? []).find((x) => x.id === ses.programId);
  const b = p?.blocks.find((x) => x.id === ses.blockId);
  return b ? { ...weekGuide(b, ses.week ?? 1), block: b, program: p } : null;
}

// --- Barra superior ------------------------------------------------------------------------

function WorkoutBar({ ses, onFinish }) {
  const [end, setEnd] = useState(restEnd);
  const now = useNow(250);
  useEffect(() => {
    restListeners.add(setEnd);
    return () => restListeners.delete(setEnd);
  }, []);
  const left = end ? Math.max(0, Math.ceil((end - now) / 1000)) : 0;
  useEffect(() => {
    if (end && left === 0) {
      alarm();
      startRest(0);
    }
  }, [left === 0]);
  const elapsed = Math.max(0, Math.floor((now - ses.startedAt) / 1000));
  return html`
    <div class="tw-bar" role="timer">
      <button class="tw-bar-back" onClick=${() => go('treino')} aria-label="Voltar"><${Icon} name="back" /></button>
      <div class="tw-bar-time"><small>Treino</small><b>${mmss(elapsed)}</b></div>
      <button class="btn primary sm" onClick=${onFinish}>Finalizar</button>
    </div>
    ${left > 0 && html`
      <div class="tw-rest" role="timer" aria-label="Descanso">
        <div class="tw-rest-t"><small>Descanso</small><b>${mmss(left)}</b></div>
        <button onClick=${() => { prime(); startRest(Math.max(1, restLeft() - 15)); }}>−15</button>
        <button onClick=${() => { prime(); startRest(restLeft() + 15); }}>+15</button>
        <button class="skip" onClick=${() => startRest(0)}>Pular</button>
      </div>`}
  `;
}

// --- Sessão --------------------------------------------------------------------------------

export function SessionView({ s, ses }) {
  const editing = !!ses.finishedAt;
  useEffect(() => {
    if (editing) return undefined;
    keepAwake(true); // tela ligada: sem isso o iPhone congela o app e o alarme não toca
    return () => keepAwake(false);
  }, [editing]);
  const st = sessionStats(s, ses);
  const guide = sessionGuide(s, ses);
  const prFlags = sessionPrFlags(s, ses);
  const routine = ses.workoutId && s.workouts.find((w) => w.id === ses.workoutId);
  const cut = ses.exercises.filter((e) => e.optional && !e.sets.some((x) => x.done));

  const finish = async () => {
    const pending = ses.exercises.some((e) => e.sets.some((x) => !x.done && (x.kg || x.reps)));
    if (!st.sets) return toast('Marque ao menos uma série como feita ✓');
    if (pending && !(await confirmDialog('Há séries preenchidas e não marcadas. Finalizar mesmo assim?', { ok: 'Finalizar', danger: false }))) return;
    startRest(0);
    patchSession(ses.id, (x, root) => {
      x.finishedAt = Date.now();
      x.exercises.forEach((e) => (e.sets = e.sets.filter((y) => y.done)));
      x.exercises = x.exercises.filter((e) => e.sets.length);
      root.activeSessionId = null;
    });
    const after = getState();
    const prs = computePRs(after).filter((p) => p.sessionId === ses.id);
    openModal((close) => html`<${SessionSummary} s=${after} ses=${after.sessions.find((x) => x.id === ses.id)} prs=${prs} close=${() => { close(); go('treino'); }} />`);
  };

  const discard = async () => {
    if (editing) {
      if (await deleteSession(ses.id)) go('treino/historico');
      return;
    }
    if (!(await confirmDialog('Descartar este treino? Nada será salvo.', { ok: 'Descartar' }))) return;
    startRest(0);
    update((root) => {
      root.sessions = root.sessions.filter((x) => x.id !== ses.id);
      if (root.activeSessionId === ses.id) root.activeSessionId = null;
    });
    go('treino');
  };

  const shorten = async () => {
    if (!(await confirmDialog(`Versão curta: tirar ${cut.length} exercício(s) opcional(is) ainda não feito(s)?${ses.short ? `\n\n${ses.short}` : ''}`, { ok: 'Encurtar', danger: false }))) return;
    patchSession(ses.id, (x) => { x.exercises = x.exercises.filter((e) => !(e.optional && !e.sets.some((y) => y.done))); x.shortened = true; });
    toast('Treino encurtado');
  };

  const listSheet = (title, items) => openModal((close) => html`<${Sheet} title=${title} onClose=${close}><ul class="tw-bullets">${items.map((w) => html`<li>${w}</li>`)}</ul><//>`);

  return html`
    <div class="tw">
      ${!editing && html`<${WorkoutBar} ses=${ses} onFinish=${finish} />`}

      <header class="tw-head">
        ${editing && html`<button class="tw-link" onClick=${() => go('treino/historico')}>← Histórico</button>`}
        <h2 class="tw-title"><button onClick=${() => openRename(ses)} aria-label="Renomear treino">${ses.name}</button></h2>
        ${guide && html`
          <button class="tw-meta" onClick=${() => openGuide(guide, ses)}>
            ${guide.program.name.split(' — ')[0]} · ${guide.block.name.split(' — ')[0]} · Semana ${ses.week}/${guide.block.weeks}
            ${ses.deload ? html` · <b class="tw-deload">Deload</b>` : guide.test ? html` · <b>Teste</b>` : guide.rpe ? ` · RPE ${guide.rpe}` : ''}
            <${Icon} name="chev" size="14" />
          </button>`}
        ${ses.macro && MICROS[ses.macro.micro] && html`
          <div class="tw-meta static tw-macro">
            <i style=${`background:${MICROS[ses.macro.micro].color}`}></i>Periodização · ${ses.macro.code} · <b>${MICROS[ses.macro.micro].label}</b> · sem. ${ses.macro.week}/${ses.macro.total}${MICROS[ses.macro.micro].shock ? ' · +1 série nos principais' : MICROS[ses.macro.micro].taper ? ' · menos séries, mesma carga' : ''}
          </div>`}
        ${editing && html`<div class="tw-meta static">${fmtDate(ses.date, { year: true })} · ${st.sets} séries · ${num(st.volume)} kg${st.minutes ? ` · ${st.minutes} min` : ''}</div>`}
        <div class="tw-chips">
          ${!editing && ses.warmup?.length > 0 && html`<button class="tw-chip" onClick=${() => listSheet('Aquecimento', ses.warmup)}>Aquecimento</button>`}
          ${!editing && cut.length > 0 && html`<button class="tw-chip" onClick=${shorten}>Versão curta</button>`}
          ${ses.finisher?.length > 0 && html`<button class="tw-chip" onClick=${() => listSheet('Cardio / finalização', ses.finisher)}>Cardio final</button>`}
          ${!editing && routine && html`<button class="tw-chip" onClick=${() => editWorkout(s, routine)}>Editar rotina</button>`}
          ${!routine && ses.exercises.length > 0 && html`<button class="tw-chip" onClick=${() => openSaveAsWorkout(ses)}>Salvar como rotina</button>`}
        </div>
        ${editing && html`<input class="input tw-date" type="date" value=${ses.date} onChange=${(e) => e.target.value && patchSession(ses.id, (x) => (x.date = e.target.value))} aria-label="Data" />`}
      </header>

      ${!editing && html`<${LockPrompt} s=${s} />`}

      <div class="tw-list">
        ${ses.exercises.map((ex, i) => html`
          ${ex.section && ex.section !== ses.exercises[i - 1]?.section && html`<div class="tw-sec" key=${'h' + i}>${ex.section}</div>`}
          <${ExerciseCard} key=${ex.exId + i} s=${s} ses=${ses} ex=${ex} idx=${i} guide=${guide} prs=${prFlags[i]} />`)}
      </div>

      <button class="tw-add" onClick=${() => pickExercise((exId) => patchSession(ses.id, (x) => x.exercises.push({ exId, target: '8-12', rest: 90, sets: [0, 1, 2].map(() => newSet()) })))}>
        <${Icon} name="plus" size="18" />Adicionar exercício
      </button>

      <textarea class="input tw-note" rows="2" placeholder="Observações do treino (energia, sono, dor…) — aparecem no próximo deste treino" value=${ses.note ?? ''} onInput=${(e) => patchSession(ses.id, (x) => (x.note = e.target.value))}></textarea>

      <div class="tw-end">
        ${editing
          ? html`<button class="btn primary block" onClick=${() => go('treino/historico')}>Pronto</button>`
          : html`<button class="btn primary block" onClick=${finish}><${Icon} name="check" />Finalizar treino</button>`}
        <button class="btn ghost block tw-danger" onClick=${discard}>${editing ? 'Excluir do histórico' : 'Descartar treino'}</button>
      </div>
    </div>
  `;
}

function openRename(ses) {
  openModal((close) => html`<${Rename} ses=${ses} close=${close} />`);
}
function Rename({ ses, close }) {
  const [v, setV] = useState(ses.name);
  const save = () => { if (v.trim()) patchSession(ses.id, (x) => (x.name = v.trim())); close(); };
  return html`
    <${Sheet} title="Nome do treino" onClose=${close} footer=${html`<button class="btn primary block" onClick=${save}>Salvar</button>`}>
      <input class="input" autofocus value=${v} onInput=${(e) => setV(e.target.value)} onKeyDown=${(e) => e.key === 'Enter' && save()} />
    <//>
  `;
}

function openGuide(g, ses) {
  openModal((close) => html`
    <${Sheet} title=${`${g.block.name.split(' — ')[0]} · Semana ${ses.week}/${g.block.weeks}`} onClose=${close}>
      <p class="small muted">${g.program.name} · ${BLOCK_GOALS[g.block.goal] ?? ''}${g.rpe ? ` · RPE alvo ${g.rpe}` : ''}</p>
      ${g.text && html`<p>${g.text}</p>`}
      ${ses.deload && html`<p class="small"><b>Deload aplicado:</b> séries e cargas já reduzidas nesta sessão.</p>`}
      ${g.block.objective && html`<p class="small muted">${g.block.objective}</p>`}
    <//>
  `);
}

// --- Exercício -----------------------------------------------------------------------------

const KIND_CLASS = { warmup: 'k-w', feeder: 'k-w', top: 'k-t', backoff: 'k-b', amrap: 'k-a', failure: 'k-f', drop: 'k-d', restpause: 'k-rp', cluster: 'k-c', speed: 'k-sp', myo: 'k-rp', negative: 'k-b' };

function ExerciseCard({ s, ses, ex, idx, guide, prs }) {
  const def = exerciseById(s, ex.exId);
  const editing = !!ses.finishedAt;
  const last = useMemo(() => lastPerformance(s, ex.exId, ses.id), [s.sessions, ex.exId]);
  const ref = oneRmRef(s, ex.exId);
  const step = loadStep(s, ex.exId);
  const rpeT = ex.targetRpe ?? (guide?.rpe ? Number(String(guide.rpe).split('-').pop()) : null);
  const sug0 = ex.rx && ref > 0 ? null : ex.prog ? suggestProgression(ex.prog, last, ex.target, { step, targetRpe: rpeT, next: ex.next, bw: [...s.weights].pop()?.kg }) : suggestNext(last, ex.target);
  const fine = step >= 5 ? 2.5 : 1;
  const dl = (kg) => Math.round((kg * 0.9) / fine) * fine;
  const sug = ses.deload && sug0 && last ? { ...sug0, kg: dl(last.topKg), backoffKg: sug0.backoffKg ? dl(sug0.backoffKg) : null, text: `Deload: ~${dl(last.topKg)} kg (−10%), longe da falha` } : sug0;
  const mode = intensityFor(s, ex.exId);
  const [cueOpen, setCueOpen] = useState(false);

  const patchEx = (fn) => patchSession(ses.id, (x) => fn(x.exercises[idx]));

  // Edita um campo e propaga para as séries seguintes não feitas que estejam vazias ou
  // auto-preenchidas (valor digitado à mão nunca é sobrescrito).
  const patchSet = (j, k, v) => patchEx((e) => {
    const apply = (set, auto) => {
      const kgManual = set.kg != null && set.auto?.kg === false;
      set[k] = v;
      set.auto = { ...(set.auto || {}), [k]: auto };
      if (k === 'pct' && v && ref && (!auto || !kgManual)) {
        set.kg = loadForPct(v, ref);
        set.auto.kg = auto;
      }
    };
    apply(e.sets[j], false);
    const warm = isWarmup(e.sets[j]);
    for (let i = j + 1; i < e.sets.length; i++) {
      const t = e.sets[i];
      if (t.done || isWarmup(t) !== warm) continue;
      if (t[k] == null || t.auto?.[k]) apply(t, true);
    }
  });

  const toggleDone = (j) => {
    const set = ex.sets[j];
    const workIdx = ex.sets.slice(0, j).filter((x) => !isWarmup(x)).length;
    const prev = isWarmup(set) ? null : last?.sets[workIdx] ?? last?.sets[last.sets.length - 1];
    patchEx((e) => {
      const st = e.sets[j];
      if (!st.done) {
        if (st.kg == null && sug && ex.prog && !isWarmup(st)) st.kg = setKind(st) === 'backoff' && sug.backoffKg ? sug.backoffKg : sug.kg;
        if (st.kg == null && prev) st.kg = Number(prev.kg);
        // reps fixas ("5") entram sozinhas; faixa, AMRAP e falha são digitadas
        if (st.reps == null && /^\d+$/.test(String(st.tReps ?? ''))) st.reps = Number(st.tReps);
        if (st.reps == null && prev && !st.tReps) st.reps = Number(prev.reps);
        if (st.kg == null && sug && !isWarmup(st)) st.kg = sug.kg;
        st.auto = {};
      }
      st.done = !st.done;
    });
    if (!set.done && !editing) {
      prime(); // libera o áudio no próprio toque (exigência do iPhone)
      startRest(isWarmup(set) ? Math.min(60, ex.rest ?? 90) : ex.rest ?? 90);
    }
  };

  const guideLine = ex.rx || sug?.text || (ex.target ? `${ex.sets.filter((x) => !isWarmup(x)).length} × ${ex.target}${ex.targetRpe ? ` @RPE ${ex.targetRpe}` : ''}` : '');
  const cue = ex.cue || '';
  let workN = 0;
  return html`
    <div class=${`tw-ex ${ex.superset ? 'ss' : ''}`}>
      <div class="tw-ex-head">
        <button class="tw-ex-name" onClick=${() => openExercise(ex.exId)}>
          ${(ex.superset || ex.optional || ex.tech) && html`<small>${[ex.superset && 'Superset', ex.optional && 'Opcional', TECHNIQUES[ex.tech]?.label].filter(Boolean).join(' · ')}</small>`}
          <span>${def.name}</span>
        </button>
        <button class="tw-icon" aria-label="Opções do exercício" onClick=${() => exerciseMenu(s, ses, idx, def)}><${Icon} name="dots" /></button>
      </div>
      ${guideLine && html`
        <div class="tw-ex-rx">
          ${ex.rx && html`<b>${SCHEMES[ex.prog]?.short ?? '%RM'}</b>`}${guideLine}${ex.rx && !(ref > 0) ? html` <span class="muted">· defina o 1RM em ⋯</span>` : ''}
        </div>`}
      ${(cue || ex.note) && html`
        <button class=${`tw-ex-cue ${cueOpen ? 'open' : ''}`} onClick=${() => setCueOpen(!cueOpen)}>
          ${ex.note ? html`<b>Obs:</b> ${ex.note}${cue ? ' · ' : ''}` : ''}${cue}
        </button>`}
      <${SwipeRows} left="Remover" right="+ Série"
        onLeft=${(j) => { learnSwipe(); removeSet(ses.id, idx, j); }}
        onRight=${(j) => { learnSwipe(); repeatSet(ses.id, idx, j); }}>
      <table class="tw-sets">
        <thead><tr>
          <th>Série</th><th class="prev">Anterior</th><th>${ex.prog === 'cali' ? '+Kg' : 'Kg'}</th><th>${/\ds$/.test(String(ex.target ?? '')) ? 'Seg' : 'Reps'}</th>
          ${mode === 'rpe' && html`<th>RPE</th>`}
          ${mode === 'pct' && html`<th>%</th>`}
          <th></th>
        </tr></thead>
        <tbody>
          ${ex.sets.map((st, j) => {
            const kind = setKind(st);
            const warm = isWarmup(st);
            if (!warm) workN++;
            const prev = warm ? null : last?.sets[workN - 1];
            const isPr = !!prs?.[j];
            const a = st.auto || {};
            return html`
              <tr class=${`${st.done ? 'done' : ''} ${warm ? 'warm' : ''}`} key=${j} data-row=${j}>
                <td><button class=${`tw-setn ${KIND_CLASS[kind] ?? ''}`} title=${SET_KINDS[kind].label} onClick=${() => openSetKind(ses, idx, j, st)}>${SET_KINDS[kind].short || workN}</button></td>
                <td class="prev">${isPr ? html`<span class="tw-pr">PR</span>` : prev ? `${num(prev.kg, 1)}×${prev.reps}` : '—'}</td>
                <td><${NumField} class=${`tw-in ${a.kg ? 'auto' : ''}`} placeholder=${prev ? num(prev.kg, 1) : (!warm && sug?.kg) || ''} value=${st.kg} onValue=${(v) => patchSet(j, 'kg', v)} aria-label="Carga" /></td>
                <td><${NumField} class=${`tw-in ${a.reps ? 'auto' : ''}`} decimals=${false} placeholder=${st.tReps ?? prev?.reps ?? ''} value=${st.reps} onValue=${(v) => patchSet(j, 'reps', v)} aria-label="Repetições" /></td>
                ${mode === 'rpe' && html`<td><${NumField} class=${`tw-in sm ${a.rpe ? 'auto' : ''}`} placeholder=${st.tRpe ?? ex.targetRpe ?? ''} value=${st.rpe} onValue=${(v) => patchSet(j, 'rpe', v)} aria-label="RPE" /></td>`}
                ${mode === 'pct' && html`<td><${NumField} class=${`tw-in sm ${a.pct ? 'auto' : ''}`} decimals=${false} placeholder=${st.kg && ref ? pctOf1rm(st.kg, ref) : ex.targetPct ?? ''} value=${st.pct} onValue=${(v) => patchSet(j, 'pct', v)} aria-label="% do 1RM" /></td>`}
                <td><button class=${`tw-check ${st.done ? 'on' : ''}`} onClick=${() => toggleDone(j)} aria-label="Série feita"><${Icon} name="check" /></button></td>
              </tr>
            `;
          })}
        </tbody>
      </table>
      <//>
      ${idx === 0 && ex.sets.length > 0 && !swipeKnown() && html`<p class="tw-tip">Arraste a série: ← remove · adiciona →</p>`}
      <div class="tw-setbtns">
      <button class="tw-addset" disabled=${!ex.sets.length} onClick=${() => removeSet(ses.id, idx, ex.sets.length - 1)} aria-label="Remover a última série"><b aria-hidden="true">−</b>Série</button>
      <button class="tw-addset" onClick=${() => patchEx((e) => {
        const l = [...e.sets].reverse().find((y) => !isWarmup(y)) ?? e.sets[e.sets.length - 1];
        e.sets.push(newSet({ kg: l?.kg ?? null, reps: l?.reps ?? null, rpe: l?.rpe ?? null, pct: l?.pct ?? null, auto: { kg: true, reps: true, rpe: true, pct: true } }));
      })}><${Icon} name="plus" size="16" />Série</button>
      </div>
    </div>
  `;
}

function openSetKind(ses, idx, j, st) {
  openModal((close) => html`
    <${Sheet} title=${`Série ${j + 1}`} onClose=${close}>
      <div class="list">
        ${Object.entries(SET_KINDS).map(([k, v]) => html`
          <button class=${`li btnlike ${setKind(st) === k ? 'done' : ''}`} onClick=${() => {
            patchSession(ses.id, (x) => { const set = x.exercises[idx].sets[j]; set.kind = k; delete set.warmup; });
            close();
          }}>
            <span class=${`tw-setn static ${KIND_CLASS[k] ?? ''}`}>${v.short || '1'}</span>
            <div class="grow"><div class="t">${v.label}</div><div class="s">${v.hint}</div></div>
            ${setKind(st) === k && html`<${Icon} name="check" />`}
          </button>
        `)}
        <button class="li btnlike" onClick=${() => { removeSet(ses.id, idx, j); close(); }}>
          <${Icon} name="trash" /><span class="t danger">Remover esta série</span>
        </button>
      </div>
    <//>
  `);
}

function exerciseMenu(s, ses, idx, def) {
  const ex = ses.exercises[idx];
  const act = (fn) => (close) => () => { fn(); close(); };
  const items = [
    ['target', 'Meta, descanso e 1RM', (close) => () => { close(); openTargetEditor(ses, idx); }],
    ['edit', ex.note ? 'Editar observação' : 'Adicionar observação', (close) => () => { close(); openNoteEditor(ses, idx); }],
    ['flame', 'Adicionar série de aquecimento', act(() => patchSession(ses.id, (x) => {
      const e = x.exercises[idx];
      const at = e.sets.findIndex((y) => !isWarmup(y));
      e.sets.splice(at < 0 ? e.sets.length : at, 0, newSet({ kind: 'warmup' }));
    }))],
    ['chart', 'Histórico e progresso', (close) => () => { close(); openExercise(ex.exId); }],
    ['swap', 'Trocar exercício', (close) => () => { close(); pickExercise((id) => patchSession(ses.id, (x) => (x.exercises[idx].exId = id))); }],
    ['up', 'Mover para cima', act(() => patchSession(ses.id, (x) => idx > 0 && x.exercises.splice(idx - 1, 0, x.exercises.splice(idx, 1)[0])))],
    ['down', 'Mover para baixo', act(() => patchSession(ses.id, (x) => idx < x.exercises.length - 1 && x.exercises.splice(idx + 1, 0, x.exercises.splice(idx, 1)[0])))],
  ];
  openModal((close) => html`
    <${Sheet} title=${def.name} onClose=${close}>
      <div class="list">
        ${items.map(([ic, label, fn]) => html`<button class="li btnlike" onClick=${fn(close)}><${Icon} name=${ic} /><span class="t">${label}</span></button>`)}
        <button class="li btnlike" onClick=${act(() => patchSession(ses.id, (x) => x.exercises.splice(idx, 1)))(close)}><${Icon} name="trash" /><span class="t danger">Remover do treino</span></button>
      </div>
      <p class="tiny muted">${ex.prog ? `Progressão: ${PROGRESSIONS[ex.prog]?.label ?? SCHEMES[ex.prog]?.label ?? ex.prog}. ` : ''}Descanso ${ex.rest ?? 90}s.</p>
    <//>
  `);
}

function openNoteEditor(ses, idx) {
  openModal((close) => html`<${NoteEditor} ses=${ses} idx=${idx} close=${close} />`);
}
function NoteEditor({ ses, idx, close }) {
  const [v, setV] = useState(ses.exercises[idx].note ?? '');
  const save = () => { patchSession(ses.id, (x) => (x.exercises[idx].note = v.trim())); close(); };
  return html`
    <${Sheet} title="Observação do exercício" onClose=${close} footer=${html`<button class="btn primary block" onClick=${save}>Salvar</button>`}>
      <textarea class="input" rows="3" autofocus placeholder="Ajuste do banco, pegada, dor… — fica salva para o próximo treino" value=${v} onInput=${(e) => setV(e.target.value)}></textarea>
    <//>
  `;
}

function openTargetEditor(ses, idx) {
  openModal((close) => html`<${TargetEditor} ses=${ses} idx=${idx} close=${close} />`);
}

function TargetEditor({ ses, idx, close }) {
  const s = useStore();
  const ex = ses.exercises[idx];
  const [f, setF] = useState({ target: ex.target ?? '', targetRpe: ex.targetRpe ?? null, targetPct: ex.targetPct ?? null, targetKg: ex.targetKg ?? null, rest: ex.rest ?? 90 });
  const inRoutine = ses.workoutId && s.workouts.find((w) => w.id === ses.workoutId)?.exercises.some((e) => e.exId === ex.exId);
  const [saveRoutine, setSaveRoutine] = useState(!!inRoutine);
  const set = (k) => (v) => setF((o) => ({ ...o, [k]: v }));
  const cfg = s.exerciseSettings?.[ex.exId] ?? {};
  const mode = intensityFor(s, ex.exId);
  const est = bestE1rm(s, ex.exId);
  const setCfg = (patch) => update((st) => {
    st.exerciseSettings ??= {};
    st.exerciseSettings[ex.exId] = { ...(st.exerciseSettings[ex.exId] ?? {}), ...patch };
  });
  const save = () => {
    patchSession(ses.id, (x) => Object.assign(x.exercises[idx], f));
    if (saveRoutine && inRoutine) {
      update((st) => {
        const w = st.workouts.find((y) => y.id === ses.workoutId);
        const e = w?.exercises.find((y) => y.exId === ex.exId);
        if (e) Object.assign(e, { reps: f.target, targetRpe: f.targetRpe, targetPct: f.targetPct, targetKg: f.targetKg, rest: f.rest });
      });
    }
    close();
  };
  return html`
    <${Sheet} title="Meta do exercício" onClose=${close} footer=${html`<button class="btn primary block" onClick=${save}>Salvar</button>`}>
      <div class="grid-2">
        <${Field} label="Repetições" hint="Ex.: 8-12, 5"><input class="input num" value=${f.target} onInput=${(e) => set('target')(e.target.value)} placeholder="8-12" /><//>
        <${Field} label="Descanso"><${NumInput} value=${f.rest} onInput=${set('rest')} unit="s" step="5" /><//>
        <${Field} label="RPE alvo"><${NumInput} value=${f.targetRpe} onInput=${set('targetRpe')} step="0.5" placeholder="—" /><//>
        <${Field} label="Carga alvo"><${NumInput} value=${f.targetKg} onInput=${set('targetKg')} unit="kg" step="0.5" /><//>
      </div>
      ${inRoutine && html`<${Check} checked=${saveRoutine} onChange=${setSaveRoutine}>Salvar também na rotina<//>`}
      <${Field} label="1RM de referência" hint=${est ? `Estimado pelo histórico: ${num(est, 1)} kg. Vazio = usa o estimado.` : 'Usado para calcular as cargas em %RM.'}>
        <${NumInput} value=${cfg.oneRm ?? null} onInput=${(v) => setCfg({ oneRm: v })} unit="kg" step="0.5" placeholder=${est ? num(est, 1) : '—'} />
      <//>
      <${Field} label="Coluna extra na tabela">
        <${Seg} value=${mode} onChange=${(v) => setCfg({ intensity: v })} options=${[['rpe', 'RPE'], ['pct', '%RM'], ['none', 'Nenhuma']]} />
      <//>
    <//>
  `;
}

function SessionSummary({ s, ses, prs, close }) {
  const st = sessionStats(s, ses);
  const saved = ses.workoutId && s.workouts.some((w) => w.id === ses.workoutId);
  return html`
    <${Sheet} title="Treino concluído" onClose=${close} footer=${html`
      ${!saved && html`<button class="btn" onClick=${() => openSaveAsWorkout(ses)}>Salvar como rotina</button>`}
      <button class="btn primary grow" onClick=${close}>Fechar</button>
    `}>
      <div class="tw-summary">
        <div><b>${st.minutes ?? '—'}</b><span>min</span></div>
        <div><b>${st.sets}</b><span>séries</span></div>
        <div><b>${num(st.volume)}</b><span>kg</span></div>
        <div><b>${prs.length}</b><span>${prs.length === 1 ? 'recorde' : 'recordes'}</span></div>
      </div>
      ${prs.length > 0 && html`
        <div class="list">
          ${prs.map((p) => html`<div class="li"><span class="tw-pr">PR</span><span class="t grow">${exerciseById(s, p.exId).name}</span><span class="mono small">${num(p.prev, 1)} → <b>${num(p.e1rm, 1)}</b> kg</span></div>`)}
        </div>`}
      ${!prs.length && html`<p class="small muted center">Sem recordes hoje. Constância é o que constrói.</p>`}
    <//>
  `;
}
