// Gasto & metas (estilo MacroFactor): gasto calórico estimado pelos seus dados, check-in a
// cada 14 dias, peso tendência e ritmo de ganho/perda que define as metas.
import { html, useState } from '../lib.js';
import { update, getState, targets, autoTargets, nutritionCheckIn, currentBf } from '../store.js';
import { weightTrend, daysToCheckIn, RATE_OPTIONS, DEFAULT_RATE, SPLITS, CHECKIN_DAYS, formulaLabel, formulaExpenditure, nutritionTargets, cycleTargets } from '../energy.js';
import { GOALS, kcalFromMacros, BMR_FORMULAS, bmrBy, recommendFormula, ROUTINES, TRAIN_KINDS, trainingKcalDay, recommendProtein, age, bmi } from '../calc.js';
import { Icon, openModal, Sheet, Field, NumInput, Seg, toast } from '../ui.js';
import { LineChart } from '../charts.js';
import { addDays, fmtDate, num } from '../util.js';
import { go } from '../nav.js';

const pct = (r) => `${r > 0 ? '+' : ''}${String(Math.round(r * 10000) / 100).replace('.', ',')}%`;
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
  const setGoal = (g) => update((st) => { st.profile.goal = g; st.nutrition = { ...(st.nutrition ?? {}), rate: DEFAULT_RATE[g], kcalPct: null }; });
  const rates = RATE_OPTIONS.filter((r) => (p.goal === 'bulk' ? r >= 0 : p.goal === 'maintain' ? Math.abs(r) <= 0.0025 : p.goal === 'recomp' ? r <= 0 : r < 0));
  return html`
    <div class="stack">
      <section class="en-card">
        <div class="en-l">Gasto calórico estimado</div>
        <div class="en-big"><b>${num(auto.expenditure)}</b><span>kcal/dia</span></div>
        <p class="small muted">${auto.adaptive
          ? `Estimado pelos seus dados (registro alimentar + peso tendência). Último check-in em ${fmtDate(n.lastCheckIn)}.`
          : `Estimativa inicial: TMB de ${num(auto.bmr)} kcal (${formulaLabel(auto.formula.formula)}) ${auto.formula.detailed ? `+ rotina ${num(auto.formula.routineKcal)} + treino ${num(auto.formula.trainKcal)}` : '× nível de atividade'}. A cada ${CHECKIN_DAYS} dias o app recalcula pelo que você comeu e pela mudança do peso.`}</p>
        <button class="btn sm dark" style="align-self:flex-start" onClick=${openCalculator}><${Icon} name="target" size="14" />Calcular minhas metas</button>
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
        <div class="row-sb"><div class="en-l">Metas</div>${t.manual ? html`<span class="tag acc">Manuais</span>` : html`<span class="small muted">${GOALS[p.goal].label} · ${pct(t.rate)}/sem</span>`}</div>
        <div class="tw-summary">
          <div><b>${num(t.kcal)}</b><span>kcal</span></div>
          <div><b>${num(t.protein)}</b><span>proteína (g)</span></div>
          <div><b>${num(t.carbs)}</b><span>carbo (g)</span></div>
          <div><b>${num(t.fat)}</b><span>gordura (g)</span></div>
        </div>
        ${!t.manual && html`<${TargetBreakdown} t=${t} kg=${auto.kg} />`}
        ${!t.manual && n.cycle?.on && html`<${CycleTable} t=${t} cycle=${n.cycle} />`}
        <p class="tiny muted">Fibra ${t.fiberRange ? `${t.fiberRange[0]} a ${t.fiberRange[1]}` : num(t.fiber)} g · água ${num(t.water)} ml</p>
      </section>

      <section class="en-card">
        <div class="en-l">Ajuste rápido</div>
        <div class="en-goals">
          ${Object.entries(GOALS).map(([k, g]) => html`<button class=${`chip ${p.goal === k ? 'on' : ''}`} onClick=${() => setGoal(k)}>${g.label}</button>`)}
        </div>
        ${n.kcalPct != null ? html`<p class="small">Objetivo em % do gasto: <b>${pct(n.kcalPct)}</b>. <button class="link-btn" onClick=${() => setN({ kcalPct: null })}>Usar ritmo por semana</button></p>` : rates.length > 1 && html`
          <div class="en-rates">
            ${rates.map((r) => html`<button class=${`en-rate ${Math.abs(rate - r) < 1e-6 ? 'on' : ''}`} onClick=${() => setN({ rate: r })}><b>${pct(r)}</b><span>${kgw(r * auto.kg)}/sem</span></button>`)}
          </div>`}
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

      <details class="fold"><summary><span>Metas manuais e fórmula</span></summary>
        <div class="stack-sm" style="padding:12px 2px">
          ${auto.adaptive && html`<p class="small muted">A fórmula daria ${num(auto.tdee)} kcal. <button class="link-btn" onClick=${() => setN({ expenditure: null, lastCheckIn: null })}>Voltar a usar a fórmula</button></p>`}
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

// De onde vem cada número: calorias por macro, g/kg e kcal/kg.
function TargetBreakdown({ t, kg }) {
  const rows = [['p', t.protein, 4], ['c', t.carbs, 4], ['f', t.fat, 9]];
  const tot = rows.reduce((a, [, g, k]) => a + g * k, 0) || 1;
  return html`
    <div class="en-split" role="img" aria-label="Divisão das calorias">${rows.map(([c, g, k]) => html`<i class=${c} style=${`flex:${g * k}`}>${Math.round((g * k * 100) / tot)}%</i>`)}</div>
    <div class="en-row">
      <span>Prot <b>${num(t.protein / kg, 1)} g/kg</b></span><span>Carbo <b>${num(t.carbs / kg, 1)} g/kg</b></span><span>Gord <b>${num(t.fat / kg, 1)} g/kg</b></span><span><b>${num(t.kcal / kg, 1)}</b> kcal/kg</span>
    </div>
    <p class="small muted">${num(t.expenditure)} de gasto ${t.deltaKcal >= 0 ? '+' : '−'} ${num(Math.abs(t.deltaKcal))} de ${t.deltaKcal >= 0 ? 'superávit' : 'déficit'} (${kgw(t.rateKgWeek)}/semana)${t.floored ? '. Travado no mínimo seguro de calorias.' : ''}</p>`;
}

function CycleTable({ t, cycle }) {
  const pickDow = (train) => [0, 1, 2, 3, 4, 5, 6].find((d) => cycle.dows.includes(d) === train);
  if (!cycle.dows?.length || cycle.dows.length === 7) return null;
  return html`<div class="en-cycle">${[[true, 'Treino'], [false, 'Descanso']].map(([tr, l]) => {
    const x = cycleTargets(t, cycle, pickDow(tr));
    return html`<div><span>${l}</span><b>${num(x.kcal)} kcal</b><small>${num(x.carbs)} g de carbo</small></div>`;
  })}</div>`;
}

// --- Calculadora: os 5 passos de um planejamento dietético ----------------------------------

export function openCalculator() {
  openModal((close) => html`<${Calculator} close=${close} />`);
}

const PCTS = { cut: [-0.3, -0.25, -0.2, -0.15, -0.1], recomp: [-0.15, -0.1, -0.05, 0], maintain: [-0.05, 0, 0.05], bulk: [0.05, 0.1, 0.15, 0.2] };
const DOW = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];

function Calculator({ close }) {
  const s = getState();
  const p = s.profile;
  const n0 = s.nutrition ?? {};
  const base = autoTargets(s);
  const kg = base.kg;
  const bf = base.bf;
  const ageY = age(p.birthYear);
  const rec = recommendFormula({ sex: p.sex, kg, height: p.height, bf, trainDays: p.trainDays });
  const prot = (goal) => recommendProtein({ goal, bf, sex: p.sex, ageYears: ageY, trainDays: p.trainDays });
  const [step, setStep] = useState(0);
  const [v, setV] = useState(() => ({
    formula: n0.formula && bmrBy(n0.formula, { sex: p.sex, kg, height: p.height, ageYears: ageY, bf }) ? n0.formula : rec.key,
    routine: n0.routine ?? 'leve', training: n0.training ?? [{ kind: 'musculacao', days: p.trainDays ?? 4, min: 60 }],
    useData: n0.expenditure != null, goal: p.goal, mode: n0.kcalPct != null ? 'pct' : 'rate', rate: n0.rate ?? DEFAULT_RATE[p.goal] ?? 0, kcalPct: n0.kcalPct ?? { cut: -0.2, recomp: -0.1, maintain: 0, bulk: 0.1 }[p.goal],
    protBase: n0.proteinBase ?? 'kg', perKg: n0.proteinPerKg ?? prot(p.goal).perKg, fatMode: n0.fatPerKg ? 'kg' : 'pct', split: n0.split ?? 'balanced', fatPerKg: n0.fatPerKg ?? 0.8,
    cycle: n0.cycle ?? { on: false, boost: 0.15, dows: [1, 2, 4, 5] },
  }));
  const set = (patch) => setV((o) => ({ ...o, ...patch }));
  const d = { sex: p.sex, kg, height: p.height, ageYears: ageY, bf };
  const f = formulaExpenditure({ ...d, formula: v.formula, routine: v.routine, training: v.training, trainDays: p.trainDays });
  const exp = v.useData ? n0.expenditure : f.tdee;
  const t = nutritionTargets({ sex: p.sex, kg, bf, goal: v.goal, expenditure: exp, rate: v.rate, kcalPct: v.mode === 'pct' ? v.kcalPct : null, proteinPerKg: v.perKg, proteinBase: v.protBase, split: v.split, fatPerKg: v.fatMode === 'kg' ? v.fatPerKg : null });
  const rates = RATE_OPTIONS.filter((r) => (v.goal === 'bulk' ? r > 0 : v.goal === 'maintain' ? Math.abs(r) <= 0.0025 : r < 0 || (v.goal === 'recomp' && r === 0)));
  const pickGoal = (g) => set({ goal: g, rate: DEFAULT_RATE[g], kcalPct: { cut: -0.2, recomp: -0.1, maintain: 0, bulk: 0.1 }[g], perKg: v.protBase === 'lean' ? v.perKg : prot(g).perKg });
  const save = () => {
    update((st) => {
      st.profile.goal = v.goal;
      st.manualTargets = null;
      st.nutrition = { ...(st.nutrition ?? {}), formula: v.formula, routine: v.routine, training: v.training, rate: v.mode === 'rate' ? v.rate : t.rate, kcalPct: v.mode === 'pct' ? v.kcalPct : null, proteinPerKg: v.perKg, proteinBase: v.protBase, split: v.split, fatPerKg: v.fatMode === 'kg' ? v.fatPerKg : null, cycle: v.cycle, ...(v.useData ? {} : { expenditure: null, lastCheckIn: null }) };
    });
    toast(`Meta: ${num(t.kcal)} kcal`);
    close();
  };
  const setTr = (i, patch) => set({ training: v.training.map((x, j) => (j === i ? { ...x, ...patch } : x)) });
  const names = ['Metabolismo', 'Gasto', 'Objetivo', 'Macros', 'Resumo'];
  const pages = [
    () => html`
      <div class="en-facts"><span>${num(kg, 1)} kg</span><span>${p.height} cm</span><span>${ageY} anos</span><span>IMC ${num(bmi(kg, p.height), 1)}</span>${bf != null ? html`<span>${num(bf, 1)}% gordura</span><span>${num(kg * (1 - bf / 100), 1)} kg magros</span>` : html`<button class="link-btn" onClick=${() => { close(); go('corpo'); }}>Avaliar % de gordura</button>`}</div>
      <p class="small">Quanto seu corpo gasta em repouso. ${rec.why}</p>
      <div class="en-formulas">${Object.entries(BMR_FORMULAS).map(([k, x]) => {
        const val = bmrBy(k, d);
        return html`<button class=${v.formula === k ? 'on' : ''} disabled=${val == null} aria-pressed=${v.formula === k} onClick=${() => set({ formula: k })}>
          <span class="grow"><b>${x.label}</b>${k === rec.key && html` <em>indicada</em>`}<small>${x.who}</small></span><b class="mono">${val == null ? 'precisa de %' : num(val)}</b></button>`;
      })}</div>`,
    () => html`
      ${n0.expenditure != null && html`<${Field} label="De onde vem o gasto"><${Seg} value=${v.useData ? 'd' : 'f'} onChange=${(x) => set({ useData: x === 'd' })} options=${[['d', `Meus dados: ${num(n0.expenditure)}`], ['f', `Fórmula: ${num(f.tdee)}`]]} /><//>`}
      <h3>Seu dia fora do treino</h3>
      <div class="pw-styles">${Object.entries(ROUTINES).map(([k, x]) => html`<button class=${`pw-style ${v.routine === k ? 'on' : ''}`} onClick=${() => set({ routine: k })}><b>${x.label}</b><span>${x.hint}</span></button>`)}</div>
      <h3>Treinos da semana</h3>
      ${v.training.map((x, i) => html`<div class="en-train" key=${i}>
        <select class="input" value=${x.kind} onChange=${(e) => setTr(i, { kind: e.target.value })}>${Object.entries(TRAIN_KINDS).map(([k, y]) => html`<option value=${k}>${y.label}</option>`)}</select>
        <${NumInput} value=${x.days} onInput=${(y) => setTr(i, { days: Math.min(14, y || 0) })} unit="x" step="1" />
        <${NumInput} value=${x.min} onInput=${(y) => setTr(i, { min: y || 0 })} unit="min" step="5" />
        <button class="x-btn" aria-label="Remover" onClick=${() => set({ training: v.training.filter((_, j) => j !== i) })}>×</button></div>`)}
      <button class="btn sm" style="align-self:flex-start" onClick=${() => set({ training: [...v.training, { kind: 'cardio', days: 2, min: 30 }] })}><${Icon} name="plus" size="14" />Outra atividade</button>
      <div class="en-sum"><div><span>Repouso</span><b>${num(f.bmr)}</b></div><div><span>Rotina</span><b>+${num(f.routineKcal)}</b></div><div><span>Treino</span><b>+${num(trainingKcalDay(v.training, kg))}</b></div><div class="tot"><span>Gasto total</span><b>${num(f.tdee)}</b></div></div>
      <p class="tiny muted">Equivale a um fator de atividade de ${num(f.factor, 2)}.${v.useData ? ' Como você já tem check-in, o app segue usando o gasto medido.' : ''}</p>`,
    () => html`
      <div class="en-goals">${Object.entries(GOALS).map(([k, g]) => html`<button class=${`chip ${v.goal === k ? 'on' : ''}`} onClick=${() => pickGoal(k)}>${g.label}</button>`)}</div>
      <${Seg} value=${v.mode} onChange=${(x) => set({ mode: x })} options=${[['rate', 'Ritmo por semana'], ['pct', '% do gasto']]} />
      ${v.mode === 'rate'
        ? html`<div class="en-rates">${rates.map((r) => html`<button class=${`en-rate ${Math.abs(v.rate - r) < 1e-6 ? 'on' : ''}`} onClick=${() => set({ rate: r })}><b>${pct(r)}</b><span>${kgw(r * kg)}/sem</span></button>`)}</div>`
        : html`<div class="en-rates">${PCTS[v.goal].map((r) => html`<button class=${`en-rate ${Math.abs(v.kcalPct - r) < 1e-6 ? 'on' : ''}`} onClick=${() => set({ kcalPct: r })}><b>${pct(r)}</b><span>${num(exp * (1 + r))}</span></button>`)}</div>`}
      <div class="en-sum"><div><span>Gasto</span><b>${num(exp)}</b></div><div><span>${t.deltaKcal >= 0 ? 'Superávit' : 'Déficit'}</span><b>${t.deltaKcal >= 0 ? '+' : '−'}${num(Math.abs(t.deltaKcal))}</b></div><div class="tot"><span>Consumo</span><b>${num(t.kcal)}</b></div></div>
      <p class="small muted">Previsão: ${kgw(t.rateKgWeek)} por semana, ${kgw(t.rateKgWeek * 4)} em 4 semanas.${Math.abs(t.rate) > 0.0085 && t.rate < 0 ? ' Ritmo agressivo: use por no máximo 4 a 6 semanas.' : ''}</p>`,
    () => html`
      <${Field} label="Proteína" hint=${v.protBase === 'kg' ? `Sugestão: ${num(prot(v.goal).perKg, 1)} g/kg, porque ${prot(v.goal).why}.` : 'Por kg de massa magra, a faixa útil é 2,2 a 3,1 g.'}>
        <div class="stack-sm">
          ${bf != null && html`<${Seg} value=${v.protBase} onChange=${(x) => set({ protBase: x, perKg: x === 'lean' ? 2.6 : prot(v.goal).perKg })} options=${[['kg', 'por kg de peso'], ['lean', 'por kg de massa magra']]} />`}
          <${Stepper} value=${v.perKg} step=${0.1} min=${1.2} max=${3.2} onChange=${(x) => set({ perKg: x })} label="g/kg" out=${`${num(t.protein)} g/dia`} />
        </div>
      <//>
      <${Field} label="Gordura" hint="Piso de 0,6 g/kg para hormônios e vitaminas.">
        <div class="stack-sm">
          <${Seg} value=${v.fatMode} onChange=${(x) => set({ fatMode: x })} options=${[['pct', '% das calorias'], ['kg', 'g/kg']]} />
          ${v.fatMode === 'pct' ? html`<${Seg} value=${v.split} onChange=${(x) => set({ split: x })} options=${Object.entries(SPLITS).sort((a, b) => a[1].fatPct - b[1].fatPct).map(([k, x]) => [k, `${Math.round(x.fatPct * 100)}%`])} />` : html`<${Stepper} value=${v.fatPerKg} step=${0.1} min=${0.6} max=${1.8} onChange=${(x) => set({ fatPerKg: x })} label="g/kg" out=${`${num(t.fat)} g/dia`} />`}
        </div>
      <//>
      <div class="en-card"><div class="row-sb"><span>Carboidrato fica com o que sobra</span><b class="mono">${num(t.carbs)} g · ${num(t.carbs / kg, 1)} g/kg</b></div>${t.carbs / kg < 1.5 && html`<p class="tiny danger">Pouco carboidrato para treinar pesado. Considere baixar a gordura ou suavizar o déficit.</p>`}</div>
      <label class="fl-partial"><input type="checkbox" checked=${v.cycle.on} onChange=${(e) => set({ cycle: { ...v.cycle, on: e.target.checked } })} /><span>Comer mais nos dias de treino <small>(a média da semana não muda)</small></span></label>
      ${v.cycle.on && html`
        <div class="en-dows">${DOW.map((l, i) => html`<button class=${v.cycle.dows.includes(i) ? 'on' : ''} aria-pressed=${v.cycle.dows.includes(i)} onClick=${() => set({ cycle: { ...v.cycle, dows: v.cycle.dows.includes(i) ? v.cycle.dows.filter((x) => x !== i) : [...v.cycle.dows, i].sort() } })}>${l}</button>`)}</div>
        <${Seg} value=${v.cycle.boost} onChange=${(x) => set({ cycle: { ...v.cycle, boost: x } })} options=${[[0.1, 'Leve'], [0.15, 'Médio'], [0.25, 'Forte']]} />
        <${CycleTable} t=${t} cycle=${v.cycle} />`}`,
    () => html`
      <div class="nd-kcal"><b>${num(t.kcal)}</b><span>kcal por dia</span></div>
      <div class="tw-summary"><div><b>${num(t.protein)}</b><span>proteína (g)</span></div><div><b>${num(t.carbs)}</b><span>carbo (g)</span></div><div><b>${num(t.fat)}</b><span>gordura (g)</span></div></div>
      <${TargetBreakdown} t=${t} kg=${kg} />
      <dl class="kv"><dt>TMB (${formulaLabel(v.formula)})</dt><dd>${num(f.bmr)} kcal</dd><dt>Gasto total${v.useData ? ' medido' : ''}</dt><dd>${num(exp)} kcal</dd><dt>Consumo</dt><dd>${num(t.kcal)} kcal</dd><dt>Fibra</dt><dd>${t.fiberRange.join(' a ')} g</dd><dt>Água</dt><dd>${num(t.water)} ml</dd></dl>
      ${v.cycle.on && html`<${CycleTable} t=${t} cycle=${v.cycle} />`}
      <p class="small muted">É um ponto de partida. A cada ${CHECKIN_DAYS} dias o check-in compara o que você comeu com a mudança do peso e corrige o gasto.</p>`,
  ];
  return html`
    <${Sheet} title="Calcular metas" full onClose=${close} footer=${html`<div class="pw-nav">
      ${step > 0 && html`<button class="btn" onClick=${() => setStep(step - 1)}>Voltar</button>`}
      <button class="btn primary grow" onClick=${() => (step < 4 ? setStep(step + 1) : save())}>${step < 4 ? 'Continuar' : 'Aplicar metas'}</button></div>`}>
      <div class="pw-steps">${names.map((l, i) => html`<button class=${i === step ? 'on' : i < step ? 'done' : ''} onClick=${() => setStep(i)}><i></i><span>${l}</span></button>`)}</div>
      ${pages[step]()}
    <//>`;
}

function Stepper({ value, step, min, max, onChange, label, out }) {
  const go2 = (d) => onChange(Math.min(max, Math.max(min, Math.round((value + d) * 10) / 10)));
  return html`<div class="en-stepper"><button aria-label="Menos" onClick=${() => go2(-step)}>−</button><span><b>${num(value, 1)}</b> ${label}</span><button aria-label="Mais" onClick=${() => go2(step)}>+</button><em>${out}</em></div>`;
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
