// "Minha dieta": nutricionista assistido. Você escolhe os alimentos de cada refeição
// (TACO + rótulos + seus alimentos), o app calcula as quantidades para bater as metas,
// você pode alterar (o item fica travado e o resto compensa) e vê quanto está dentro.
import { html, useState, useMemo } from '../lib.js';
import { update, targets, getState } from '../store.js';
import { getFood, sumMacros, categoryName } from '../foods.js';
import { Icon, openModal, Sheet, toast, confirmDialog } from '../ui.js';
import { unitsFor, unitText } from '../data/units.js';
import { newDiet, mealTargets, solveMeal, mealStatus, mealHints, suggestions, mealLabel, TRAIN_TIMES, swapItem } from '../mealsolver.js';
import { swapOptions } from '../data/mealideas.js';
import { STYLES, defaultGen, generatePlan, mealOptions, selectOption, resolvePlan, rotationDay, suggestedMeals } from '../dietgen.js';
import { DIET_RULES, PICKER, allowed, traitOf } from '../data/foodtraits.js';
import { pickFood, openPortion, addItems } from './diet.js';
import { cycleTargets } from '../energy.js';
import { num, parseKey } from '../util.js';

const shortName = (id) => {
  const t = traitOf(id);
  if (t) return t.name[0].toUpperCase() + t.name.slice(1);
  const n = (getFood(id)?.name ?? String(id)).replace(/\s*\((rótulo|referência) médi[oa]\)/, '');
  const parts = n.split(',').map((x) => x.trim());
  // "Carne, bovina, patinho, …" → "Patinho"; "Porco, lombo, …" → "Lombo suíno"
  if (/^carne$/i.test(parts[0]) && parts[1] === 'bovina' && parts[2]) return parts[2][0].toUpperCase() + parts[2].slice(1);
  if (parts[0] === 'Porco' && parts[1]) return `${parts[1][0].toUpperCase()}${parts[1].slice(1)} suíno`;
  return parts.slice(0, 2).join(', ');
};

// "2 ovos (100 g)" quando há medida caseira; senão "120 g".
export function qtyText(foodId, g) {
  const f = getFood(foodId);
  const { units, preferred } = f ? unitsFor(f) : { units: [] };
  const u = units[0];
  if (u && (preferred || g % u.g === 0) && g >= u.g * 0.5) {
    const q = Math.round((g / u.g) * 2) / 2;
    if (Math.abs(q * u.g - g) < 0.5) return `${unitText(q, u)} · ${num(g)} g`;
  }
  return `${num(g)} g`;
}

const saveDiet = (fn) => update((st) => { st.myDiet = fn(structuredClone(st.myDiet)); st.myDiet.updatedAt = Date.now(); });

// Metas do dia de treino ou de descanso (só diferem quando a ciclagem está ligada).
const cycleOf = (s) => (s.manualTargets ? null : s.nutrition?.cycle?.on && s.nutrition.cycle.dows?.length && s.nutrition.cycle.dows.length < 7 ? s.nutrition.cycle : null);
function dayTypeTargets(s, type) {
  const t = targets(s);
  const c = cycleOf(s);
  if (!c || !type) return t;
  const dow = [0, 1, 2, 3, 4, 5, 6].find((d) => c.dows.includes(d) === (type === 'treino'));
  return cycleTargets(t, c, dow);
}

export function MyDietTab({ s, today }) {
  const t = targets(s);
  if (!t) return null;
  if (!s.myDiet) return html`<${PlanWizard} s=${s} />`;
  return html`<${DietBuilder} s=${s} today=${today} />`;
}

// --- Gerador de plano --------------------------------------------------------------------

const toggleIn = (list, v) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

function PlanWizard({ s, close }) {
  const cur = s.myDiet;
  const day = targets(s);
  const [step, setStep] = useState(0);
  const [count, setCount] = useState(cur?.count ?? suggestedMeals(day.kcal));
  const [train, setTrain] = useState(cur?.trainTime ?? 'noite');
  const [gen, setGen] = useState(() => ({ ...defaultGen(), ...(cur?.gen ?? {}), seed: (cur?.gen?.seed ?? 0) + 1 }));
  const setG = (k, v) => setGen((g) => ({ ...g, [k]: v }));
  const plan = useMemo(() => (step === 3 ? generatePlan({ count, trainTime: train, gen, day }) : null), [step, count, train, JSON.stringify(gen), day.kcal, day.protein]);
  const cycleFood = (id) => setGen((g) => {
    if (g.like.includes(id)) return { ...g, like: g.like.filter((x) => x !== id), avoid: [...g.avoid, id] };
    if (g.avoid.includes(id)) return { ...g, avoid: g.avoid.filter((x) => x !== id) };
    return { ...g, like: [...g.like, id] };
  });
  const save = (p) => { update((st) => { st.myDiet = { ...p, updatedAt: Date.now() }; }); toast('Plano pronto. Toque em ⇄ para trocar um alimento'); close?.(); };
  const steps = ['Rotina', 'Preferências', 'Alimentos', 'Seu plano'];

  const body = [
    () => html`
      <${Q} t="Quantas refeições por dia?" sub=${`Para ${num(day.kcal)} kcal, ${suggestedMeals(day.kcal)} costuma ficar confortável.`}>
        <div class="nd-opts">${[3, 4, 5, 6].map((n) => html`<button class=${`nd-opt ${count === n ? 'on' : ''}`} onClick=${() => setCount(n)}><b>${n}</b></button>`)}</div>
      <//>
      <${Q} t="Quando você treina?" sub="As refeições perto do treino recebem mais carboidrato.">
        <div class="nd-opts">${Object.entries(TRAIN_TIMES).map(([k, l]) => html`<button class=${`nd-opt ${train === k ? 'on' : ''}`} onClick=${() => setTrain(k)}><b>${l}</b></button>`)}</div>
      <//>`,
    () => html`
      <${Q} t="Como você quer comer?" sub="Marque um ou mais.">
        <div class="pw-styles">${Object.entries(STYLES).map(([k, x]) => html`<button class=${`pw-style ${gen.styles.includes(k) ? 'on' : ''}`} aria-pressed=${gen.styles.includes(k)} onClick=${() => setG('styles', toggleIn(gen.styles, k))}><b>${x.label}</b><span>${x.hint}</span></button>`)}</div>
      <//>
      <${Q} t="Alguma restrição?" sub="O que não serve some do plano inteiro.">
        <div class="chips">${Object.entries(DIET_RULES).map(([k, x]) => html`<button class=${`chip ${gen.restrictions.includes(k) ? 'on' : ''}`} aria-pressed=${gen.restrictions.includes(k)} onClick=${() => setG('restrictions', toggleIn(gen.restrictions, k))}>${x.label}</button>`)}</div>
      <//>`,
    () => html`
      <${Q} t="O que entra e o que não entra?" sub="Toque uma vez para “gosto”, duas para “não como”. O resto fica liberado.">
        ${PICKER.map((g) => html`
          <div class="stack-sm" key=${g.label}>
            <div class="nd-ideas-l">${g.label}</div>
            <div class="pw-foods">${g.ids.filter((id) => allowed(id, { restrictions: gen.restrictions })).map((id) => {
              const st = gen.like.includes(id) ? 'like' : gen.avoid.includes(id) ? 'avoid' : '';
              return html`<button class=${`pw-food ${st}`} aria-label=${`${traitOf(id).name}: ${st === 'like' ? 'gosto' : st === 'avoid' ? 'não como' : 'neutro'}`} onClick=${() => cycleFood(id)}>${st === 'like' ? '✓ ' : st === 'avoid' ? '× ' : ''}${traitOf(id).name}</button>`;
            })}</div>
          </div>`)}
      <//>`,
    () => html`<${PlanPreview} plan=${plan} day=${day} />`,
  ];

  const nav = html`
    <div class="pw-nav">
      ${step > 0 && html`<button class="btn" onClick=${() => setStep(step - 1)}>Voltar</button>`}
      ${step < 3
        ? html`<button class="btn primary grow" onClick=${() => setStep(step + 1)}>${step === 2 ? 'Gerar plano' : 'Continuar'}</button>`
        : html`<button class="btn" onClick=${() => setG('seed', gen.seed + 1)}><${Icon} name="swap" size="16" />Outro</button><button class="btn primary grow" onClick=${() => save(plan)}>Usar este plano</button>`}
    </div>`;
  const content = html`
    <div class="pw-steps">${steps.map((l, i) => html`<button class=${i === step ? 'on' : i < step ? 'done' : ''} disabled=${i > step} onClick=${() => setStep(i)}><i></i><span>${l}</span></button>`)}</div>
    ${body[step]()}`;
  if (close) return html`<${Sheet} title="Gerar plano" full onClose=${close} footer=${nav}>${content}<//>`;
  return html`
    <div class="stack">
      ${step === 0 && html`<div class="nd-intro"><div><b>Plano alimentar do seu jeito</b><p class="small muted">Três opções por refeição, todas fechando a mesma meta: ${num(day.kcal)} kcal, ${num(day.protein)} g de proteína, ${num(day.carbs)} g de carboidrato e ${num(day.fat)} g de gordura.</p></div></div>`}
      ${content}
      ${nav}
      ${step === 0 && html`<button class="tr-link" onClick=${() => update((st) => { st.myDiet = newDiet({ count, trainTime: train }); })}>Prefiro escolher cada alimento</button>`}
    </div>`;
}

function Q({ t, sub, children }) {
  return html`<section class="pw-q"><h3>${t}</h3>${sub && html`<p class="small muted">${sub}</p>`}${children}</section>`;
}

function PlanPreview({ plan, day }) {
  const tg = mealTargets(plan, day);
  return html`
    <p class="small muted">As opções de cada refeição se equivalem. Combine como quiser que o dia fecha em torno de ${num(day.kcal)} kcal.</p>
    ${plan.meals.map((m) => html`
      <section class="pw-meal" key=${m.key}>
        <header><b>${mealLabel(m.key)}</b><span>${num(tg[m.key].kcal)} kcal · P ${tg[m.key].p} · C ${tg[m.key].c} · G ${tg[m.key].f}</span></header>
        ${m.opts.map((o, i) => html`<div class="pw-opt"><i>${i + 1}</i><div><b>${o.name}</b><span>${itemsLine(o.items)}</span></div></div>`)}
      </section>`)}
  `;
}

const openWizard = () => openModal((close) => html`<${PlanWizard} s=${getState()} close=${close} />`);

// --- Montagem ----------------------------------------------------------------------------

function DietBuilder({ s, today }) {
  const d = s.myDiet;
  const cyc = cycleOf(s);
  const [type, setType] = useState(() => (cyc ? (cyc.dows.includes(parseKey(today).getDay()) ? 'treino' : 'descanso') : null));
  const t = dayTypeTargets(s, cyc ? type : null);
  const tg = mealTargets(d, t);
  // com ciclagem, as quantidades mostradas são as do tipo de dia escolhido
  const view = cyc ? d.meals.map((m) => ({ ...m, items: solveMeal(m.items, tg[m.key], m.key) })) : d.meals;
  const all = view.flatMap((m) => m.items);
  const tot = sumMacros(all);
  const st = mealStatus(all, { p: t.protein, c: t.carbs, f: t.fat, kcal: t.kcal });
  const empty = !all.length;
  const hasOpts = d.meals.some((m) => m.opts?.length > 1);
  // "Recalcular" só aparece se recalcular de fato mudaria alguma quantidade
  const stale = !cyc && !empty && d.meals.some((m) => m.items.length && solveMeal(m.items, tg[m.key], m.key).some((x, i) => Math.abs(x.g - m.items[i].g) > Math.max(5, m.items[i].g * 0.08)));
  const recalcAll = (unlock = false) => saveDiet((x) => resolvePlan(unlock ? { ...x, meals: x.meals.map((m) => ({ ...m, items: m.items.map(({ lock, ...i }) => i) })) } : x, targets(s)));
  const rotate = () => saveDiet((x) => ({ ...x, meals: x.meals.map((m) => (m.opts?.length ? selectOption(m, ((m.sel ?? 0) + 1) % m.opts.length) : m)) }));
  const logDay = async () => {
    const has = Object.values(s.diary[today]?.meals ?? {}).some((l) => l.length);
    if (has && !(await confirmDialog('Já há alimentos no diário de hoje. Adicionar a dieta mesmo assim?', { ok: 'Adicionar', danger: false }))) return;
    for (const m of view) if (m.items.length) addItems(today, m.key, m.items.filter((i) => i.g > 0));
    toast('Dieta registrada no diário de hoje');
  };
  return html`
    <div class="stack">
      <div class="nd-sum">
        <div class="row-sb"><span class="nd-sum-l">Meu plano · ${d.count} refeições</span><span class=${`nd-badge ${empty ? '' : st.ok ? 'ok' : 'warn'}`}>${empty ? 'Em montagem' : st.ok ? '✓ Dentro das metas' : 'Ajustar'}</span></div>
        ${cyc && html`<div class="seg">${[['treino', 'Dia de treino'], ['descanso', 'Descanso']].map(([k, l]) => html`<button class=${type === k ? 'on' : ''} onClick=${() => setType(k)}>${l}</button>`)}</div>`}
        <div class="nd-kcal"><b>${num(tot.kcal)}</b><span>/ ${num(t.kcal)} kcal</span></div>
        <div class="nd-bars">
          ${[['Proteína', tot.p, t.protein, st.within.p], ['Carbo', tot.c, t.carbs, st.within.c], ['Gordura', tot.f, t.fat, st.within.f]].map(([l, v, g, ok]) => html`
            <div class=${`nd-bar ${empty ? '' : ok ? 'in' : 'out'}`}>
              <span class="nd-bar-l">${l}</span><b>${num(v)}<small> / ${num(g)} g</small></b>
              <i><u style=${`width:${Math.min(100, (v / Math.max(1, g)) * 100)}%`}></u></i>
            </div>`)}
        </div>
        <div class="row wrap" style="gap:6px">
          <button class="btn sm dark" onClick=${openWizard}><${Icon} name="bolt" size="14" />${hasOpts ? 'Gerar outro plano' : 'Gerar plano'}</button>
          ${hasOpts && html`<button class="btn sm" onClick=${rotate}><${Icon} name="swap" size="14" />Variar o dia</button>`}
        </div>
      </div>
      ${d.meals.some((m) => !m.items.length) && html`
        <button class="nd-fill" onClick=${() => fillEmpty(d, tg)}>
          <span class="grow"><b>${empty ? 'Preencher o dia inteiro' : 'Preencher as refeições vazias'}</b><span>Com três opções equivalentes em cada uma, já com as quantidades.</span></span>
          <${Icon} name="chev" />
        </button>`}
      ${stale && html`<div class="nd-hint row-sb"><span>Suas metas mudaram ou alguma refeição saiu da meta.</span><button class="btn xs dark" onClick=${() => recalcAll()}>Recalcular</button></div>`}

      ${view.map((m) => html`<${MealBuilder} key=${m.key} s=${s} meal=${m} target=${tg[m.key]} today=${today} />`)}

      <div class="nd-actions">
        <button class="btn primary block" disabled=${empty} onClick=${logDay}><${Icon} name="check" />Registrar tudo no diário de hoje</button>
        <div class="row wrap" style="gap:6px">
          <button class="tr-link" disabled=${empty} onClick=${() => openShoppingList(d)}><${Icon} name="diet" size="14" />Lista de compras</button>
          <button class="tr-link" disabled=${empty} onClick=${() => copyPlan(d, t)}><${Icon} name="copy" size="14" />Copiar plano</button>
          ${all.some((i) => i.lock) && html`<button class="tr-link" onClick=${() => recalcAll(true)}><${Icon} name="bolt" size="14" />Destravar e recalcular</button>`}
          <button class="tr-link danger" onClick=${async () => { if (await confirmDialog('Apagar o plano e começar de novo?', { ok: 'Apagar' })) update((x) => { x.myDiet = null; }); }}><${Icon} name="trash" size="14" />Apagar</button>
        </div>
      </div>
      <p class="tiny muted">Valores da TACO/UNICAMP e rótulos médios, em peso pronto para consumo (exceto quando indicado “cru”). O app não substitui um nutricionista, principalmente com condições de saúde específicas.</p>
    </div>
  `;
}

// Texto do plano com todas as opções, para mandar por mensagem ou imprimir.
export function planText(d, t) {
  const line = (items) => items.filter((i) => i.g > 0).map((i) => `  - ${shortName(i.foodId)}: ${qtyText(i.foodId, i.g)}`).join('\n');
  return [`PLANO ALIMENTAR · ${num(t.kcal)} kcal · P ${t.protein} g · C ${t.carbs} g · G ${t.fat} g`,
    ...d.meals.filter((m) => m.items.length).map((m) => `${mealLabel(m.key).toUpperCase()}\n${(m.opts?.length > 1 ? m.opts.map((o, i) => `Opção ${i + 1}: ${o.name}\n${line(i === m.sel ? m.items : o.items)}`) : [line(m.items)]).join('\n')}`)].join('\n\n');
}
async function copyPlan(d, t) {
  try { await navigator.clipboard.writeText(planText(d, t)); toast('Plano copiado'); } catch { toast('Não foi possível copiar'); }
}

// Preenche as refeições vazias com 3 opções cada, evitando o que já está no plano.
function fillEmpty(d, tg) {
  const gen = { ...defaultGen(), ...(d.gen ?? {}) };
  const used = new Map();
  for (const m of d.meals) for (const i of m.items) used.set(i.foodId, (used.get(i.foodId) ?? 0) + 1);
  const usedTpl = new Set();
  saveDiet((x) => ({ ...x, gen, meals: x.meals.map((m) => {
    if (m.items.length) return m;
    const opts = mealOptions(m.key, tg[m.key], gen, { used, usedTpl });
    for (const o of opts) { usedTpl.add(o.tplId); for (const id of o.core) used.set(id, (used.get(id) ?? 0) + 1); }
    return selectOption({ ...m, opts: opts.map(cleanOpt) }, 0);
  }) }));
}
const cleanOpt = (o) => ({ name: o.name, tip: o.tip, items: o.items.map(({ fixed, ...i }) => i) });

const itemsLine = (items) => items.filter((i) => i.g > 0).map((i) => `${shortName(i.foodId).split(',')[0]} ${qtyText(i.foodId, i.g).split(' · ')[0]}`).join(' · ');

function IdeaCard({ r, onPick, tip }) {
  const { st } = r;
  return html`
    <button class="nd-idea" onClick=${onPick}>
      <span class="row-sb"><b>${r.name}</b><span class=${`nd-badge ${st.ok ? 'ok' : ''}`}>${st.ok ? '✓ na meta' : `${num(st.totals.kcal)} kcal`}</span></span>
      <span class="nd-idea-s">${itemsLine(r.items)}</span>
      <span class="nd-idea-m">${[['P', 'p'], ['C', 'c'], ['G', 'f']].map(([l, k]) => html`<span class=${st.within[k] ? 'in' : 'out'}>${l} ${num(st.totals[k])}</span>`)}</span>
      ${tip && r.tip && html`<span class="nd-idea-tip">${r.tip}</span>`}
    </button>
  `;
}

function openIdeas(meal, target) {
  openModal((close) => html`<${IdeasSheet} meal=${meal} target=${target} close=${close} />`);
}

function IdeasSheet({ meal, target, close }) {
  const [gen, setGen] = useState(() => ({ ...defaultGen(), ...(getState().myDiet?.gen ?? {}) }));
  const list = useMemo(() => mealOptions(meal.key, target, gen, { count: 14 }), [JSON.stringify(gen), target.kcal, meal.key]);
  const pick = (r) => {
    saveDiet((x) => ({ ...x, meals: x.meals.map((m) => {
      if (m.key !== meal.key) return m;
      // entra como opção ativa; mantém as outras (máx. 3)
      const opts = [...(m.opts ?? [])];
      const i = opts.length < 3 ? opts.length : m.sel ?? 0;
      opts[i] = cleanOpt(r);
      return selectOption({ ...m, opts }, i);
    }) }));
    close();
  };
  return html`
    <${Sheet} title=${`Opções · ${mealLabel(meal.key)}`} onClose=${close} full>
      <p class="small muted">Meta: ${num(target.kcal)} kcal · P ${target.p} · C ${target.c} · G ${target.f}. As quantidades já estão calculadas.</p>
      <div class="chips">${Object.entries(STYLES).map(([k, x]) => html`<button class=${`chip ${gen.styles.includes(k) ? 'on' : ''}`} onClick=${() => setGen((g) => ({ ...g, styles: toggleIn(g.styles, k) }))}>${x.label}</button>`)}</div>
      <div class="nd-ideas">${list.map((r) => html`<${IdeaCard} key=${r.name} r=${r} tip onPick=${() => pick(r)} />`)}</div>
      <button class="btn block" onClick=${() => setGen((g) => ({ ...g, seed: g.seed + 1 }))}><${Icon} name="swap" size="16" />Mostrar outras</button>
    <//>
  `;
}

function openSwap(meal, index, target) {
  openModal((close) => html`<${SwapSheet} meal=${meal} index=${index} target=${target} close=${close} />`);
}

function SwapSheet({ meal, index, target, close }) {
  const it = meal.items[index];
  const present = meal.items.map((x) => x.foodId);
  const opts = useMemo(() => swapOptions(it.foodId, present).map((id) => {
    const items = swapItem(meal.items, index, id, target, meal.key);
    return { id, items, st: mealStatus(items, target) };
  }), [it.foodId]);
  const apply = (items) => { saveDiet((x) => setMealItems(x, meal.key, items)); close(); };
  return html`
    <${Sheet} title=${`Trocar ${shortName(it.foodId).split(',')[0]}`} onClose=${close} full>
      <p class="small muted">Alimentos com a mesma função na refeição. A quantidade já vem calculada e o resto do prato se ajusta.</p>
      ${opts.length ? html`<div class="list">${opts.map((o) => html`
        <button class="li btnlike nd-swap" onClick=${() => apply(o.items)}>
          <span class="grow"><span class="t">${shortName(o.id)}</span><span class="s">${qtyText(o.id, o.items[index].g)} · ${num(sumMacros([o.items[index]]).kcal)} kcal</span></span>
          <span class=${`nd-badge ${o.st.ok ? 'ok' : ''}`}>${o.st.ok ? '✓' : `${o.st.diff.kcal > 0 ? '+' : ''}${num(o.st.diff.kcal)}`}</span>
        </button>`)}</div>` : html`<p class="small muted">Sem trocas cadastradas para este alimento.</p>`}
      <button class="btn block" onClick=${() => { close(); pickFood((f) => apply(swapItem(meal.items, index, f.id, target, meal.key))); }}><${Icon} name="search" size="16" />Buscar outro alimento</button>
    <//>
  `;
}

// Grava os itens na refeição e na opção ativa (para não perder o ajuste ao alternar).
function setMealItems(x, key, items) {
  const m = x.meals.find((y) => y.key === key);
  m.items = items;
  if (m.opts?.[m.sel]) m.opts[m.sel] = { ...m.opts[m.sel], items: items.map((i) => ({ ...i })) };
  return x;
}

function MealBuilder({ s, meal, target, today }) {
  const st = mealStatus(meal.items, target);
  const hints = mealHints(meal.items, target, meal.key);
  const hint = hints[0];
  const present = new Set(meal.items.map((i) => i.foodId));
  const sugg = hint ? suggestions(meal.key, hint.need === 'start' ? null : hint.need).filter((id) => !present.has(id)).slice(0, 5) : [];
  const setItems = (fn) => saveDiet((x) => {
    const m = x.meals.find((y) => y.key === meal.key);
    return setMealItems(x, meal.key, solveMeal(fn(m.items), mealTargets(x, targets(s))[meal.key], meal.key));
  });
  const cur = meal.opts?.[meal.sel];
  const add = (foodId) => setItems((items) => [...items, { foodId }]);
  const edit = (i) => {
    const it = meal.items[i];
    openPortion(getFood(it.foodId), { item: { ...it }, onSave: (foodId, g, extra) => setItems((items) => items.map((x, j) => (j === i ? { foodId, g, lock: true, ...(extra.u ? { u: extra.u, q: extra.q } : {}) } : x))) });
  };
  return html`
    <section class="nd-meal">
      <header class="nd-meal-head">
        <div class="grow"><b>${mealLabel(meal.key)}</b><span>Meta ${num(target.kcal)} kcal · P ${target.p} · C ${target.c} · G ${target.f}</span></div>
        ${meal.items.length > 0 && html`<span class=${`nd-badge ${st.ok ? 'ok' : 'warn'}`}>${st.ok ? '✓' : `${st.diff.kcal > 0 ? '+' : ''}${num(st.diff.kcal)} kcal`}</span>`}
      </header>
      ${meal.opts?.length > 1 && html`
        <div class="nd-optbar" role="tablist" aria-label="Opções da refeição">
          ${meal.opts.map((o, i) => html`<button role="tab" aria-selected=${i === meal.sel} class=${i === meal.sel ? 'on' : ''} onClick=${() => saveDiet((x) => ({ ...x, meals: x.meals.map((m) => (m.key === meal.key ? selectOption(m, i) : m)) }))}>Opção ${i + 1}</button>`)}
        </div>`}
      ${cur && meal.items.length > 0 && html`<div class="nd-optname"><b>${cur.name}</b>${cur.tip && html`<span>${cur.tip}</span>`}</div>`}
      ${meal.items.length > 0 && html`
        <div class="nd-items">
          ${meal.items.map((it, i) => {
            const f = getFood(it.foodId);
            const m = sumMacros([it]);
            return html`
              <div class="nd-item" key=${i + ':' + it.foodId}>
                <button class="grow" onClick=${() => edit(i)}>
                  <span class="t">${shortName(it.foodId)}${it.lock ? html` <span class="nd-lock" title="Quantidade definida por você">🔒</span>` : ''}</span>
                  <span class="s">${qtyText(it.foodId, it.g)} · ${num(m.kcal)} kcal · P${num(m.p)} C${num(m.c)} G${num(m.f)}</span>
                </button>
                <button class="tw-icon" aria-label=${`Trocar ${f?.name ?? ''}`} onClick=${() => openSwap(meal, i, target)}><${Icon} name="swap" size="16" /></button>
                <button class="tw-icon" aria-label=${`Remover ${f?.name ?? ''}`} onClick=${() => setItems((items) => items.filter((_, j) => j !== i))}><${Icon} name="x" size="16" /></button>
              </div>`;
          })}
        </div>
        <div class="nd-meal-tot">
          ${[['P', st.totals.p, target.p, st.within.p], ['C', st.totals.c, target.c, st.within.c], ['G', st.totals.f, target.f, st.within.f]].map(([l, v, g, ok]) => html`<span class=${ok ? 'in' : 'out'}>${l} ${num(v)}/${g}</span>`)}
          <span class="grow"></span>
          <span class=${st.within.kcal ? 'in' : 'out'}>${num(st.totals.kcal)} kcal</span>
        </div>`}
      ${hint && html`<p class="nd-tip">${hint.text}</p>`}
      ${sugg.length > 0 && html`<div class="nd-sugg">${sugg.map((id) => html`<button class="chip" onClick=${() => add(id)}>+ ${shortName(id)}</button>`)}</div>`}
      <div class="nd-meal-act">
        <button class="btn sm" onClick=${() => pickFood((f) => add(f.id))}><${Icon} name="search" size="16" />Buscar alimento</button>
        <button class="tr-link" onClick=${() => openIdeas(meal, target)}>${meal.items.length ? 'Outras opções' : 'Ver opções prontas'}</button>
        ${meal.items.length > 0 && html`<button class="tr-link" onClick=${() => { addItems(today, meal.key, meal.items.filter((i) => i.g > 0)); toast(`${mealLabel(meal.key)} registrado hoje`); }}>Registrar hoje</button>`}
      </div>
    </section>
  `;
}

// --- Lista de compras ---------------------------------------------------------------------

export function shoppingList(diet, days = 7) {
  const tot = new Map();
  // com opções, a semana alterna entre elas em vez de repetir o mesmo dia
  for (let i = 0; i < days; i++) for (const m of rotationDay(diet, i).meals) for (const it of m.items) tot.set(it.foodId, (tot.get(it.foodId) ?? 0) + it.g);
  const groups = new Map();
  for (const [id, g] of tot) {
    const f = getFood(id);
    if (!f || !g) continue;
    const { units, preferred } = unitsFor(f);
    const u = preferred && units[0];
    const qty = u ? unitText(Math.ceil(g / u.g), u) : g >= 1000 ? `${String(+(g / 1000).toFixed(1)).replace('.', ',')} kg` : `${Math.round(g / 10) * 10} g`;
    const cat = f.custom ? 'Outros' : categoryName(f.cat);
    if (!groups.has(cat)) groups.set(cat, []);
    groups.get(cat).push({ name: shortName(id), qty });
  }
  return [...groups.entries()].map(([cat, items]) => ({ cat, items: items.sort((a, b) => a.name.localeCompare(b.name)) }));
}

function openShoppingList(diet) {
  const list = shoppingList(diet);
  const text = list.map((g) => `${g.cat.toUpperCase()}\n${g.items.map((i) => `- ${i.name}: ${i.qty}`).join('\n')}`).join('\n\n');
  openModal((close) => html`
    <${Sheet} title="Lista de compras · 7 dias" onClose=${close} footer=${html`<button class="btn primary block" onClick=${async () => { try { await navigator.clipboard.writeText(text); toast('Lista copiada'); } catch { toast('Não foi possível copiar'); } }}><${Icon} name="copy" />Copiar lista</button>`}>
      <p class="small muted">${diet.meals.some((m) => m.opts?.length > 1) ? 'A semana alternando as opções de cada refeição.' : 'Seu plano repetido por 7 dias.'} Pesos de alimentos prontos (arroz, feijão e carnes cozidos rendem mais do que o peso cru).</p>
      ${list.map((g) => html`
        <div class="stack-sm">
          <div class="eyebrow">${g.cat}</div>
          <div class="list">${g.items.map((i) => html`<div class="li"><span class="t grow">${i.name}</span><b class="mono small">${i.qty}</b></div>`)}</div>
        </div>`)}
    <//>
  `);
}

