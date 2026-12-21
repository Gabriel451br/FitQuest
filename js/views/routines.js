// Rotinas (treinos salvos): lista enxuta, prévia ao tocar (iniciar / editar / mover),
// editor e seletor de exercícios. Pastas e arquivo agrupam rotinas de programas e antigas.
import { html, useState, useEffect } from '../lib.js';
import { update, getState, allExercises, exerciseById } from '../store.js';
import { MUSCLES, SPLIT_TEMPLATES } from '../data/exercises.js';
import { Icon, openModal, Sheet, Field, NumField, toast } from '../ui.js';
import { startSession, deleteWorkout, moveWorkout, ARCHIVE, createFolder, moveToFolder, deleteFolder } from '../actions.js';
import { rxShort } from './store.js';
import { newSet } from './workout.js';
import { uid, normalize } from '../util.js';

const exNames = (s, w, n = 4) => {
  const names = w.exercises.map((e) => exerciseById(s, e.exId).name.split(' (')[0]);
  return names.slice(0, n).join(', ') + (names.length > n ? ` +${names.length - n}` : '');
};

// Linha de rotina: nome + exercícios; toque abre a prévia.
export function RoutineRow({ s, w, today, next, reorder, onUp, onDown }) {
  return html`
    <div class="tr-row" key=${w.id}>
      <button class="tr-row-main" onClick=${() => openRoutine(w.id, today)}>
        <span class="tr-row-t">${w.name}${next && html`<i class="tr-dot" title="Próximo"></i>`}</span>
        <span class="tr-row-s">${exNames(s, w)}</span>
      </button>
      ${reorder
        ? html`<span class="tr-row-ord"><button class="tw-icon" onClick=${onUp} disabled=${!onUp} aria-label="Subir">↑</button><button class="tw-icon" onClick=${onDown} disabled=${!onDown} aria-label="Descer">↓</button></span>`
        : html`<button class="tw-icon tr-play" onClick=${() => startSession(w, today)} aria-label=${`Iniciar ${w.name}`}><${Icon} name="play" size="16" /></button>`}
    </div>
  `;
}

export function openRoutine(id, today) {
  openModal((close) => html`<${RoutineSheet} id=${id} today=${today} close=${close} />`);
}

function RoutineSheet({ id, today, close }) {
  const s = getState();
  const w = s.workouts.find((x) => x.id === id);
  if (!w) return null;
  const folder = w.folderId === ARCHIVE ? 'Arquivados' : (s.workoutFolders ?? []).find((f) => f.id === w.folderId)?.name;
  return html`
    <${Sheet} title=${w.name} onClose=${close} footer=${html`
      <button class="btn" onClick=${() => { close(); editWorkout(s, w); }}><${Icon} name="edit" />Editar</button>
      <button class="btn primary grow" onClick=${() => { close(); startSession(w, today); }}><${Icon} name="play" />Iniciar treino</button>
    `}>
      ${folder && html`<p class="tiny muted">📁 ${folder}</p>`}
      <div class="list">
        ${w.exercises.map((e) => html`
          <div class="li"><span class="t grow">${exerciseById(s, e.exId).name}</span><span class="mono small muted">${rxShort(e)}</span></div>`)}
      </div>
      <button class="btn ghost sm" onClick=${() => { close(); openMoveSheet(w); }}>📁 Mover, arquivar ou excluir</button>
    <//>
  `;
}

// Seção de rotinas: soltas + pastas (programas, arquivo).
export function RoutinesSection({ s, today, nextId }) {
  const [reorder, setReorder] = useState(false);
  const [open, setOpen] = useState(null);
  const [newFolder, setNewFolder] = useState(null);
  const all = s.workouts.filter((w) => (w.type ?? 'strength') === 'strength' && w.kind !== 'cali');
  const loose = all.filter((w) => !w.folderId);
  const folders = [...(s.workoutFolders ?? []).filter((f) => f.kind !== 'cali'), { id: ARCHIVE, name: 'Arquivados', archive: true }]
    .map((f) => ({ ...f, items: all.filter((w) => w.folderId === f.id) }))
    .filter((f) => !f.archive || f.items.length);
  return html`
    <section class="tr-sec">
      <div class="tr-sec-head">
        <h3>Rotinas</h3>
        <span class="row" style="gap:4px">
          ${loose.length > 1 && html`<button class="tr-link" onClick=${() => setReorder(!reorder)}>${reorder ? 'Concluir' : 'Ordenar'}</button>`}
          <button class="tr-link" onClick=${() => editWorkout(s, null)}><${Icon} name="plus" size="14" />Nova</button>
        </span>
      </div>
      ${loose.length
        ? html`<div class="tr-list">${loose.map((w, i) => html`<${RoutineRow} key=${w.id} s=${s} w=${w} today=${today} next=${w.id === nextId} reorder=${reorder}
            onUp=${i > 0 ? () => moveWorkout(w.id, -1) : null} onDown=${i < loose.length - 1 ? () => moveWorkout(w.id, 1) : null} />`)}</div>`
        : html`<p class="tr-empty">Nenhuma rotina solta. ${!all.length ? html`<button class="tr-link" onClick=${() => openTemplates()}>Usar um modelo pronto</button>` : 'As rotinas dos programas ficam nas pastas abaixo.'}</p>`}
      ${folders.map((f) => html`
        <div class="tr-folder" key=${f.id}>
          <button class="tr-folder-head" onClick=${() => setOpen(open === f.id ? null : f.id)}>
            <span>${f.archive ? '🗄️' : '📁'}</span><span class="grow">${f.name}</span><span class="mono tiny muted">${f.items.length}</span>
            <${Icon} name=${open === f.id ? 'down' : 'chev'} size="16" />
          </button>
          ${open === f.id && html`
            <div class="tr-list inset">
              ${f.items.map((w) => html`<${RoutineRow} key=${w.id} s=${s} w=${w} today=${today} next=${w.id === nextId} />`)}
              ${!f.items.length && html`<p class="tr-empty">Pasta vazia.</p>`}
              ${!f.archive && html`<button class="tr-link danger" onClick=${() => deleteFolder(f)}>Apagar pasta</button>`}
            </div>`}
        </div>`)}
      ${newFolder != null
        ? html`<div class="row"><input class="input grow" autofocus value=${newFolder} onInput=${(e) => setNewFolder(e.target.value)} placeholder="Nome da pasta" /><button class="btn dark" disabled=${!newFolder.trim()} onClick=${() => { createFolder(newFolder); setNewFolder(null); }}>Criar</button><button class="tw-icon" onClick=${() => setNewFolder(null)} aria-label="Cancelar"><${Icon} name="x" /></button></div>`
        : html`<button class="tr-link" onClick=${() => setNewFolder('')}><${Icon} name="plus" size="14" />Nova pasta</button>`}
    </section>
  `;
}

// --- Mover / arquivar ------------------------------------------------------------------

export function openMoveSheet(w) {
  openModal((close) => html`<${MoveSheet} w=${w} close=${close} />`);
}

function MoveSheet({ w, close }) {
  const s = getState();
  const [name, setName] = useState('');
  const folders = s.workoutFolders ?? [];
  const go = (fid, label) => { moveToFolder(w.id, fid); toast(label); close(); };
  return html`
    <${Sheet} title=${`Mover “${w.name}”`} onClose=${close}>
      <div class="list">
        ${w.folderId && html`<button class="li btnlike" onClick=${() => go(null, 'Voltou para Rotinas')}><${Icon} name="train" /><span class="t grow">Rotinas (soltas)</span></button>`}
        ${folders.filter((f) => f.id !== w.folderId).map((f) => html`<button class="li btnlike" onClick=${() => go(f.id, `Movido para ${f.name}`)}>📁<span class="t grow">${f.name}</span></button>`)}
        ${w.folderId !== ARCHIVE && html`<button class="li btnlike" onClick=${() => go(ARCHIVE, 'Rotina arquivada')}>🗄️<span class="t grow">Arquivar (guardar sem excluir)</span></button>`}
      </div>
      <div class="row">
        <input class="input grow" value=${name} onInput=${(e) => setName(e.target.value)} placeholder="Nova pasta…" />
        <button class="btn dark" disabled=${!name.trim()} onClick=${() => { const id = createFolder(name); go(id, `Movido para ${name.trim()}`); }}>Criar e mover</button>
      </div>
      <button class="btn ghost tw-danger" onClick=${async () => { if (await deleteWorkout(w)) close(); }}><${Icon} name="trash" />Excluir de vez</button>
    <//>
  `;
}

// --- Modelos prontos (primeiro uso) ----------------------------------------------------------

export function openTemplates() {
  openModal((close) => html`
    <${Sheet} title="Modelos prontos" onClose=${close}>
      <p class="small muted">Cria as rotinas de uma divisão clássica. Para periodização em blocos, veja Treino › Geral › Periodização.</p>
      <div class="list">
        ${Object.entries(SPLIT_TEMPLATES).map(([k, t]) => html`
          <button class="li btnlike" onClick=${() => { applyTemplate(k); close(); }}>
            <div class="grow"><div class="t">${t.name}</div><div class="s">${t.workouts.map((w) => w.name).join(' · ')}</div></div><${Icon} name="plus" />
          </button>`)}
      </div>
    <//>
  `);
}

function applyTemplate(key) {
  const t = SPLIT_TEMPLATES[key];
  update((s) => {
    s.workouts.push(...t.workouts.map((w) => ({
      id: uid(), type: 'strength', name: w.name,
      exercises: w.exercises.map((exId, i) => ({ exId, sets: i < 2 ? 4 : 3, reps: i < 2 ? '6-10' : '10-15', rest: i < 2 ? 150 : 90 })),
    })));
  });
  toast(`Rotinas ${t.name} criadas`);
}

// --- Editor de rotina ------------------------------------------------------------------------

export function editWorkout(s, w) {
  openModal((close) => html`<${WorkoutEditor} workout=${w} close=${close} />`);
}

// Rascunho do editor: se a janela fechar sem salvar, nada se perde.
const DRAFT_KEY = 'fitquest.workoutDraft';
const readDraft = (id) => {
  try {
    const d = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null');
    return d && d.id === (id ?? null) ? d : null;
  } catch {
    return null;
  }
};
const clearDraft = () => { try { localStorage.removeItem(DRAFT_KEY); } catch { /* ignore */ } };

// Aplica a rotina editada ao treino em andamento: mantém o que já foi registrado,
// adiciona os exercícios novos e remove só os que ainda não têm série feita.
export function syncSessionWithRoutine(ses, routineExercises) {
  const pool = [...ses.exercises];
  const next = routineExercises.map((r) => {
    const k = pool.findIndex((e) => e.exId === r.exId);
    if (k >= 0) {
      const e = pool.splice(k, 1)[0];
      const done = e.sets.filter((x) => x.done).length;
      while (e.sets.length < Math.max(r.sets || 0, done)) e.sets.push(newSet());
      while (e.sets.length > Math.max(r.sets || 0, done, 1) && !e.sets[e.sets.length - 1].done && e.sets[e.sets.length - 1].kg == null) e.sets.pop();
      return { ...e, target: r.reps, rest: r.rest ?? e.rest, targetRpe: r.targetRpe ?? e.targetRpe, targetPct: r.targetPct ?? e.targetPct, targetKg: r.targetKg ?? e.targetKg };
    }
    return {
      exId: r.exId, target: r.reps, rest: r.rest ?? 90, targetRpe: r.targetRpe ?? null, targetPct: r.targetPct ?? null, targetKg: r.targetKg ?? null,
      sets: Array.from({ length: r.sets || 3 }, () => newSet()),
    };
  });
  const kept = pool.filter((e) => e.sets.some((x) => x.done));
  ses.exercises = [...next, ...kept];
}

function WorkoutEditor({ workout, close }) {
  const draft = readDraft(workout?.id);
  const [name, setName] = useState(draft?.name ?? workout?.name ?? '');
  const [items, setItems] = useState(draft?.items ?? workout?.exercises ?? []);
  const sAll = getState();
  useEffect(() => { if (draft) toast('Rascunho recuperado'); }, []);
  useEffect(() => {
    try { localStorage.setItem(DRAFT_KEY, JSON.stringify({ id: workout?.id ?? null, name, items })); } catch { /* ignore */ }
  }, [name, items]);
  const move = (i, d) => {
    const j = i + d;
    if (j < 0 || j >= items.length) return;
    const a = [...items];
    [a[i], a[j]] = [a[j], a[i]];
    setItems(a);
  };
  const patch = (i, k, v) => setItems((cur) => cur.map((it, idx) => (idx === i ? { ...it, [k]: v } : it)));
  const active = workout && sAll.sessions.find((x) => x.id === sAll.activeSessionId && !x.finishedAt && x.workoutId === workout.id);
  const save = () => {
    if (!name.trim()) return toast('Dê um nome à rotina');
    update((s) => {
      const data = { name: name.trim(), exercises: items };
      if (workout) Object.assign(s.workouts.find((x) => x.id === workout.id), data);
      else s.workouts.push({ id: uid(), type: 'strength', ...data });
      const ses = workout && s.sessions.find((x) => x.id === s.activeSessionId && !x.finishedAt && x.workoutId === workout.id);
      if (ses) syncSessionWithRoutine(ses, items);
    });
    clearDraft();
    if (active) toast('Treino em andamento atualizado');
    close();
  };
  const cancel = () => { clearDraft(); close(); };
  const remove = async () => { if (await deleteWorkout(workout)) { clearDraft(); close(); } };
  return html`
    <${Sheet} title=${workout ? 'Editar rotina' : 'Nova rotina'} onClose=${close} full footer=${html`
      ${workout && html`<button class="btn ghost tw-danger" onClick=${remove} aria-label="Excluir rotina"><${Icon} name="trash" /></button>`}
      <button class="btn primary grow" onClick=${save}>Salvar</button>
    `}>
      ${draft && html`<div class="row-sb small"><span class="muted">Rascunho não salvo recuperado.</span><button class="link-btn" onClick=${cancel}>Descartar</button></div>`}
      ${active && html`<p class="small muted">Este treino está em andamento: ao salvar, as mudanças entram nele (séries já feitas ficam).</p>`}
      <input class="tw-title" value=${name} onInput=${(e) => setName(e.target.value)} placeholder="Nome da rotina (ex.: Upper A)" aria-label="Nome da rotina" />
      <div class="tr-list">
        ${items.map((it, i) => html`
          <div class="tr-edit" key=${i + ':' + it.exId}>
            <div class="tr-edit-head">
              <b class="grow">${exerciseById(sAll, it.exId).name}</b>
              <button class="tw-icon" onClick=${() => move(i, -1)} disabled=${i === 0} aria-label="Subir">↑</button>
              <button class="tw-icon" onClick=${() => move(i, 1)} disabled=${i === items.length - 1} aria-label="Descer">↓</button>
              <button class="tw-icon" onClick=${() => pickExercise((exId) => patch(i, 'exId', exId))} aria-label="Trocar exercício"><${Icon} name="swap" size="16" /></button>
              <button class="tw-icon" onClick=${() => setItems((cur) => cur.filter((_, idx) => idx !== i))} aria-label="Remover"><${Icon} name="x" size="16" /></button>
            </div>
            ${it.prog && ['pct', 'w531', 'jugg', 'haack', 'hd'].includes(it.prog)
              ? html`<div class="tr-row-s">${rxShort(it)} · séries definidas pelo programa</div>`
              : html`
                <div class="tr-edit-f">
                  <label>Séries<${NumField} class="tw-in" decimals=${false} value=${it.sets} onValue=${(v) => patch(i, 'sets', v || 1)} /></label>
                  <label>Reps<input class="tw-in" value=${it.reps} onInput=${(e) => patch(i, 'reps', e.target.value)} placeholder="8-12" /></label>
                  <label>Desc. (s)<${NumField} class="tw-in" decimals=${false} value=${it.rest ?? 90} onValue=${(v) => patch(i, 'rest', v || 0)} /></label>
                </div>`}
          </div>
        `)}
        ${!items.length && html`<p class="tr-empty">Nenhum exercício ainda.</p>`}
      </div>
      <button class="tw-add" onClick=${() => pickExercise((exId) => setItems((cur) => [...cur, { exId, sets: 3, reps: '8-12', rest: 90 }]))}>
        <${Icon} name="plus" size="18" />Adicionar exercício
      </button>
    <//>
  `;
}

// --- Seletor de exercícios ---------------------------------------------------------------

export function pickExercise(onPick) {
  openModal((close) => html`<${ExercisePicker} close=${close} onPick=${(id) => { onPick(id); close(); }} />`);
}

function ExercisePicker({ close, onPick }) {
  const s = getState();
  const [q, setQ] = useState('');
  const [group, setGroup] = useState(null);
  const [creating, setCreating] = useState(false);
  const [nw, setNw] = useState({ name: '', primary: 'peito' });
  const list = allExercises(s).filter((e) => (!group || e.primary === group) && (!q || normalize(e.name).includes(normalize(q))));
  const create = () => {
    if (!nw.name.trim()) return;
    const id = `custom-${uid()}`;
    update((st) => st.customExercises.push({ id, name: nw.name.trim(), primary: nw.primary, secondary: [], custom: true }));
    onPick(id);
  };
  return html`
    <${Sheet} title="Exercícios" onClose=${close} full sub=${html`
      <input class="input" type="search" enterkeyhint="search" placeholder="Buscar exercício…" value=${q} onInput=${(e) => setQ(e.target.value)} />
      <div class="chips" style="flex-wrap:nowrap;overflow-x:auto;padding-bottom:4px">
        <button class=${`chip ${!group ? 'on' : ''}`} onClick=${() => setGroup(null)}>Todos</button>
        ${Object.entries(MUSCLES).map(([k, l]) => html`<button class=${`chip ${group === k ? 'on' : ''}`} style="white-space:nowrap" onClick=${() => setGroup(k)}>${l}</button>`)}
      </div>
    `}>
      <div class="list">
        ${list.map((e) => html`
          <button class="li btnlike" key=${e.id} onClick=${() => onPick(e.id)}>
            <div class="grow"><div class="t">${e.name}</div><div class="s">${MUSCLES[e.primary]}${e.secondary.length ? ' · ' + e.secondary.map((m) => MUSCLES[m]).join(', ') : ''}</div></div>
            <${Icon} name="plus" />
          </button>
        `)}
        ${!list.length && html`<div class="li muted small">Nada encontrado.</div>`}
      </div>
      ${creating
        ? html`
          <div class="card flat stack-sm">
            <${Field} label="Nome do exercício"><input class="input" value=${nw.name} onInput=${(e) => setNw({ ...nw, name: e.target.value })} /><//>
            <${Field} label="Grupo principal">
              <select class="input" value=${nw.primary} onChange=${(e) => setNw({ ...nw, primary: e.target.value })}>
                ${Object.entries(MUSCLES).map(([k, l]) => html`<option value=${k}>${l}</option>`)}
              </select>
            <//>
            <button class="btn primary" onClick=${create}>Criar e adicionar</button>
          </div>`
        : html`<button class="btn" onClick=${() => { setCreating(true); setNw({ ...nw, name: q }); }}><${Icon} name="plus" />Criar exercício personalizado</button>`}
    <//>
  `;
}
