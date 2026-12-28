// PERIODIZAÇÃO (Treino › Geral): planejador de macrociclo opcional, no modelo da planilha de
// periodização — Período · Dieta · Fase · Mesociclo · Microciclo · Objetivo por semana.
// Integra as valências (musculação, cardio, esporte, mobilidade), a fase da dieta (nutricionista)
// e o treino de cada mesociclo (montador). O treino do dia a dia funciona sem nada disso.
import { html, useState, useEffect } from '../lib.js';
import { update, getState, useStore } from '../store.js';
import { Icon, openModal, Sheet, Seg, Check, toast, confirmDialog, choiceDialog } from '../ui.js';
import { MICROS, MICRO_ORDER, PHASES, PERIODS, FOCUS, DIETS, VALENCES, MACRO_GOALS, buildMacro, macroWeeks, macroWeek, macroStatus, nextChange, valenceCounts, dietMismatch, weekPlanFromMicros, newMeso, defaultStart, weeksUntil, totalWeeks, endDate, microsFor } from '../macro.js';
import { SPORTS, GOALS as GEN_GOALS } from '../data/gendb.js';
import { GOALS as DIET_GOALS } from '../calc.js';
import { DEFAULT_RATE } from '../energy.js';
import { sessionsInWeek } from '../training.js';
import { fmtDate, dateKey, diffDays, weekStart } from '../util.js';
import { openBuilder, followGen } from './builder.js';
import { openProgram } from './programs.js';

const progOf = (s, id) => (id ? (s.programs ?? []).find((p) => p.id === id && p.status !== 'archived') ?? null : null);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// Treino (montador) de um mesociclo: objetivo pelo foco, dias pela meta de musculação, semanas pelos micros.
export function presetFor(macro, meso, { edit = false } = {}) {
  const sync = { micros: [...meso.micros], mesoCode: meso.code, weeks: meso.micros.length, deload: meso.micros.some((m) => MICROS[m]?.deload) };
  if (edit) return sync;
  const F = FOCUS[meso.focus] ?? FOCUS.hipertrofia;
  const goal = F.gen ?? 'hipertrofia';
  return {
    ...sync, goal, days: clamp(meso.targets?.strength || 3, 2, 6),
    ...(goal === 'especifico' ? { sport: SPORTS[macro.sport] ? macro.sport : 'geral' } : {}),
    name: `${meso.code} — ${F.label}`,
  };
}

// Treinos do montador vinculados acompanham os microciclos editados no plano.
function syncLinked(st) {
  for (const m of st.macro?.mesos ?? []) {
    const p = m.programId && st.programs?.find((x) => x.id === m.programId);
    if (!p?.gen?.cfg) continue;
    const cfg = p.gen.cfg;
    if (JSON.stringify(cfg.micros) === JSON.stringify(m.micros) && cfg.mesoCode === m.code) continue;
    Object.assign(cfg, presetFor(st.macro, m, { edit: true }));
    const b = p.blocks?.[0];
    if (b) Object.assign(b, { weeks: m.micros.length, weekPlan: weekPlanFromMicros(m.micros, { main: !!GEN_GOALS[cfg.goal]?.main }) });
  }
}

function applyDiet(want) {
  update((st) => {
    if (!st.profile) return;
    st.profile.goal = want;
    st.nutrition = { ...(st.nutrition ?? {}), rate: DEFAULT_RATE[want] ?? 0 };
  });
}

// --- Card no painel Geral -----------------------------------------------------------------------

export function MacroCard({ s, today }) {
  const m = s.macro;
  const status = macroStatus(m, today);
  const w = status === 'running' ? macroWeek(m, today) : null;
  const mm = w && s.profile ? dietMismatch(m, s.profile.goal, today) : null;
  // sincronização automática da dieta (opcional): muda a fase no nutricionista quando o plano muda
  useEffect(() => {
    if (m?.syncDiet && mm) { applyDiet(mm.want); toast(`Dieta ajustada: ${DIETS[mm.want].label} (fase do plano)`); }
  }, [m?.syncDiet, mm?.want, mm?.have]);

  if (status === 'none') {
    return html`
      <section class="ov-per">
        <span class="cl-kicker">Periodização · opcional</span>
        <h2>Planejamento de atleta</h2>
        <p>Organize o ano em fases: mesociclos de força, hipertrofia, potência ou definição, semanas de choque, deload e polimento para uma prova — com a fase da dieta (bulking/cutting) e as metas de cada modalidade. Para só treinar bem, use <button class="tr-link" onClick=${() => { update((st) => { st.settings.trainCat = 'strength'; }); location.hash = '#/treino/montar'; }}>Musculação › Montar</button>.</p>
        <button class="btn primary block" onClick=${() => openPlanner()}><${Icon} name="chart" size="16" />Criar periodização</button>
      </section>`;
  }
  if (status !== 'running') {
    const days = diffDays(m.start, today);
    return html`
      <button class="mc-card mc-mini" onClick=${() => openPlanner()}>
        <span class="cl-kicker">Periodização · ${totalWeeks(m)} semanas</span>
        <b>${m.name}</b>
        <span class="tr-row-s">${status === 'before' ? `Começa em ${days} dia${days === 1 ? '' : 's'} (${fmtDate(m.start)}) com ${m.mesos[0]?.code} · ${FOCUS[m.mesos[0]?.focus]?.label}` : `Concluído em ${fmtDate(endDate(m), { year: true })}. Abra para revisar ou montar o próximo.`}</span>
        <${Strip} macro=${m} today=${today} />
      </button>`;
  }
  const M = MICROS[w.micro];
  const counts = valenceCounts(sessionsInWeek(s, today));
  const tg = w.meso.targets ?? {};
  const nx = nextChange(m, today);
  const prog = progOf(s, w.meso.programId);
  const active = prog && s.activeProgramId === prog.id;
  return html`
    <section class="mc-card" style=${`--mc:${M.color}`}>
      <div class="mc-card-h">
        <span class="cl-kicker">Periodização · semana ${w.n} de ${w.total}</span>
        <button class="icon-btn" onClick=${() => openPlanner()} aria-label="Abrir planejamento"><${Icon} name="chev" /></button>
      </div>
      <h2>${w.meso.code} · ${w.objective}</h2>
      <div class="mc-tags">
        <span class="mc-tag micro">${M.label}</span>
        <span class="mc-tag">${PHASES[w.phase]?.label}</span>
        ${w.diet && html`<span class="mc-tag" style=${`--d:${DIETS[w.diet].color}`}><i></i>${DIETS[w.diet].label}</span>`}
        <span class="mc-tag ghost">${w.weekInMeso}/${w.meso.micros.length} do bloco</span>
      </div>
      <p class="mc-text">${M.text}</p>
      <${Strip} macro=${m} today=${today} />
      ${Object.keys(VALENCES).some((k) => tg[k] > 0) && html`
        <div class="mc-vals">
          ${Object.entries(VALENCES).filter(([k]) => tg[k] > 0).map(([k, v]) => html`
            <div class=${`mc-val ${counts[k] >= tg[k] ? 'hit' : ''}`} key=${k}>
              <${Icon} name=${v.icon} size="16" /><span class="grow">${v.label}</span>
              <span class="mc-pips">${Array.from({ length: Math.max(tg[k], counts[k]) }, (_, j) => html`<i class=${j < counts[k] ? 'on' : ''}></i>`)}</span>
              <b>${counts[k]}/${tg[k]}</b>
            </div>`)}
        </div>`}
      ${mm && !m.syncDiet && html`
        <div class="mc-alert">
          <span class="grow">Fase da dieta: <b>${DIETS[mm.want].label}</b>. Seu nutricionista está em ${DIET_GOALS[mm.have]?.label ?? mm.have}.</span>
          <button class="btn sm primary" onClick=${() => { applyDiet(mm.want); toast('Meta da dieta atualizada'); }}>Aplicar</button>
        </div>`}
      <div class="mc-train">
        ${prog
          ? html`
            <button class="grow mc-train-t" onClick=${() => openProgram(prog.id)}><small>Treino do mesociclo</small><b>${prog.name}${active ? ' ✓' : ''}</b></button>
            ${!active && html`<button class="btn sm primary" onClick=${() => followGen(prog.id)}>Seguir</button>`}`
          : FOCUS[w.meso.focus]?.gen
            ? html`<span class="grow mc-train-t"><small>Treino do mesociclo</small><b>Nenhum vinculado</b></span><button class="btn sm" onClick=${() => buildFor(w.meso.id)}><${Icon} name="plus" size="14" />Montar</button>`
            : html`<span class="grow mc-train-t"><small>Transição</small><b>Atividades livres e mobilidade</b></span>`}
      </div>
      ${nx && html`<p class="mc-next">Em ${nx.inWeeks} semana${nx.inWeeks === 1 ? '' : 's'} (${fmtDate(nx.start)}): <b>${nx.meso.code} · ${FOCUS[nx.focus]?.label}</b>${nx.dietChange ? html` · dieta <b>${DIETS[nx.diet].label}</b>` : ''}</p>`}
    </section>`;
}

// Faixa compacta com todas as semanas (altura = volume, cor = microciclo).
function Strip({ macro, today }) {
  const ws = macroWeeks(macro);
  const cur = macroWeek(macro, today)?.index ?? -1;
  return html`
    <div class="mc-strip" aria-hidden="true">
      ${ws.map((x) => html`<i key=${x.index} class=${x.index === cur ? 'cur' : x.index < cur ? 'past' : ''} style=${`height:${Math.round(25 + x.volume * 60)}%;background:${MICROS[x.micro].color}`}></i>`)}
    </div>`;
}

// Monta (no montador) o treino de um mesociclo do plano salvo e vincula.
function buildFor(mesoId) {
  const s = getState();
  const meso = s.macro?.mesos.find((x) => x.id === mesoId);
  if (!meso) return;
  openBuilder(null, {
    preset: presetFor(s.macro, meso),
    onSaved: (id) => id && update((st) => { const x = st.macro?.mesos.find((q) => q.id === mesoId); if (x) x.programId = id; syncLinked(st); }),
  });
}

// --- Planejador ---------------------------------------------------------------------------------

export function openPlanner() {
  openModal((close) => html`<${Planner} close=${close} />`);
}

function Planner({ close }) {
  const s = useStore();
  const today = dateKey();
  const [draft, setDraft] = useState(null); // plano gerado ainda não salvo
  const [wizard, setWizard] = useState(!s.macro);
  const [editId, setEditId] = useState(null);
  const [view, setView] = useState('mesos');
  const [sel, setSel] = useState(null);
  const macro = draft ?? (wizard ? null : s.macro);

  // edição: no rascunho é local; no plano salvo grava direto (e atualiza os treinos vinculados)
  const mut = (fn) => {
    if (draft) { setDraft((d) => { const c = structuredClone(d); fn(c); return c; }); return; }
    update((st) => { if (!st.macro) return; fn(st.macro); st.macro.updatedAt = Date.now(); syncLinked(st); });
  };
  const create = async () => {
    if (s.macro && !(await confirmDialog('Substituir o plano atual por este? Os treinos montados continuam salvos.', { ok: 'Substituir' }))) return;
    update((st) => { st.macro = { ...draft, updatedAt: Date.now() }; });
    setDraft(null); setWizard(false);
    toast('Periodização criada 📈');
  };
  const remove = async () => {
    if (!(await confirmDialog('Excluir a periodização? Os treinos montados e o histórico continuam.', { ok: 'Excluir' }))) return;
    update((st) => { st.macro = null; });
    close();
  };
  const redo = async () => {
    if (!(await confirmDialog('Montar um plano novo do zero? O atual só é substituído quando você criar o novo.', { ok: 'Montar novo', danger: false }))) return;
    setWizard(true);
  };

  const editing = macro && editId ? macro.mesos.find((x) => x.id === editId) : null;
  const footer = draft
    ? html`<button class="btn" onClick=${() => { setDraft(null); setWizard(true); }}>Voltar</button><button class="btn primary grow" onClick=${create}>Criar plano</button>`
    : null;

  return html`
    <${Sheet} title="Periodização" onClose=${close} full footer=${footer}>
      ${wizard && !draft
        ? html`<${Wizard} s=${s} today=${today} onCancel=${() => (s.macro ? setWizard(false) : close())} onDone=${(d) => { setDraft(d); setWizard(false); }} />`
        : macro && html`
          <div class="mc-ed">
            ${draft && html`<div class="cl-note">Prévia do plano. Ajuste os mesociclos e microciclos abaixo e toque em <b>Criar plano</b>.</div>`}
            <${Head} macro=${macro} mut=${mut} today=${today} />
            <${Chart} macro=${macro} today=${today} sel=${sel} setSel=${setSel} />
            <${Seg} value=${view} onChange=${setView} options=${[['mesos', 'Mesociclos'], ['tabela', 'Planilha']]} />
            ${view === 'mesos'
              ? html`
                <div class="mc-mesos">
                  ${macro.mesos.map((m, i) => html`<${MesoCard} key=${m.id} s=${s} macro=${macro} meso=${m} i=${i} mut=${mut} draft=${!!draft} onEdit=${() => setEditId(m.id)} />`)}
                  <button class="tr-free" onClick=${() => mut((x) => { x.mesos.push(newMeso(x)); })}><${Icon} name="plus" size="16" />Adicionar mesociclo</button>
                </div>`
              : html`<${Table} macro=${macro} today=${today} />`}
            <${Legend} />
            ${!draft && html`
              <div class="gb-block">
                <h4>Opções</h4>
                <${Check} checked=${!!macro.syncDiet} onChange=${(v) => mut((x) => { x.syncDiet = v; })}>Mudar a meta do nutricionista automaticamente quando a fase da dieta mudar</${Check}>
                <div class="mc-actions">
                  <button class="btn" onClick=${redo}><${Icon} name="swap" size="16" />Montar plano novo</button>
                  <button class="btn ghost tw-danger" onClick=${remove}><${Icon} name="trash" size="16" />Excluir</button>
                </div>
              </div>`}
          </div>`}
    <//>
    ${editing && html`<${MesoEdit} macro=${macro} meso=${editing} mut=${mut} close=${() => setEditId(null)} />`}
  `;
}

// --- Assistente ---------------------------------------------------------------------------------

function Wizard({ s, today, onCancel, onDone }) {
  const [f, setF] = useState(() => ({
    goal: 'hipertrofia', sport: 'luta', weeks: 20, start: defaultStart(today),
    hasEvent: false, eventName: '', eventDate: '', strengthDays: 4, sportDays: 3, diet: true,
  }));
  const set = (p) => setF((x) => ({ ...x, ...p }));
  const start = weekStart(f.start || today);
  const evWeeks = f.hasEvent && f.eventDate ? weeksUntil(start, f.eventDate) : null;
  const err = f.hasEvent && (!f.eventDate ? 'Informe a data da prova.' : evWeeks < 4 ? 'A prova precisa estar pelo menos 4 semanas depois do início.' : evWeeks > 60 ? 'Para mais de 60 semanas, comece o plano mais perto da prova.' : null);
  const gen = () => {
    if (err) return;
    onDone(buildMacro({
      goal: f.goal, sport: f.sport, weeks: f.weeks, start, strengthDays: f.strengthDays, sportDays: f.sportDays, diet: f.diet,
      event: f.hasEvent ? { name: f.eventName.trim() || 'Prova', date: f.eventDate } : null,
    }));
  };
  return html`
    <div class="gb-wiz">
      <div class="gb-block">
        <h4>Objetivo do macrociclo</h4>
        <div class="cl-goals">${Object.entries(MACRO_GOALS).map(([k, g]) => html`
          <button key=${k} class=${`cl-opt ${f.goal === k ? 'on' : ''}`} onClick=${() => set({ goal: k, diet: k !== 'esporte' && k !== 'forca' })}>
            <span class="gb-emo">${g.icon}</span><span class="grow"><b>${g.label}</b><small>${g.hint}</small></span>
          </button>`)}</div>
      </div>
      ${f.goal === 'esporte' && html`
        <div class="gb-block">
          <h4>Esporte</h4>
          <div class="chips">${Object.entries(SPORTS).map(([k, sp]) => html`<button key=${k} class=${`chip ${f.sport === k ? 'on' : ''}`} onClick=${() => set({ sport: k })}>${sp.label}</button>`)}</div>
        </div>`}
      <div class="gb-block">
        <h4>Quando</h4>
        <label class="mc-field"><span>Início (segunda-feira da semana)</span><input class="input" type="date" value=${f.start} onChange=${(e) => e.target.value && set({ start: e.target.value })} /></label>
        <${Check} checked=${f.hasEvent} onChange=${(v) => set({ hasEvent: v })}>Tenho uma prova / data-alvo (campeonato, teste de 1RM, ensaio)</${Check}>
        ${f.hasEvent
          ? html`
            <div class="gb-row2">
              <label><span>Nome</span><input class="input" placeholder="Ex.: Copa Sul" value=${f.eventName} onInput=${(e) => set({ eventName: e.target.value })} /></label>
              <label><span>Data</span><input class="input" type="date" value=${f.eventDate} onChange=${(e) => set({ eventDate: e.target.value })} /></label>
            </div>
            ${evWeeks && !err && html`<p class="tr-row-s">${evWeeks} semanas até a prova — a última é a semana competitiva, com polimento antes.</p>`}`
          : html`
            <${Seg} value=${f.weeks} onChange=${(v) => set({ weeks: v })} options=${[[12, '12 sem'], [16, '16'], [20, '20'], [24, '24'], [36, '36'], [52, '52']]} />`}
        ${err && html`<p class="mc-err">${err}</p>`}
      </div>
      <div class="gb-block">
        <h4>Musculação por semana</h4>
        <div class="gb-week mc-nums">${[2, 3, 4, 5, 6].map((n) => html`<button key=${n} class=${f.strengthDays === n ? 'on' : ''} onClick=${() => set({ strengthDays: n })}>${n}×</button>`)}</div>
        ${f.goal === 'esporte' && html`
          <h4>${f.sport === 'corrida' ? 'Corridas' : 'Treinos do esporte'} por semana</h4>
          <div class="gb-week mc-nums">${[1, 2, 3, 4, 5, 6].map((n) => html`<button key=${n} class=${f.sportDays === n ? 'on' : ''} onClick=${() => set({ sportDays: n })}>${n}×</button>`)}</div>`}
        <p class="tr-row-s">Vira a meta de sessões de cada modalidade em cada mesociclo (dá para ajustar depois).</p>
      </div>
      <div class="gb-block">
        <h4>Dieta</h4>
        <${Check} checked=${f.diet} onChange=${(v) => set({ diet: v })}>Planejar as fases da dieta junto (bulking / manutenção / cutting)</${Check}>
        <p class="tr-row-s">O painel avisa quando a fase mudar e você aplica a meta no nutricionista com um toque.</p>
      </div>
      <div class="cl-nav gb-nav">
        <button class="btn" onClick=${onCancel}>Cancelar</button>
        <button class="btn primary grow" onClick=${gen} disabled=${!!err}>Gerar periodização</button>
      </div>
    </div>`;
}

// --- Cabeçalho, gráfico, legenda ------------------------------------------------------------------

function Head({ macro, mut, today }) {
  const n = totalWeeks(macro);
  const w = macroWeek(macro, today);
  return html`
    <div class="mc-head">
      <input class="input mc-name" value=${macro.name} onInput=${(e) => mut((x) => { x.name = e.target.value; })} aria-label="Nome do plano" />
      <div class="mc-head-s">
        <span>${MACRO_GOALS[macro.goal]?.icon} ${MACRO_GOALS[macro.goal]?.label}</span>
        <span>${n} semanas · ${fmtDate(macro.start)} → ${fmtDate(endDate(macro), { year: true })}</span>
        ${macro.event && html`<span class="mc-ev">🏁 ${macro.event.name} · ${fmtDate(macro.event.date)}</span>`}
        ${w && html`<span class="mc-now">Agora: semana ${w.n}</span>`}
      </div>
    </div>`;
}

function Chart({ macro, today, sel, setSel }) {
  const ws = macroWeeks(macro);
  const n = ws.length;
  if (!n) return null;
  const cur = macroWeek(macro, today)?.index ?? -1;
  const pick = sel != null && sel < n ? ws[sel] : ws[Math.max(0, cur)];
  const pts = ws.map((x) => `${x.index + 0.5},${(100 - x.intensity * 88).toFixed(1)}`).join(' ');
  const band = (key, label, val) => {
    const segs = [];
    ws.forEach((x) => { const v = val(x); const last = segs[segs.length - 1]; if (last && last.v === v) last.n++; else segs.push({ v, n: 1, x }); });
    return html`
      <div class="mc-band"><small>${label}</small><div>${segs.map((g, j) => html`<span key=${key + j} style=${`flex:${g.n};${key === 'diet' && g.v ? `--d:${DIETS[g.v].color}` : ''}`} class=${`mc-seg ${key} ${g.v == null || g.v === '' ? 'none' : ''}`} title=${fmtDate(g.x.start)}>${key === 'diet' ? DIETS[g.v]?.short ?? '—' : key === 'phase' ? PHASES[g.v]?.label : key === 'meso' ? g.x.meso.code : PERIODS[g.v]}</span>`)}</div></div>`;
  };
  return html`
    <div class="mc-chart">
      <svg viewBox=${`0 0 ${n} 100`} preserveAspectRatio="none" class="mc-svg" role="img" aria-label="Carga semanal do plano: barras = volume, linha = intensidade">
        ${cur >= 0 && html`<rect x=${cur} y="0" width="1" height="100" class="mc-cur" />`}
        ${ws.map((x) => html`<rect key=${x.index} x=${x.index + 0.14} width="0.72" y=${100 - x.volume * 78} height=${x.volume * 78} fill=${MICROS[x.micro].color} class=${`mc-bar ${pick?.index === x.index ? 'sel' : ''}`} />`)}
        <polyline points=${pts} class="mc-int" vector-effect="non-scaling-stroke" />
        ${ws.map((x) => html`<rect key=${'h' + x.index} x=${x.index} y="0" width="1" height="100" class="mc-hit" onClick=${() => setSel(x.index)} />`)}
      </svg>
      <div class="mc-axis"><span>${fmtDate(macro.start)}</span>${macro.event && html`<span>🏁 ${fmtDate(macro.event.date)}</span>`}<span>${fmtDate(endDate(macro))}</span></div>
      ${band('meso', 'Meso', (x) => x.mesoIndex)}
      ${band('phase', 'Fase', (x) => x.phase)}
      ${band('diet', 'Dieta', (x) => x.diet)}
      ${pick && html`
        <div class="mc-pick" style=${`--mc:${MICROS[pick.micro].color}`}>
          <b>Semana ${pick.n} · ${fmtDate(pick.start)}</b>
          <span>${pick.meso.code} · ${MICROS[pick.micro].label} · ${pick.objective}${pick.diet ? ` · ${DIETS[pick.diet].label}` : ''}</span>
          <span>Volume <b>${Math.round(pick.volume * 100)}%</b> · Intensidade <b>${Math.round(pick.intensity * 100)}%</b></span>
          <small>${MICROS[pick.micro].text}</small>
        </div>`}
    </div>`;
}

function Legend() {
  return html`
    <details class="mc-legend">
      <summary>Legenda dos microciclos</summary>
      ${MICRO_ORDER.map((k) => html`<p key=${k}><i style=${`background:${MICROS[k].color}`}></i><b>${k} · ${MICROS[k].label}</b> — ${MICROS[k].text}</p>`)}
      <p class="tr-row-s">No gráfico, a barra é o volume da semana e a linha, a intensidade. Na sessão de musculação o app aplica a semana: deload no estabilizador/regenerativo, menos séries no polimento e +1 série nos principais no choque.</p>
    </details>`;
}

// --- Planilha (como a do Excel, com células mescladas) ----------------------------------------------

function spans(ws, val) {
  const out = Array(ws.length).fill(0);
  for (let i = 0; i < ws.length;) {
    let j = i;
    while (j + 1 < ws.length && val(ws[j + 1]) === val(ws[i])) j++;
    out[i] = j - i + 1;
    i = j + 1;
  }
  return out;
}

function Table({ macro, today }) {
  const ws = macroWeeks(macro);
  const cur = macroWeek(macro, today)?.index ?? -1;
  const sp = { period: spans(ws, (x) => x.period), diet: spans(ws, (x) => x.diet ?? ''), phase: spans(ws, (x) => x.phase), meso: spans(ws, (x) => x.mesoIndex) };
  return html`
    <div class="mc-tablewrap">
      <table class="mc-table">
        <thead><tr><th>Sem</th><th>Período</th><th>Dieta</th><th>Fase</th><th>Meso</th><th>Micro</th><th>Objetivo</th></tr></thead>
        <tbody>
          ${ws.map((x, i) => html`
            <tr key=${i} class=${i === cur ? 'cur' : ''}>
              <td class="mc-wk"><b>${String(x.n).padStart(2, '0')}</b><small>${fmtDate(x.start)}</small></td>
              ${sp.period[i] > 0 && html`<td rowspan=${sp.period[i]} class="mc-v"><span>${PERIODS[x.period]}</span></td>`}
              ${sp.diet[i] > 0 && html`<td rowspan=${sp.diet[i]} class="mc-v" style=${x.diet ? `--d:${DIETS[x.diet].color}` : ''}><span>${x.diet ? DIETS[x.diet].label : '—'}</span></td>`}
              ${sp.phase[i] > 0 && html`<td rowspan=${sp.phase[i]}>${PHASES[x.phase]?.label}</td>`}
              ${sp.meso[i] > 0 && html`<td rowspan=${sp.meso[i]} class="mc-mcode">${x.meso.code}</td>`}
              <td><span class="mc-mi" style=${`--c:${MICROS[x.micro].color}`}>${x.micro}</span></td>
              <td class=${MICROS[x.micro].deload ? 'mc-dl' : ''}>${x.objective}</td>
            </tr>`)}
        </tbody>
      </table>
    </div>`;
}

// --- Mesociclos --------------------------------------------------------------------------------------

function MesoCard({ s, macro, meso, i, mut, draft, onEdit }) {
  const ws = macroWeeks(macro).filter((x) => x.mesoIndex === i);
  const prog = progOf(s, meso.programId);
  const cycle = (j) => mut((x) => { const m = x.mesos[i]; m.micros[j] = MICRO_ORDER[(MICRO_ORDER.indexOf(m.micros[j]) + 1) % MICRO_ORDER.length]; });
  const tg = meso.targets ?? {};
  const pick = async () => {
    const list = (s.programs ?? []).filter((p) => p.kind !== 'cali' && p.status !== 'done');
    const v = await choiceDialog('Vincular treino', 'Escolha um treino para este mesociclo (ou monte um novo).', [
      { value: '__new', label: 'Montar treino novo para este mesociclo', primary: true },
      ...list.map((p) => ({ value: p.id, label: p.name })),
      ...(meso.programId ? [{ value: '__none', label: 'Desvincular', danger: true }] : []),
    ]);
    if (!v) return;
    if (v === '__new') { buildFor(meso.id); return; }
    update((st) => { const x = st.macro?.mesos.find((q) => q.id === meso.id); if (x) x.programId = v === '__none' ? null : v; syncLinked(st); });
  };
  return html`
    <div class="mc-meso" style=${`--mc:${MICROS[meso.micros.find((m) => m === 'CHO') ?? 'ORD'].color}`}>
      <button class="mc-meso-h" onClick=${onEdit}>
        <span class="mc-code">${meso.code}</span>
        <span class="grow">
          <b>${FOCUS[meso.focus]?.label}</b>
          <small>${PHASES[meso.phase]?.label} · ${meso.micros.length} sem · ${fmtDate(ws[0]?.start ?? macro.start)} → ${fmtDate(ws[ws.length - 1]?.start ?? macro.start)}</small>
        </span>
        ${meso.diet && html`<span class="mc-tag" style=${`--d:${DIETS[meso.diet].color}`}><i></i>${DIETS[meso.diet].short}</span>`}
        <${Icon} name="edit" size="16" />
      </button>
      <div class="mc-micros">${meso.micros.map((m, j) => html`
        <button key=${j} class="mc-micro" style=${`--c:${MICROS[m].color}`} onClick=${() => cycle(j)} title=${`Semana ${ws[j]?.n}: ${MICROS[m].label} (toque para trocar)`}><small>${ws[j]?.n}</small>${m}</button>`)}</div>
      <div class="mc-meso-f">
        <span class="mc-tg">${Object.entries(VALENCES).filter(([k]) => tg[k] > 0).map(([k, v]) => html`<span key=${k}><${Icon} name=${v.icon} size="13" />${tg[k]}×</span>`)}</span>
        ${!draft && FOCUS[meso.focus]?.gen && (prog
          ? html`<button class="btn sm" onClick=${pick}><${Icon} name="train" size="14" />${prog.name.length > 22 ? prog.name.slice(0, 21) + '…' : prog.name}</button>`
          : html`<button class="btn sm" onClick=${pick}><${Icon} name="plus" size="14" />Treino</button>`)}
      </div>
    </div>`;
}

function MesoEdit({ macro, meso, mut, close }) {
  const i = macro.mesos.findIndex((x) => x.id === meso.id);
  const p = (fn) => mut((x) => fn(x.mesos[i]));
  const setWeeks = (n) => p((m) => {
    n = clamp(n, 1, 12);
    if (n > m.micros.length) m.micros.splice(m.micros.length - 1, 0, ...Array(n - m.micros.length).fill('ORD'));
    else m.micros.splice(n - (m.micros.length > 1 ? 1 : 0), m.micros.length - n);
    if (!m.micros.length) m.micros = ['ORD'];
  });
  const move = (d) => mut((x) => { const j = i + d; if (j < 0 || j >= x.mesos.length) return; [x.mesos[i], x.mesos[j]] = [x.mesos[j], x.mesos[i]]; });
  const del = async () => {
    if (macro.mesos.length <= 1) { toast('O plano precisa de pelo menos um mesociclo'); return; }
    if (!(await confirmDialog(`Remover o mesociclo ${meso.code}?`, { ok: 'Remover' }))) return;
    close();
    mut((x) => { x.mesos.splice(i, 1); });
  };
  const ws = macroWeeks(macro).filter((x) => x.mesoIndex === i);
  return html`
    <${Sheet} title=${`Mesociclo ${meso.code}`} onClose=${close} footer=${html`<button class="btn primary block" onClick=${close}>Pronto</button>`}>
      <div class="gb-edit">
        <div class="gb-row2">
          <label><span>Código</span><input class="input" value=${meso.code} maxlength="8" onInput=${(e) => p((m) => { m.code = e.target.value.toUpperCase(); })} /></label>
          <label><span>Semanas</span><span class="gb-step"><button onClick=${() => setWeeks(meso.micros.length - 1)}>−</button><b>${meso.micros.length}</b><button onClick=${() => setWeeks(meso.micros.length + 1)}>+</button></span></label>
        </div>
        <h4>Objetivo</h4>
        <div class="chips">${Object.entries(FOCUS).map(([k, f]) => html`<button key=${k} class=${`chip ${meso.focus === k ? 'on' : ''}`} onClick=${() => p((m) => { m.focus = k; })}>${f.label}</button>`)}</div>
        <h4>Fase</h4>
        <div class="chips">${Object.entries(PHASES).map(([k, f]) => html`<button key=${k} class=${`chip ${meso.phase === k ? 'on' : ''}`} onClick=${() => p((m) => { m.phase = k; })}>${f.label}</button>`)}</div>
        <h4>Dieta</h4>
        <div class="chips">
          ${Object.entries(DIETS).map(([k, d]) => html`<button key=${k} class=${`chip ${meso.diet === k ? 'on' : ''}`} onClick=${() => p((m) => { m.diet = k; })}>${d.label}</button>`)}
          <button class=${`chip ${!meso.diet ? 'on' : ''}`} onClick=${() => p((m) => { m.diet = null; })}>Sem fase</button>
        </div>
        <h4>Microciclos (semana a semana)</h4>
        <div class="mc-wks">${meso.micros.map((m, j) => html`
          <label key=${j} class="mc-wkrow">
            <span><b>S${ws[j]?.n ?? j + 1}</b><small>${ws[j] ? fmtDate(ws[j].start) : ''}</small></span>
            <i style=${`background:${MICROS[m].color}`}></i>
            <select class="input" value=${m} onChange=${(e) => p((x) => { x.micros[j] = e.target.value; })}>
              ${MICRO_ORDER.map((k) => html`<option value=${k}>${k} · ${MICROS[k].label}</option>`)}
            </select>
          </label>`)}</div>
        <div class="chips">
          <button class="chip" onClick=${() => p((m) => { m.micros = microsFor(m.micros.length, 'load'); })}>Padrão carga (choque + recuperação)</button>
          <button class="chip" onClick=${() => p((m) => { m.micros = microsFor(m.micros.length, 'steady'); })}>Estável (sem choque)</button>
          <button class="chip" onClick=${() => p((m) => { m.micros = microsFor(m.micros.length, 'peak'); })}>Polimento + prova</button>
        </div>
        <h4>Metas de sessões por semana</h4>
        <div class="mc-tgs">${Object.entries(VALENCES).map(([k, v]) => html`
          <div class="mc-tgrow" key=${k}>
            <${Icon} name=${v.icon} size="16" /><span class="grow">${v.label}</span>
            <span class="gb-step"><button onClick=${() => p((m) => { m.targets = { ...m.targets, [k]: clamp((m.targets?.[k] ?? 0) - 1, 0, 14) }; })}>−</button><b>${meso.targets?.[k] ?? 0}</b><button onClick=${() => p((m) => { m.targets = { ...m.targets, [k]: clamp((m.targets?.[k] ?? 0) + 1, 0, 14) }; })}>+</button></span>
          </div>`)}</div>
        <h4>Observações</h4>
        <textarea class="input" rows="2" placeholder="Ex.: foco no supino, sem corrida longa" value=${meso.note ?? ''} onInput=${(e) => p((m) => { m.note = e.target.value; })}></textarea>
        <div class="mc-actions">
          <button class="btn sm" onClick=${() => move(-1)} disabled=${i === 0}><${Icon} name="up" size="14" />Antes</button>
          <button class="btn sm" onClick=${() => move(1)} disabled=${i === macro.mesos.length - 1}><${Icon} name="down" size="14" />Depois</button>
          <button class="btn sm ghost tw-danger" onClick=${del}><${Icon} name="trash" size="14" />Remover</button>
        </div>
      </div>
    <//>`;
}
