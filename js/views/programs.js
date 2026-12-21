// Programas em blocos (periodização estilo Boostcamp): card do programa ativo na aba Treinar,
// lista "Meus programas", página do programa (blocos, semanas, treinos) e editor.
import { html, useState } from '../lib.js';
import { update, getState, exerciseById } from '../store.js';
import { Icon, openModal, Sheet, Field, NumInput, toast, confirmDialog } from '../ui.js';
import { ARCHIVE, followProgram, pauseProgram, advanceBlock, restartBlock, startSession } from '../actions.js';
import { BLOCK_GOALS, PROGRESSIONS, activeProgram, blockProgress, currentBlock, weekGuide } from '../programs.js';
import { uid } from '../util.js';

const wName = (s, id) => s.workouts.find((w) => w.id === id)?.name ?? 'Treino removido';
const dayCode = (name) => name.replace(/^B\d+\s·\s/, '').split(' — ')[0];
const shortName = (name) => name.replace(/^B\d+\s·\s/, '');
const blockShort = (b) => b.name.split(' — ')[0];
const blockTitle = (b) => b.name.split(' — ')[1] ?? '';
const weekLabel = (g) => (g.deload ? 'Deload' : g.test ? 'Teste' : g.rp && g.drop ? 'RP+Drop' : g.rp ? 'RP' : g.drop ? 'Drop' : g.rpe ? `RPE ${g.rpe}` : '');

// Barra de semanas do bloco: feitas, atual, deload/teste.
function WeekBar({ block, week }) {
  return html`
    <div class="tr-weekbar">
      ${Array.from({ length: block.weeks }, (_, i) => {
        const g = weekGuide(block, i + 1);
        return html`<i class=${`${i + 1 < week ? 'done' : i + 1 === week ? 'cur' : ''} ${g.deload ? 'deload' : ''} ${g.test ? 'test' : ''}`} title=${`Semana ${i + 1}${weekLabel(g) ? ' · ' + weekLabel(g) : ''}`}></i>`;
      })}
    </div>
  `;
}

// --- Card do programa ativo (aba Treinar) -----------------------------------------------------

export function ProgramCard({ s, today, program }) {
  const p = program ?? activeProgram(s);
  if (!p) return null;
  const bp = blockProgress(s, p);
  if (!bp) return null;
  const b = bp.block;
  const week = Math.min(bp.week, b.weeks);
  const next = s.workouts.find((w) => w.id === bp.nextWorkoutId);
  return html`
    <div class="tr-prog" style=${`--cover:${p.meta?.cover ?? 'var(--ink)'}`}>
      <button class="tr-prog-top" onClick=${() => openProgram(p.id)}>
        <span class="grow">
          <small>${p.name.split(' — ')[0]}</small>
          <b>Semana ${week} <span class="muted">de ${b.weeks}</span></b>
          <span class="tr-row-s">${blockShort(b)}${blockTitle(b) ? ` · ${blockTitle(b)}` : ''}${bp.guide.deload ? ' · Deload' : bp.guide.test ? ' · Teste' : ''}</span>
        </span>
        <${Icon} name="chev" />
      </button>
      <${WeekBar} block=${b} week=${bp.week} />
      ${bp.finished
        ? html`
          <div class="tr-next">
            <span class="grow"><small>Bloco concluído</small><span class="tr-row-s">${b.criteria ?? ''}</span></span>
            <button class="btn primary sm" onClick=${() => { advanceBlock(p.id); toast(p.blockIndex + 1 < p.blocks.length ? `Começando: ${p.blocks[p.blockIndex + 1].name}` : 'Programa concluído! 🎖️'); }}>${p.blockIndex + 1 < p.blocks.length ? 'Próximo bloco' : 'Concluir'}</button>
          </div>`
        : html`
          <div class="tr-days">
            ${b.workoutIds.map((id) => {
              const done = bp.doneThisWeek.includes(id);
              return html`<span class=${`tr-day ${done ? 'done' : id === bp.nextWorkoutId ? 'next' : ''}`}>${done ? '✓ ' : ''}${dayCode(wName(s, id))}</span>`;
            })}
          </div>
          ${next && html`
            <div class="tr-next">
              <span class="grow"><small>Próximo treino</small><b>${shortName(next.name)}</b><span class="tr-row-s">${next.exercises.length} exercícios${next.sessionMin ? ` · ~${next.sessionMin} min` : ''}</span></span>
              <button class="btn primary" onClick=${() => startSession(next, today)}><${Icon} name="play" size="16" />Começar</button>
            </div>`}`}
    </div>
  `;
}

// --- Meus programas (aba Programas) -------------------------------------------------------

export function MyPrograms({ s }) {
  const list = (s.programs ?? []).filter((p) => p.kind !== 'cali' && p.kind !== 'gen'); // calistenia e treinos montados ficam nas próprias abas
  return html`
    <section class="tr-sec">
      <div class="tr-sec-head">
        <h3>Meus programas</h3>
        <button class="tr-link" onClick=${() => openModal((close) => html`<${ProgramEditor} close=${close} />`)}><${Icon} name="plus" size="14" />Criar</button>
      </div>
      ${list.length
        ? html`<div class="tr-list">${list.map((p) => {
            const bp = blockProgress(s, p);
            const on = s.activeProgramId === p.id;
            const status = p.status === 'done' ? 'Concluído' : p.status === 'ready' ? 'Pronto para começar' : `${on ? 'Seguindo' : 'Pausado'} · ${blockShort(currentBlock(p))} · semana ${Math.min(bp?.week ?? 1, bp?.weeks ?? 1)}/${bp?.weeks ?? '—'}`;
            return html`
              <button class="tr-hist" key=${p.id} onClick=${() => openProgram(p.id)}>
                <span class="tr-cover" style=${`--cover:${p.meta?.cover ?? 'var(--ink)'}`}></span>
                <span class="grow"><span class="tr-row-t">${p.name}${on && html`<i class="tr-dot"></i>`}</span><span class="tr-row-s">${status}</span></span>
                <${Icon} name="chev" size="16" />
              </button>`;
          })}</div>`
        : html`<p class="tr-empty">Nenhum programa ainda. Escolha um na loja abaixo ou crie o seu.</p>`}
    </section>
  `;
}

export function openProgram(id) {
  openModal((close) => html`<${ProgramSheet} id=${id} close=${close} />`);
}

function ProgramSheet({ id, close }) {
  const s = getState();
  const [, force] = useState(0);
  const p = (s.programs ?? []).find((x) => x.id === id);
  const [openB, setOpenB] = useState(p?.status === 'ready' ? 0 : p?.blockIndex ?? 0);
  if (!p) return null;
  const on = s.activeProgramId === p.id;
  const bp = blockProgress(s, p);
  const act = (fn) => { fn(); force((n) => n + 1); };
  const remove = async () => {
    if (!(await confirmDialog(`Excluir o programa "${p.name}"? Os treinos continuam salvos na pasta dele e o histórico é mantido.`, { ok: 'Excluir programa' }))) return;
    update((st) => {
      st.programs = st.programs.filter((x) => x.id !== p.id);
      if (st.activeProgramId === p.id) st.activeProgramId = null;
    });
    close();
  };
  const publish = async () => {
    const m = await import('./store.js');
    const key = `u-${uid()}`;
    update((st) => { (st.storePrograms ??= []).push({ ...m.programToTemplate(getState(), p), key }); });
    toast('Cadastrado na loja');
    close();
    m.openStoreProgram(key);
  };
  return html`
    <${Sheet} title=${p.name} onClose=${close} full footer=${html`
      ${on
        ? html`<button class="btn grow" onClick=${() => act(pauseProgram)}>Pausar programa</button>`
        : html`<button class="btn primary grow" onClick=${() => { act(() => followProgram(p.id)); toast('Seguindo o programa'); close(); }}><${Icon} name="play" />${p.status === 'ready' ? 'Começar programa' : p.status === 'done' ? 'Recomeçar' : 'Retomar programa'}</button>`}
    `}>
      ${p.desc && html`<p class="small muted">${p.desc}</p>`}
      <div class="tr-list">
        ${p.blocks.map((b, i) => {
          const cur = p.blockIndex === i && p.status !== 'ready' && p.status !== 'done';
          const doneB = (p.history ?? []).some((h) => h.blockId === b.id) && !cur;
          const isOpen = openB === i;
          return html`
            <div class=${`tr-block ${cur ? 'cur' : ''}`} key=${b.id}>
              <button class="tr-block-head" onClick=${() => setOpenB(isOpen ? -1 : i)}>
                <span class="grow">
                  <span class="tr-row-t">${b.name}</span>
                  <span class="tr-row-s">${b.weeks} sem. · ${BLOCK_GOALS[b.goal] ?? b.goal} · ${PROGRESSIONS[b.progression]?.short ?? '—'}${cur && bp ? ` · semana ${Math.min(bp.week, b.weeks)}` : ''}${doneB ? ' · ✓ feito' : ''}</span>
                </span>
                <${Icon} name="chev" size="16" />
              </button>
              ${isOpen && html`
                <div class="tr-block-body">
                  <${WeekBar} block=${b} week=${cur && bp ? bp.week : 0} />
                  ${b.objective && html`<p class="small">${b.objective}</p>`}
                  <div class="tr-list inset">
                    ${b.workoutIds.map((wid) => {
                      const w = s.workouts.find((x) => x.id === wid);
                      return html`<div class="tr-row"><span class="tr-row-main static"><span class="tr-row-t">${w ? shortName(w.name) : 'Treino removido'}</span>${w && html`<span class="tr-row-s">${w.exercises.map((e) => exerciseById(s, e.exId).name.split(' (')[0]).join(', ')}</span>`}</span></div>`;
                    })}
                  </div>
                  ${b.criteria && html`<p class="tiny muted"><b>Para avançar:</b> ${b.criteria}</p>`}
                  ${!cur && html`<button class="tr-link" onClick=${() => { act(() => restartBlock(p.id, i)); toast(`Seguindo: ${b.name}`); }}>Seguir a partir deste bloco</button>`}
                  ${cur && html`<button class="tr-link" onClick=${async () => { if (await confirmDialog('Encerrar este bloco agora e ir para o próximo?', { ok: 'Avançar', danger: false })) act(() => advanceBlock(p.id)); }}>Avançar para o próximo bloco</button>`}
                </div>`}
            </div>`;
        })}
      </div>
      ${p.rules?.length > 0 && html`<details class="fold"><summary><span>Regras do programa</span></summary><ul class="tw-bullets">${p.rules.map((r) => html`<li>${r}</li>`)}</ul></details>`}
      ${(p.sections ?? []).map((sec) => html`<details class="fold"><summary><span>${sec.title}</span></summary><ul class="tw-bullets">${sec.items.map((x) => html`<li>${x}</li>`)}</ul></details>`)}
      <div class="row wrap" style="gap:6px">
        <button class="tr-link" onClick=${() => { close(); if (p.kind === 'gen') import('./builder.js').then((m) => m.openBuilder(p.id)); else openModal((c) => html`<${ProgramEditor} program=${p} close=${c} />`); }}><${Icon} name="edit" size="14" />${p.kind === 'gen' ? 'Editar no montador' : 'Editar'}</button>
        <button class="tr-link" onClick=${publish}><${Icon} name="upload" size="14" />Cadastrar na loja</button>
        <button class="tr-link danger" onClick=${remove}><${Icon} name="trash" size="14" />Excluir</button>
      </div>
    <//>
  `;
}

function ProgramEditor({ program, close }) {
  const s = getState();
  const pool = s.workouts.filter((w) => (w.type ?? 'strength') === 'strength' && w.folderId !== ARCHIVE);
  const [name, setName] = useState(program?.name ?? '');
  const [desc, setDesc] = useState(program?.desc ?? '');
  const [blocks, setBlocks] = useState(() => structuredClone(program?.blocks ?? [{ id: uid(), name: 'Bloco 1', goal: 'hipertrofia', weeks: 6, progression: 'double', workoutIds: [] }]));
  const patch = (i, k, v) => setBlocks((cur) => cur.map((b, j) => (j === i ? { ...b, [k]: v } : b)));
  const toggleW = (i, id) => setBlocks((cur) => cur.map((b, j) => (j === i ? { ...b, workoutIds: b.workoutIds.includes(id) ? b.workoutIds.filter((x) => x !== id) : [...b.workoutIds, id] } : b)));
  const save = () => {
    if (!name.trim()) return toast('Dê um nome ao programa');
    if (blocks.some((b) => !b.workoutIds.length)) return toast('Cada bloco precisa de pelo menos 1 treino');
    const clean = blocks.map((b) => ({ ...b, name: b.name.trim() || 'Bloco', weeks: Math.max(1, Math.round(b.weeks || 1)), perWeek: b.workoutIds.length, weekPlan: b.weekPlan ?? null }));
    update((st) => {
      st.programs ??= [];
      if (program) Object.assign(st.programs.find((x) => x.id === program.id), { name: name.trim(), desc: desc.trim(), blocks: clean, blockIndex: Math.min(program.blockIndex, clean.length - 1) });
      else st.programs.push({ id: uid(), name: name.trim(), desc: desc.trim(), blocks: clean, blockIndex: 0, blockStartedAt: null, status: 'ready', createdAt: Date.now(), history: [] });
    });
    toast('Programa salvo');
    close();
  };
  return html`
    <${Sheet} title=${program ? 'Editar programa' : 'Novo programa'} onClose=${close} full footer=${html`<button class="btn primary block" onClick=${save}>Salvar programa</button>`}>
      <input class="tw-title" value=${name} onInput=${(e) => setName(e.target.value)} placeholder="Nome do programa" aria-label="Nome do programa" />
      <textarea class="input" rows="2" value=${desc} onInput=${(e) => setDesc(e.target.value)} placeholder="Descrição (opcional)"></textarea>
      ${!pool.length && html`<p class="small muted">Crie suas rotinas (A, B, C…) na aba Treinar primeiro; depois escolha quais entram em cada bloco.</p>`}
      ${blocks.map((b, i) => html`
        <div class="tr-edit" key=${b.id}>
          <div class="tr-edit-head">
            <input class="input grow" value=${b.name} onInput=${(e) => patch(i, 'name', e.target.value)} placeholder="Nome do bloco" />
            ${blocks.length > 1 && html`<button class="tw-icon" aria-label="Remover bloco" onClick=${() => setBlocks((cur) => cur.filter((_, j) => j !== i))}><${Icon} name="x" size="16" /></button>`}
          </div>
          <div class="grid-2">
            <${Field} label="Objetivo"><select class="input" value=${b.goal} onChange=${(e) => patch(i, 'goal', e.target.value)}>${Object.entries(BLOCK_GOALS).map(([k, l]) => html`<option value=${k}>${l}</option>`)}</select><//>
            <${Field} label="Semanas"><${NumInput} value=${b.weeks} onInput=${(v) => patch(i, 'weeks', v)} step="1" unit="sem" /><//>
          </div>
          <${Field} label="Progressão" hint=${PROGRESSIONS[b.progression]?.desc}>
            <select class="input" value=${b.progression} onChange=${(e) => patch(i, 'progression', e.target.value)}>${Object.entries(PROGRESSIONS).map(([k, x]) => html`<option value=${k}>${x.label}</option>`)}</select>
          <//>
          <${Field} label="Treinos do bloco (na ordem do toque)">
            <div class="chips">${pool.map((w) => {
              const k = b.workoutIds.indexOf(w.id);
              return html`<button class=${`chip ${k >= 0 ? 'on' : ''}`} onClick=${() => toggleW(i, w.id)}>${k >= 0 ? `${k + 1}. ` : ''}${w.name}</button>`;
            })}</div>
          <//>
        </div>`)}
      <button class="tw-add" onClick=${() => setBlocks((cur) => [...cur, { id: uid(), name: `Bloco ${cur.length + 1}`, goal: 'hipertrofia', weeks: 6, progression: 'double', workoutIds: [...(cur[cur.length - 1]?.workoutIds ?? [])] }])}><${Icon} name="plus" size="18" />Adicionar bloco</button>
    <//>
  `;
}
