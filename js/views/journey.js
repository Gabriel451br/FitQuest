// JORNADA: nível, histórico de XP, objetivos pessoais e conquistas.
import { RankBadge, rankStyle } from './rank.js';
import { rankLadder, RANK_STYLES } from '../ranks.js';
import { html, useState } from '../lib.js';
import { update, getState, latestWeight, currentBf, allExercises, exerciseById } from '../store.js';
import { xpForLevel, XP, DAILY_QUESTS, WEEKLY_QUESTS, TITLES } from '../game.js';
import { bestE1rm } from '../training.js';
import { Icon, openModal, Sheet, Field, NumInput, Seg, Bar, toast, confirmDialog, Stat, Empty } from '../ui.js';
import { BarChart } from '../charts.js';
import { addDays, weekStart, fmtDate, num, uid, parseKey, dateKey } from '../util.js';

export function JourneyView({ s, game, today }) {
  const lv = game.level;
  const unlocked = game.achievements.filter((a) => a.unlocked).length;
  return html`
    <div class="stack">
      <div class="page-head"><h1>Jornada</h1></div>

      <section class="card accent">
        <div class="hero">
          <div>
            <div class="eyebrow">${lv.title}</div>
            <div class="lvl-big">LV${String(lv.level).padStart(2, '0')}</div>
            <div style="margin-top:8px"><${RankBadge} level=${lv.level} size="lg" /></div>
          </div>
          <div class="right">
            <div class="mono" style="font-size:22px;font-weight:800">${num(game.totalXp)}</div>
            <div class="eyebrow">XP total</div>
          </div>
        </div>
        <div class="xp-bar" style="margin-top:14px"><i style=${`width:${Math.round(lv.pct * 100)}%`}></i><span>${num(lv.need - lv.into)} XP para o LV ${lv.level + 1}</span></div>
        ${lv.rank?.nextLevel && html`<p class="small" style="margin-top:10px;font-weight:600">Próxima graduação: <b class="up">${lv.rank.nextName}</b> no LV ${lv.rank.nextLevel} (${num(xpForLevel(lv.rank.nextLevel) - game.totalXp)} XP)</p>`}
      </section>
      <${RankLadder} s=${s} level=${lv.level} totalXp=${game.totalXp} />

      <div class="grid-4">
        <${Stat} v=${game.streak} unit="d" l="Sequência" />
        <${Stat} v=${game.bestStreak} unit="d" l="Recorde" />
        <${Stat} v=${game.facts.workouts} l="Treinos" />
        <${Stat} v=${game.facts.prs} l="PRs" />
      </div>

      <${XpHistory} game=${game} today=${today} />
      <${Achievements} list=${game.achievements} unlocked=${unlocked} />

      <${XpRules} />
    </div>
  `;
}

function XpHistory({ game, today }) {
  const days = Array.from({ length: 14 }, (_, i) => addDays(today, i - 13));
  const bars = days.map((d) => ({ label: String(parseKey(d).getDate()), value: game.xpByDay[d] ?? 0, hi: d === today }));
  // heatmap 18 semanas
  const start = addDays(weekStart(today), -17 * 7);
  const cells = Array.from({ length: 18 * 7 }, (_, i) => addDays(start, i));
  const lvl = (x) => (x == null ? 'none' : x === 0 ? '' : x < 60 ? 'l1' : x < 140 ? 'l2' : x < 220 ? 'l3' : 'l4');
  return html`
    <section class="card stack-sm">
      <div class="card-title" style="margin:0"><h3 class="up">XP — 14 dias</h3><span class="mono small">${num(days.reduce((a, d) => a + (game.xpByDay[d] ?? 0), 0))} XP</span></div>
      <${BarChart} bars=${bars} unit=" XP" />
      <div class="eyebrow" style="margin-top:6px">Constância — 18 semanas</div>
      <div class="heat" aria-label="Mapa de atividade">
        ${cells.map((d) => html`<i class=${d > today ? 'none' : lvl(game.xpByDay[d] ?? (d < today ? 0 : null))} title=${`${fmtDate(d)}: ${game.xpByDay[d] ?? 0} XP`}></i>`)}
      </div>
    </section>
  `;
}

function XpRules() {
  return html`
    <details class="card">
      <summary style="cursor:pointer;font-weight:700;text-transform:uppercase">Como ganhar XP</summary>
      <dl class="kv" style="margin-top:12px">
        ${DAILY_QUESTS.map((q) => html`<dt>${q.label}</dt><dd>+${q.xp}</dd>`)}
        <dt>Dia perfeito</dt><dd>+${XP.perfect}</dd>
        <dt>Recorde pessoal (PR)</dt><dd>+${XP.pr} cada</dd>
        <dt>Avaliação física (+ fotos)</dt><dd>+${XP.assessment} (+${XP.photos})</dd>
        <dt>Bônus de sequência</dt><dd>+${XP.streakPerDay}/dia (até +${XP.streakPerDay * XP.streakCap})</dd>
        ${WEEKLY_QUESTS.map((q) => html`<dt>Semanal: ${q.label('N')}</dt><dd>+${q.xp}</dd>`)}
        <dt>Objetivo concluído</dt><dd>+${XP.goal}</dd>
      </dl>
      <p class="tiny muted" style="margin-top:10px">O XP é recalculado a partir dos seus registros: editar ou apagar algo ajusta o total. Nada de farm.</p>
    </details>
  `;
}

// Escada de graduações (faixas ou patentes), com a atual destacada.
function RankLadder({ s, level, totalXp }) {
  const [open, setOpen] = useState(false);
  const style = rankStyle(s);
  const ladder = rankLadder(style);
  const curIdx = ladder.findIndex((r, i) => level >= r.from && (i === ladder.length - 1 || level < ladder[i + 1].from));
  const shown = open ? ladder : ladder.slice(Math.max(0, curIdx - 1), curIdx + 3);
  return html`
    <section class="card stack-sm">
      <div class="row-sb">
        <h3 class="up">${style === 'militar' ? 'Patentes' : 'Faixas'}</h3>
        <div class="seg" style="flex:none">
          ${Object.entries(RANK_STYLES).map(([k, v]) => html`<button class=${style === k ? 'on' : ''} style="padding:6px 10px;font-size:12px" onClick=${() => update((st) => { st.settings.rankStyle = k; })}>${v.short}</button>`)}
        </div>
      </div>
      <div class="list rank-ladder">
        ${shown.map((r) => {
          const i = ladder.indexOf(r);
          const cur = i === curIdx;
          return html`
            <div class=${`li ${cur ? 'cur' : i > curIdx ? 'locked' : ''}`} key=${r.name}>
              <${RankBadge} level=${cur ? level : r.from} style=${style} />
              <span class="t grow">${r.name}</span>
              <span class="mono tiny">${cur ? 'VOCÊ' : i > curIdx ? `LV ${r.from} · ${num(Math.max(0, xpForLevel(r.from) - totalXp))} XP` : `LV ${r.from} ✓`}</span>
            </div>`;
        })}
      </div>
      <button class="link-btn small" onClick=${() => setOpen(!open)}>${open ? 'Mostrar menos' : 'Ver todas as graduações'}</button>
      ${style === 'faixa' && html`<p class="tiny muted">Cada faixa tem 4 graus (1 a cada 2 níveis); a preta tem até 6 graus (1 a cada 3 níveis).</p>`}
    </section>
  `;
}

// Conquistas: desbloqueadas + as 3 próximas; o resto fica recolhido.
function Achievements({ list, unlocked }) {
  const [all, setAll] = useState(false);
  const on = list.filter((a) => a.unlocked);
  const off = list.filter((a) => !a.unlocked);
  const shown = all ? [...on, ...off] : [...on, ...off.slice(0, 3)];
  return html`
    <section class="stack-sm">
      <div class="section-head"><h2>Conquistas</h2><span class="tag fill">${unlocked}/${list.length}</span></div>
      <div class="badges">
        ${shown.map((a) => html`
          <div class=${`badge ${a.unlocked ? 'on' : ''}`} key=${a.id} title=${a.desc}>
            <div class="ic">${a.icon}</div>
            <b>${a.name}</b>
            <small>${a.desc}</small>
            <span class="mono tiny" style="margin-top:auto">+${a.xp} XP</span>
          </div>
        `)}
      </div>
      ${off.length > 3 && html`<button class="more-btn" onClick=${() => setAll(!all)}>${all ? 'Mostrar menos' : `Ver todas as conquistas (+${off.length - 3})`}</button>`}
    </section>
  `;
}
