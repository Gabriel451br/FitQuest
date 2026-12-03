// Gasto & metas (estilo MacroFactor): gasto calórico estimado pelos seus dados, check-in a
// cada 14 dias, peso tendência e ritmo de ganho/perda que define as metas.
import { html, useState } from '../lib.js';
import { update, getState, targets, autoTargets, nutritionCheckIn, currentBf } from '../store.js';
import { weightTrend, daysToCheckIn, RATE_OPTIONS, DEFAULT_RATE, SPLITS, CHECKIN_DAYS } from '../energy.js';
import { ACTIVITY, GOALS, kcalFromMacros } from '../calc.js';
import { Icon, openModal, Sheet, Field, NumInput, Seg, toast } from '../ui.js';
import { LineChart } from '../charts.js';
import { addDays, fmtDate, num } from '../util.js';

const pct = (r) => `${r > 0 ? '+' : ''}${String(Math.round(r * 1000) / 10).replace('.', ',')}%`;
const kgw = (v) => `${v > 0 ? '+' : ''}${String(Math.round(v * 100) / 100).replace('.', ',')} kg`;

export function applyCheckIn(prop, today) {
  update((st) => {
    const n = (st.nutrition ??= {});
    n.expenditure = prop.expenditure;
    n.lastCheckIn = today;
    (n.checkIns ??= []).push({
      date: today, prev: prop.prev, expenditure: prop.expenditure, estimate: prop.data.estimate, intake: prop.data.intake,
      dTrend: prop.data.dTrend, span: prop.data.span, logged: prop.data.logged, weighIns: prop.data.weighIns, confidence: prop.data.confidence,
    });
  });
  toast(`Gasto atualizado: ${num(prop.expenditure)} kcal`);
}

// Aviso no Diário quando o check-in está disponível.
export function CheckInBanner({ s, today }) {
  if (!s.profile || daysToCheckIn(s.nutrition, today) > 0) return null;
  const prop = nutritionCheckIn(s, today);
  if (!prop.ok) return null;
  return html`
    <button class="nd-hint ci" onClick=${() => openCheckIn(today)}>
      <span class="grow"><b>Check-in de ${CHECKIN_DAYS} dias disponível</b><span class="tiny">Gasto estimado: ${num(prop.data.estimate)} kcal. Toque para ajustar suas metas.</span></span>
      <${Icon} name="chev" />
    </button>
  `;
}

export function openCheckIn(today) {
  const s = getState();
  const prop = nutritionCheckIn(s, today);
  if (!prop.ok) return toast(prop.data?.reason ?? 'Ainda sem dados suficientes');
  openModal((close) => html`<${CheckIn} s=${s} prop=${prop} today=${today} close=${close} />`);
}

export function EnergyTab({ s, today }) {
  const auto = autoTargets(s);
  const t = targets(s);
  if (!auto) return null;
  const n = s.nutrition ?? {};
  const p = s.profile;
  const due = daysToCheckIn(n, today);
  const prop = nutritionCheckIn(s, today);
  const trend = weightTrend(s.weights, today);
  const tNow = trend.length ? trend[trend.length - 1].trend : null;
  const t14 = trend.length > 14 ? trend[trend.length - 15].trend : trend[0]?.trend;
  const weekly = tNow != null && t14 != null ? ((tNow - t14) / Math.min(14, Math.max(1, trend.length - 1))) * 7 : null;
  const rate = n.rate ?? DEFAULT_RATE[p.goal] ?? 0;
  const setN = (patch) => update((st) => { st.nutrition = { ...(st.nutrition ?? {}), ...patch }; });
  const setGoal = (g) => update((st) => { st.profile.goal = g; st.nutrition = { ...(st.nutrition ?? {}), rate: DEFAULT_RATE[g] }; });
  const rates = RATE_OPTIONS.filter((r) => (p.goal === 'bulk' ? r >= 0 : p.goal === 'maintain' ? Math.abs(r) <= 0.0025 : r <= 0));
  return html`
    <div class="stack">
      <section class="en-card">
        <div class="en-l">Gasto calórico estimado</div>
        <div class="en-big"><b>${num(auto.expenditure)}</b><span>kcal/dia</span></div>
        <p class="small muted">${auto.adaptive
          ? `Estimado pelos seus dados (registro alimentar + peso tendência). Último check-in em ${fmtDate(n.lastCheckIn)}.`
          : `Estimativa inicial pela fórmula (${currentBf(s) != null ? 'Katch-McArdle' : 'Mifflin-St Jeor'} × atividade). A cada ${CHECKIN_DAYS} dias o app recalcula pelo que você comeu e pela mudança do peso.`}</p>
        <div class="en-ci">
          ${due > 0
            ? html`<span>Próximo check-in em <b>${due} dia${due > 1 ? 's' : ''}</b> (${fmtDate(addDays(n.lastCheckIn, CHECKIN_DAYS))})</span>`
            : prop.ok
              ? html`<span class="grow"><b>Check-in disponível</b>${prop.data.historical ? html` <small class="muted">(usando ${fmtDate(prop.data.start)}–${fmtDate(prop.data.end)}, seus dados mais recentes)</small>` : ''}</span><button class="btn primary sm" onClick=${() => openCheckIn(today)}>Ver resultado</button>`
              : html`<span class="small"><b>Check-in aguardando dados:</b> ${prop.data?.reason ?? 'registre peso e alimentação.'}</span>`}
        </div>
      </section>

      <section class="en-card">
        <div class="row-sb"><div class="en-l">Peso tendência</div>${tNow != null && html`<b class="mono">${num(tNow, 1)} kg</b>`}</div>
        ${trend.length > 1
          ? html`<${LineChart} points=${trend.slice(-60).map((x) => ({ date: x.date, y: x.trend }))} unit=" kg" />`
          : html`<p class="small muted">Pese-se de manhã, em jejum, 3 ou mais vezes por semana. A tendência ignora a flutuação diária de água e sal.</p>`}
        ${weekly != null && trend.length > 7 && html`
          <div class="en-row">
            <span>Ritmo real: <b>${kgw(weekly)}/sem</b></span>
            <span>Planejado: <b>${kgw(t.rateKgWeek ?? 0)}/sem</b></span>
          </div>`}
      </section>

      <section class="en-card">
        <div class="en-l">Objetivo e ritmo</div>
        <div class="en-goals">
          ${Object.entries(GOALS).map(([k, g]) => html`<button class=${`chip ${p.goal === k ? 'on' : ''}`} onClick=${() => setGoal(k)}>${g.label}</button>`)}
        </div>
        ${rates.length > 1 && html`
          <div class="en-rates">
            ${rates.map((r) => html`<button class=${`en-rate ${Math.abs(rate - r) < 1e-6 ? 'on' : ''}`} onClick=${() => setN({ rate: r })}><b>${pct(r)}</b><span>${kgw(r * auto.kg)}/sem</span></button>`)}
          </div>`}
        <${Field} label="Distribuição dos macros">
          <${Seg} value=${n.split ?? 'balanced'} onChange=${(v) => setN({ split: v })} options=${Object.entries(SPLITS).map(([k, x]) => [k, x.label])} />
        <//>
        <${Field} label="Proteína">
          <${Seg} value=${n.proteinPerKg ?? GOALS[p.goal].proteinPerKg} onChange=${(v) => setN({ proteinPerKg: v })} options=${[[1.6, '1,6 g/kg'], [1.8, '1,8'], [2, '2,0'], [2.2, '2,2']]} />
        <//>
      </section>

      <section class="en-card">
        <div class="row-sb"><div class="en-l">Metas de hoje</div>${t.manual && html`<span class="tag acc">Manuais</span>`}</div>
        <div class="tw-summary">
          <div><b>${num(t.kcal)}</b><span>kcal</span></div>
          <div><b>${num(t.protein)}</b><span>proteína (g)</span></div>
          <div><b>${num(t.carbs)}</b><span>carbo (g)</span></div>
          <div><b>${num(t.fat)}</b><span>gordura (g)</span></div>
        </div>
        <p class="tiny muted">${num(auto.expenditure)} kcal de gasto ${auto.deltaKcal >= 0 ? '+' : '−'} ${num(Math.abs(auto.deltaKcal))} kcal do ritmo · fibra ${num(t.fiber)} g · água ${num(t.water)} ml</p>
      </section>

      ${(n.checkIns ?? []).length > 0 && html`
        <details class="fold"><summary><span>Histórico de check-ins</span></summary>
          <div class="tr-list">
            ${[...n.checkIns].reverse().map((c) => html`
              <div class="tr-row"><span class="tr-row-main static">
                <span class="tr-row-t">${fmtDate(c.date)} · ${num(c.expenditure)} kcal</span>
                <span class="tr-row-s">Comeu ${num(c.intake)} kcal/dia · tendência ${kgw(c.dTrend)} em ${c.span} dias → dados ${num(c.estimate)} kcal (antes ${num(c.prev)})</span>
              </span></div>`)}
          </div>
        </details>`}

      <details class="fold"><summary><span>Ponto de partida e metas manuais</span></summary>
        <div class="stack-sm" style="padding:12px 2px">
          <${Field} label="Nível de atividade (só para a estimativa inicial)">
            <select class="input" value=${p.activity} onChange=${(e) => update((st) => { st.profile.activity = e.target.value; })}>
              ${Object.entries(ACTIVITY).map(([k, a]) => html`<option value=${k}>${a.label} — ${a.hint}</option>`)}
            </select>
          <//>
          <p class="tiny muted">Fórmula: TMB ${num(auto.bmr)} kcal × ${ACTIVITY[p.activity].factor} = ${num(auto.tdee)} kcal.${auto.adaptive ? html` <button class="link-btn" onClick=${() => setN({ expenditure: null, lastCheckIn: null })}>Voltar a usar a fórmula</button>` : ''}</p>
          <${ManualTargets} s=${s} auto=${auto} />
        </div>
      </details>

      <details class="fold"><summary><span>Como o app calcula seu gasto</span></summary>
        <ul class="tw-bullets">
          <li>Gasto real = o que você comeu − a energia que virou ou saiu do corpo (cada kg ≈ 7.700 kcal).</li>
          <li>O peso do dia a dia oscila com água, sal e intestino. Por isso usamos o <b>peso tendência</b>, uma média móvel.</li>
          <li>A cada ${CHECKIN_DAYS} dias o app compara a média de calorias registradas com a mudança do peso tendência e atualiza o gasto. Quanto mais dias registrados e pesagens, mais ele confia nos dados.</li>
          <li>As metas = gasto + o ritmo que você escolheu. Se a dieta não estiver funcionando, o check-in corrige sozinho.</li>
          <li>Para funcionar: registre tudo o que come (pelo menos 7 de 14 dias) e pese-se 3+ vezes por semana.</li>
        </ul>
      </details>
    </div>
  `;
}

function CheckIn({ s, prop, today, close }) {
  const d = prop.data;
  const auto = autoTargets(s);
  const newKcal = Math.round((auto.kcal + prop.expenditure - auto.expenditure) / 10) * 10;
  return html`
    <${Sheet} title="Check-in" onClose=${close} footer=${html`<button class="btn primary block" onClick=${() => { applyCheckIn(prop, today); close(); }}>Aplicar novo gasto</button>`}>
      <p class="small muted">${fmtDate(d.start)} a ${fmtDate(d.end)} · ${d.logged} dias registrados · ${d.weighIns} pesagens</p>
      <div class="tw-summary">
        <div><b>${num(d.intake)}</b><span>kcal/dia comidas</span></div>
        <div><b>${kgw(d.dTrend)}</b><span>peso tendência</span></div>
        <div><b>${num(d.estimate)}</b><span>gasto pelos dados</span></div>
      </div>
      <div class="en-cmp">
        <div><small>Gasto em uso</small><b>${num(prop.prev)}</b></div>
        <${Icon} name="chev" />
        <div><small>Novo gasto</small><b>${num(prop.expenditure)}</b></div>
      </div>
      <p class="small">Meta de calorias passa de <b>${num(auto.kcal)}</b> para <b>${num(newKcal)} kcal</b> (${prop.change >= 0 ? '+' : ''}${num(prop.change)}).
      ${d.confidence < 0.8 ? ' Com poucos dados, o ajuste foi parcial — registre mais dias para o próximo check-in ser mais preciso.' : ''}</p>
    <//>
  `;
}

function ManualTargets({ s, auto }) {
  const [m, setM] = useState(s.manualTargets ?? { protein: auto.protein, carbs: auto.carbs, fat: auto.fat, water: auto.water });
  return html`
    <div class="stack-sm">
      <p class="small muted">Use se um nutricionista definiu seus macros. Enquanto ativas, os check-ins não mudam suas metas.</p>
      <div class="grid-3">
        <${Field} label="Prot (g)"><${NumInput} value=${m.protein} onInput=${(v) => setM({ ...m, protein: v })} /><//>
        <${Field} label="Carb (g)"><${NumInput} value=${m.carbs} onInput=${(v) => setM({ ...m, carbs: v })} /><//>
        <${Field} label="Gord (g)"><${NumInput} value=${m.fat} onInput=${(v) => setM({ ...m, fat: v })} /><//>
      </div>
      <div class="row">
        <span class="mono small grow">= ${num(kcalFromMacros(m.protein || 0, m.carbs || 0, m.fat || 0))} kcal</span>
        ${s.manualTargets && html`<button class="btn sm" onClick=${() => update((st) => { st.manualTargets = null; })}>Usar automáticas</button>`}
        <button class="btn sm dark" onClick=${() => { update((st) => { st.manualTargets = { ...m, kcal: kcalFromMacros(m.protein || 0, m.carbs || 0, m.fat || 0) }; }); toast('Metas manuais ativas'); }}>Salvar manuais</button>
      </div>
    </div>
  `;
}
