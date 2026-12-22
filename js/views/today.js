// INÍCIO: painel do projeto do físico. O que fazer hoje, como o projeto anda e o que ajustar.
// Nível e pontos ficam numa linha no fim; a parte gamificada mora na aba Nível.
import { html, useMemo } from '../lib.js';
import { targetsFor, latestWeight, currentBf } from '../store.js';
import { progressReport } from '../insights.js';
import { weightTrend } from '../energy.js';
import { weeklySets } from '../training.js';
import { volumeZone } from '../generator.js';
import { GOALS } from '../calc.js';
import { Icon, Ring, MacroRow, Bar } from '../ui.js';
import { openWeighIn, nextWorkout, startSession } from '../actions.js';
import { BodyMap } from './bodymap.js';
import { sgn } from './musclemap.js';
import { InsightList } from './evolution.js';
import { openAssessment } from './assessment.js';
import { goalProgress, openGoalForm } from './goals.js';
import { CoreBadge } from './core.js';
import { weekDays, weekStart, weekdayShort, fmtDate, num } from '../util.js';
import { go } from '../nav.js';

const greeting = () => { const h = new Date().getHours(); return h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite'; };

export function TodayView({ s, game, today }) {
  const r = useMemo(() => progressReport(s, { days: 28, today }), [s, today]);
  const d = game.today;
  const t = targetsFor(s, today);
  const nw = nextWorkout(s);
  const active = s.sessions.find((x) => x.id === s.activeSessionId && !x.finishedAt);
  const lv = game.level;
  const left = Math.round((t?.kcal ?? 0) - d.tot.kcal);
  return html`
    <div class="stack hm">
      <div class="page-head">
        <div><p class="hm-date">${weekdayShort(today)}, ${fmtDate(today)}</p><h1>${greeting()}, ${s.profile.name.split(' ')[0]}</h1></div>
      </div>

      <section class=${`card hm-train ${active ? 'live' : ''}`}>
        <div class="grow">
          <small>${active ? 'Em andamento' : d.q.train ? 'Treino de hoje feito. Próximo:' : 'Próximo treino'}</small>
          <h2>${active ? active.name : nw ? nw.name : 'Monte sua rotina'}</h2>
          ${!active && nw?.exercises?.length ? html`<p>${nw.exercises.length} exercícios${nw.sessionMin ? `, cerca de ${nw.sessionMin} min` : ''}</p>` : ''}
        </div>
        <button class="btn primary" onClick=${() => (active ? go('treino/sessao') : nw ? startSession(nw, today) : go('treino/montar'))}><${Icon} name=${nw || active ? 'play' : 'plus'} size="16" />${active ? 'Continuar' : nw ? 'Começar' : 'Montar'}</button>
      </section>

      <section class="card">
        <div class="card-title"><h3>Alimentação</h3><button class="btn sm dark" onClick=${() => go('dieta')}><${Icon} name="plus" size="14" />Refeição</button></div>
        <div class="row" style="gap:16px;align-items:center">
          <${Ring} value=${Math.round(d.tot.kcal)} target=${t?.kcal} />
          <div class="stack-sm grow">
            <${MacroRow} label="Prot" color="p" value=${d.tot.p} target=${t?.protein} />
            <${MacroRow} label="Carb" color="c" value=${d.tot.c} target=${t?.carbs} />
            <${MacroRow} label="Gord" color="f" value=${d.tot.f} target=${t?.fat} />
          </div>
        </div>
        ${t && html`<p class="hm-left">${left >= 0 ? html`Restam <b>${num(left)} kcal</b> e <b>${num(Math.max(0, t.protein - d.tot.p))} g</b> de proteína.` : html`<b>${num(-left)} kcal</b> acima da meta de hoje.`}</p>`}
      </section>

      <${Project} s=${s} r=${r} today=${today} />
      <${Week} s=${s} game=${game} today=${today} />
      <${Assess} s=${s} r=${r} />
      <${GoalLine} s=${s} />

      <button class="hm-level" onClick=${() => go('jornada')}>
        <${CoreBadge} level=${lv.level} size=${34} />
        <span class="grow"><b>${lv.name}</b><small>${lv.next ? (lv.missing === 1 ? `Falta 1 requisito para ${lv.next.name}` : `Faltam ${lv.missing} requisitos para ${lv.next.name}`) : 'Densidade máxima'}</small></span>
        <${Icon} name="chev" size="16" />
      </button>
    </div>
  `;
}

function Project({ s, r, today }) {
  const tr = weightTrend(s.weights, today).slice(-28);
  const ys = tr.map((x) => x.trend);
  const lo = Math.min(...ys); const hi = Math.max(...ys);
  const line = tr.length > 6 ? tr.map((x, i) => `${i ? 'L' : 'M'}${((i / (tr.length - 1)) * 100).toFixed(1)},${(28 - ((x.trend - lo) / (hi - lo || 1)) * 24).toFixed(1)}`).join('') : null;
  return html`
    <section class="card hm-proj">
      <div class="card-title"><h3>Projeto: ${GOALS[r.goal]?.label?.toLowerCase()}</h3><span class=${`ev-status s-${r.status.key}`}>${r.status.label}</span></div>
      <div class="hm-weight">
        <button onClick=${() => openWeighIn(today)}><small>Peso (tendência)</small><b>${num(tr[tr.length - 1]?.trend ?? latestWeight(s), 1)}<i> kg</i></b><span>${s.weights.some((w) => w.date === today) ? 'Pesado hoje' : 'Registrar peso'}</span></button>
        ${line && html`<svg viewBox="0 0 100 32" preserveAspectRatio="none" aria-hidden="true"><path d=${line} /></svg>`}
      </div>
      <div class="ev-nums">
        <div><small>Ritmo</small><b>${r.weight?.enough ? sgn(r.weight.now, 2) : '—'}</b><span>kg/sem</span></div>
        <div><small>Plano</small><b>${sgn(r.plan, 2)}</b><span>kg/sem</span></div>
        <div><small>Força</small><b>${r.strength ? sgn(r.strength.pct) : '—'}</b><span>% em 4 sem</span></div>
      </div>
      <${InsightList} r=${r} limit=${2} />
      <button class="link-btn" onClick=${() => go('corpo/evolucao')}>Ver evolução completa</button>
    </section>`;
}

function Week({ s, game, today }) {
  const w = game.thisWeek;
  const sets = weeklySets(s, weekStart(today));
  const any = Object.values(sets).some((v) => v > 0);
  return html`
    <section class="card">
      <div class="card-title"><h3>Semana</h3><span class="small"><b>${w?.trainCount ?? 0}</b> de ${w?.trainTarget} treinos</span></div>
      <div class="hm-week">
        ${weekDays(today).map((k) => { const x = game.days[k]; return html`
          <div key=${k} class=${k === today ? 'now' : k > today ? 'fut' : ''}><small>${weekdayShort(k).slice(0, 3)}</small>
            <i class=${x?.q.train ? 't on' : 't'} title=${x?.q.train ? 'Treinou' : ''}>${x?.q.train && html`<${Icon} name="check" size="14" />`}</i>
            <u class=${x?.tot.kcal >= 800 ? (x.q.kcal ? 'hit' : 'log') : ''} title=${x?.q.kcal ? 'Dieta na meta' : ''}></u></div>`; })}
      </div>
      <p class="hm-key"><span><u class="hit"></u>dieta na meta</span><span><u class="log"></u>dieta registrada</span></p>
      ${any && html`<${BodyMap} cls=${(m) => `z-${volumeZone(m, sets[m] ?? 0)}`} onTap=${() => go('corpo')} legend=${[['z-baixo', 'Pouco'], ['z-manter', 'Manutenção'], ['z-ideal', 'Ideal'], ['z-alto', 'Alto']]} />`}
    </section>`;
}

function Assess({ s, r }) {
  const bf = currentBf(s);
  const ago = r.assessedAgo;
  const due = ago == null || ago >= 28;
  return html`
    <section class="card hm-row">
      <div class="grow"><h3>Avaliação física</h3><p>${ago == null ? 'Comece com peso, cintura e pescoço: leva 3 minutos.' : `${bf != null ? `${num(bf, 1)}% de gordura. ` : ''}${ago === 0 ? 'Feita hoje' : `Há ${ago} ${ago === 1 ? 'dia' : 'dias'}`}${due ? ': hora de medir de novo.' : `, próxima em ${28 - ago}.`}`}</p></div>
      <button class=${`btn sm ${due ? 'dark' : ''}`} onClick=${() => (due ? openAssessment() : go('corpo'))}>${due ? 'Avaliar' : 'Ver mapa'}</button>
    </section>`;
}

function GoalLine({ s }) {
  const open = s.goals.filter((g) => !g.completedAt).slice(0, 2);
  if (!open.length) return html`<section class="card hm-row"><div class="grow"><h3>Meta</h3><p>Dê um número ao projeto: peso, medida ou carga.</p></div><button class="btn sm" onClick=${openGoalForm}>Definir</button></section>`;
  return html`<section class="card hm-goals">${open.map((g) => { const p = goalProgress(s, g); return html`
    <button key=${g.id} onClick=${() => go('corpo/evolucao')}><span class="row-sb"><b>${g.title}</b><small>${p.label}</small></span><${Bar} value=${p.pct * 100} max=${100} cls="sm acc" /></button>`; })}</section>`;
}
