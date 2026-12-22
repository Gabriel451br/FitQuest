// NÍVEL: densidade (materiais), requisitos do próximo nível, contratos e marcas.
import { html, useState } from '../lib.js';
import { update, getState, exerciseById } from '../store.js';
import { LEVELS, PILLARS, POINTS, CONTRACTS, startContract } from '../density.js';
import { CoreBadge, Radar } from './core.js';
import { Icon, openModal, Sheet, Seg, Bar, toast, confirmDialog } from '../ui.js';
import { fmtDate, num, dateKey } from '../util.js';
import { go } from '../nav.js';

const FIX = { forca: ['Ver força no mapa', 'corpo'], forma: ['Ver evolução', 'corpo/evolucao'], medidas: ['Ver medidas', 'corpo'], nutricao: ['Abrir dieta', 'dieta'], constancia: ['Abrir treino', 'treino'] };
const val = (r, v) => (r.key === 'pontos' ? num(v) : r.unit ? num(v) : num(v, 1));

export function JourneyView({ s, game, today }) {
  const lv = game.level;
  return html`
    <div class="stack">
      <div class="page-head"><h1>Nível</h1><button class="btn sm" onClick=${openRules}>Como funciona</button></div>

      <section class="card dn-hero">
        <${CoreBadge} level=${lv.level} size=${112} />
        <div class="grow">
          <small>Nível ${lv.level} de ${LEVELS.length}</small>
          <h2>${lv.name}</h2>
          <p>${lv.density} g/cm³</p>
        </div>
        <div class="dn-prog"><div class="row-sb"><span>${lv.next ? `Rumo a ${lv.next.name}` : 'Densidade máxima'}</span><b>${Math.floor(lv.pct * 100)}%</b></div><${Bar} value=${lv.pct * 100} max=${100} cls="acc" /></div>
      </section>

      ${lv.next && html`
        <section class="card">
          <div class="card-title"><h3>Para virar ${lv.next.name}</h3><span class="small muted">${lv.reqs.length - lv.missing} de ${lv.reqs.length}</span></div>
          <div class="dn-reqs">
            ${lv.reqs.map((r) => html`
              <div class=${`dn-req ${r.ok ? 'met' : ''}`} key=${r.key}>
                <span class="dn-ck">${r.ok && html`<${Icon} name="check" size="13" />`}</span>
                <div class="grow">
                  <div class="row-sb"><b>${r.label}</b><span class="mono">${val(r, r.have)} / ${val(r, r.need)}${r.unit ? ' sem' : ''}</span></div>
                  ${!r.ok && html`<${Bar} value=${r.have} max=${r.need} cls="sm acc" />
                    <p>${r.hint}</p>
                    ${FIX[r.key] && html`<button class="link-btn" onClick=${() => go(FIX[r.key][1])}>${FIX[r.key][0]}</button>`}`}
                </div>
              </div>`)}
          </div>
        </section>`}

      <section class="card">
        <h3>Seu núcleo</h3>
        <${Radar} pillars=${game.pillars} need=${lv.next?.req} />
        <p class="small muted center">Notas de 0 a 5.${lv.next ? ` O tracejado é o mínimo para ${lv.next.name}.` : ''}</p>
      </section>

      <${Contract} s=${s} game=${game} today=${today} />

      <section class="stack-sm">
        <div class="section-head"><h2>Materiais</h2></div>
        <div class="dn-mats">${LEVELS.map((l) => html`
          <div key=${l.level} class=${l.level === lv.level ? 'cur' : l.level > lv.level ? 'off' : ''}>
            <${CoreBadge} level=${l.level} size=${46} /><b>${l.name}</b><small>${l.density}</small>
          </div>`)}</div>
      </section>

      <${Marks} list=${game.achievements} />
      <${Ledger} game=${game} />
    </div>
  `;
}

// --- Contratos ----------------------------------------------------------------------------------

function Contract({ s, game, today }) {
  const c = s.contract;
  const st = game.contract;
  if (!c || !st) return html`
    <section class="card dn-contract">
      <h3>Contrato</h3>
      <p class="small muted">Um desafio por vez, com prazo e resultado medido. Cumpriu, ganha pressão. Não cumpriu, não perde nada.</p>
      <button class="btn dark" onClick=${openContracts}>Escolher contrato</button>
    </section>`;
  const C = CONTRACTS[c.key];
  const claim = () => { update((x) => { (x.contractsDone ??= []).push({ key: c.key, label: C.label, date: dateKey(), pts: C.pts, pillar: C.pillar }); x.contract = null; }); toast(`Contrato cumprido: +${C.pts} de pressão`, 'xp'); };
  const drop = async () => { if (st.over || (await confirmDialog('Encerrar este contrato? Você pode assinar outro em seguida.', { ok: 'Encerrar' }))) update((x) => { x.contract = null; }); };
  return html`
    <section class="card dn-contract">
      <div class="card-title"><h3>${C.label}</h3><span class="small muted">${st.met ? 'Cumprido' : st.left ? `${st.left} ${st.left === 1 ? 'dia' : 'dias'}` : 'No prazo final'}</span></div>
      <${Bar} value=${st.pct * 100} max=${100} cls="acc" />
      <p>${st.label}</p>
      ${st.met ? html`<button class="btn primary" onClick=${claim}>Receber ${C.pts} de pressão</button>`
        : st.over ? html`<p class="small muted">O prazo acabou. Fica o progresso; tente outro.</p><button class="btn" onClick=${drop}>Escolher outro</button>`
          : html`<button class="link-btn" onClick=${drop}>Encerrar contrato</button>`}
    </section>`;
}

function openContracts() {
  openModal((close) => html`<${ContractSheet} close=${close} />`);
}
function ContractSheet({ close }) {
  const s = getState();
  const [lift, setLift] = useState(null);
  const sign = (key, l = null) => {
    const c = startContract(s, key, dateKey(), l);
    if (!c) { toast(key === 'forca' ? 'Registre esse levantamento nos últimos 90 dias primeiro' : 'Faça uma avaliação com essa medida primeiro'); return; }
    update((x) => { x.contract = c; });
    close();
    toast('Contrato assinado');
  };
  return html`
    <${Sheet} title="Escolher contrato" onClose=${close}>
      <div class="dn-clist">
        ${Object.entries(CONTRACTS).map(([k, C]) => html`
          <div key=${k}>
            <div class="row-sb"><b>${C.label}</b><span class="mono small">+${C.pts}</span></div>
            <p>${C.desc} Prazo: ${C.weeks} semanas.</p>
            ${C.pick && lift === k ? html`<div class="chips">${C.pick.map((id) => html`<button class="chip" onClick=${() => sign(k, id)}>${exerciseById(s, id).name}</button>`)}</div>`
              : html`<button class="btn sm" onClick=${() => (C.pick ? setLift(k) : sign(k))}>Assinar</button>`}
          </div>`)}
      </div>
    <//>`;
}

// --- Marcas e extrato --------------------------------------------------------------------------

const GROUP = { ...Object.fromEntries(Object.entries(PILLARS).map(([k, p]) => [k, p.label])), cardio: 'Cardio', contratos: 'Contratos' };
function Marks({ list }) {
  const [all, setAll] = useState(false);
  const on = list.filter((a) => a.unlocked);
  const off = list.filter((a) => !a.unlocked);
  const shown = all ? list : [...on, ...off.slice(0, Math.max(2, 4 - (on.length % 2)))];
  return html`
    <section class="stack-sm">
      <div class="section-head"><h2>Marcas</h2><span class="small muted">${on.length} de ${list.length}</span></div>
      <div class="dn-marks">
        ${shown.map((a) => html`<div class=${a.unlocked ? 'on' : ''} key=${a.id}><i>${a.icon}</i><div><b>${a.name}</b><small>${a.desc}</small><em>${GROUP[a.pillar]}</em></div></div>`)}
      </div>
      <button class="more-btn" onClick=${() => setAll(!all)}>${all ? 'Mostrar menos' : 'Ver todas as marcas'}</button>
    </section>`;
}

function Ledger({ game }) {
  const [n, setN] = useState(6);
  const ev = game.events;
  return html`
    <section class="card">
      <div class="card-title"><h3>Pressão</h3><b class="mono">${num(game.totalXp)}</b></div>
      ${ev.length ? html`<div class="ev-rows static">${ev.slice(0, n).map((e, i) => html`<div key=${i}><span class="grow">${e.label}</span><small>${fmtDate(e.date)}</small><b>+${e.pts}</b></div>`)}</div>` : html`<p class="small muted">Conclua um treino para começar.</p>`}
      ${ev.length > n && html`<button class="link-btn" onClick=${() => setN(n + 20)}>Ver mais</button>`}
    </section>`;
}

function openRules() {
  openModal((close) => html`
    <${Sheet} title="Como funciona" onClose=${close}>
      <div class="dn-rules">
        <p>Cada nível é um material mais denso. Para subir, você precisa de <b>pressão</b> e de todos os <b>requisitos</b>. Treinar muito sem ficar mais forte não basta, e ser forte sem constância também não.</p>
        <h4>Requisitos</h4>
        <dl>${Object.values(PILLARS).map((p) => html`<dt>${p.label}</dt><dd>${p.desc}</dd>`)}</dl>
        <h4>O que gera pressão</h4>
        <div class="ev-rows static">
          ${[['Treino concluído (1 por dia)', POINTS.train], ['Semana de treino completa', POINTS.trainWeek], ['Semana de dieta na meta', POINTS.dietWeek], [`Recorde pessoal (até ${POINTS.prWeekCap} por semana)`, POINTS.pr], ['Avaliação física (1 a cada 3 semanas)', POINTS.assessment], ['Meta com número batida', POINTS.goal], ['Cada grau num levantamento', POINTS.gradeLift], ['Cada grau num grupo muscular', POINTS.gradeMeasure], ['Contrato cumprido', '350 a 500']].map(([l, p]) => html`<div><span class="grow">${l}</span><b>${typeof p === 'number' ? `+${p}` : p}</b></div>`)}
        </div>
        <p class="small muted">O nível alcançado não cai. A força usa sua melhor marca registrada em treino, com o peso corporal daquele dia; 1RM digitado à mão não conta.</p>
      </div>
    <//>`);
}

export function openLevelUp(level) {
  const L = LEVELS[level - 1];
  openModal((close) => html`
    <${Sheet} title="Novo nível" onClose=${close} footer=${html`<button class="btn primary block" onClick=${() => { close(); go('jornada'); }}>Ver meu nível</button>`}>
      <div class="dn-up"><${CoreBadge} level=${level} size=${168} /><h2>${L.name}</h2><p>Nível ${level}. ${L.density} g/cm³.</p></div>
    <//>`);
}
