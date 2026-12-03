// "Minha dieta": nutricionista assistido. Você escolhe os alimentos de cada refeição
// (TACO + rótulos + seus alimentos), o app calcula as quantidades para bater as metas,
// você pode alterar (o item fica travado e o resto compensa) e vê quanto está dentro.
import { html, useState, useMemo } from '../lib.js';
import { update, targets, getState } from '../store.js';
import { getFood, sumMacros, categoryName } from '../foods.js';
import { Icon, openModal, Sheet, toast, confirmDialog } from '../ui.js';
import { unitsFor, unitText } from '../data/units.js';
import { newDiet, reshapeDiet, mealTargets, solveMeal, solveDiet, mealStatus, mealHints, suggestions, mealLabel, TRAIN_TIMES, rankIdeas, swapItem } from '../mealsolver.js';
import { ideasFor, IDEA_TAGS, swapOptions } from '../data/mealideas.js';
import { pickFood, openPortion, addItems } from './diet.js';
import { num } from '../util.js';

const shortName = (id) => {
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

export function MyDietTab({ s, today }) {
  const t = targets(s);
  if (!t) return null;
  if (!s.myDiet) return html`<${DietSetup} s=${s} />`;
  return html`<${DietBuilder} s=${s} t=${t} today=${today} />`;
}

// --- Perguntas iniciais ----------------------------------------------------------------

function DietSetup({ s, initial, close }) {
  const [count, setCount] = useState(initial?.count ?? null);
  const [train, setTrain] = useState(initial?.trainTime ?? null);
  const [prefs, setPrefs] = useState(initial?.prefs ?? []);
  const togglePref = (t) => setPrefs((x) => (x.includes(t) ? x.filter((y) => y !== t) : [...x, t]));
  const legacy = s.dietPlan?.meals?.length ? s.dietPlan : null;
  const finish = (fromLegacy) => {
    update((st) => {
      let d = st.myDiet ? reshapeDiet(st.myDiet, count, train) : newDiet({ count, trainTime: train });
      d.prefs = prefs;
      if (fromLegacy && legacy) d.meals.forEach((m) => { m.items = (legacy.meals.find((x) => x.key === m.key)?.items ?? []).map((it) => ({ foodId: it.foodId })); });
      st.myDiet = solveDiet(d, targets(st));
    });
    close?.();
  };
  const ask = (q, opts, val, set) => html`
    <div class="nd-q">
      <div class="bubble bot">${q}</div>
      <div class="nd-opts">${opts.map(([v, l, hint]) => html`<button class=${`nd-opt ${val === v ? 'on' : ''}`} onClick=${() => set(v)}><b>${l}</b>${hint && html`<span>${hint}</span>`}</button>`)}</div>
    </div>`;
  return html`
    <div class="stack">
      ${!initial && html`<div class="nd-intro"><span class="nutri-avatar">🥗</span><div><b>Monte sua dieta do seu jeito</b><p class="small muted">Você escolhe os alimentos de cada refeição; eu calculo as quantidades para bater suas metas. Dá para mudar tudo depois.</p></div></div>`}
      ${ask('Quantas refeições você faz por dia?', [[3, '3'], [4, '4'], [5, '5'], [6, '6']], count, setCount)}
      ${count && ask('Em que horário você treina? Coloco mais carboidrato perto do treino.', Object.entries(TRAIN_TIMES), train, setTrain)}
      ${count && train && html`
        <div class="nd-q">
          <div class="bubble bot">Quer que eu priorize algo nas ideias de cardápio? <small class="muted">(opcional, pode marcar vários)</small></div>
          <div class="nd-opts">${IDEA_TAGS.map(([v, l]) => html`<button class=${`nd-opt ${prefs.includes(v) ? 'on' : ''}`} onClick=${() => togglePref(v)}><b>${l}</b></button>`)}</div>
        </div>
        <button class="btn primary block" onClick=${() => finish(false)}>${initial ? 'Salvar' : 'Começar a montar'}</button>
        ${!initial && legacy && html`<button class="btn block" onClick=${() => finish(true)}>Começar com os alimentos do meu plano antigo</button>`}`}
    </div>
  `;
}

// --- Montagem ----------------------------------------------------------------------------

function DietBuilder({ s, t, today }) {
  const d = s.myDiet;
  const tg = mealTargets(d, t);
  const all = d.meals.flatMap((m) => m.items);
  const tot = sumMacros(all);
  const st = mealStatus(all, { p: t.protein, c: t.carbs, f: t.fat, kcal: t.kcal });
  const empty = !all.length;
  // "Recalcular" só aparece se recalcular de fato mudaria alguma quantidade
  const stale = !empty && d.meals.some((m) => m.items.length && solveMeal(m.items, tg[m.key], m.key).some((x, i) => Math.abs(x.g - m.items[i].g) > Math.max(5, m.items[i].g * 0.08)));
  const recalcAll = (unlock = false) => saveDiet((x) => solveDiet(unlock ? { ...x, meals: x.meals.map((m) => ({ ...m, items: m.items.map(({ lock, ...i }) => i) })) } : x, targets(s)));
  const logDay = async () => {
    const has = Object.values(s.diary[today]?.meals ?? {}).some((l) => l.length);
    if (has && !(await confirmDialog('Já há alimentos no diário de hoje. Adicionar a dieta mesmo assim?', { ok: 'Adicionar', danger: false }))) return;
    for (const m of d.meals) if (m.items.length) addItems(today, m.key, m.items.filter((i) => i.g > 0));
    toast('Dieta registrada no diário de hoje');
  };
  return html`
    <div class="stack">
      <div class="nd-sum">
        <div class="row-sb"><span class="nd-sum-l">Minha dieta · ${d.count} refeições</span><span class=${`nd-badge ${empty ? '' : st.ok ? 'ok' : 'warn'}`}>${empty ? 'Em montagem' : st.ok ? '✓ Dentro das metas' : 'Ajustar'}</span></div>
        <div class="nd-kcal"><b>${num(tot.kcal)}</b><span>/ ${num(t.kcal)} kcal</span></div>
        <div class="nd-bars">
          ${[['Proteína', tot.p, t.protein, st.within.p], ['Carbo', tot.c, t.carbs, st.within.c], ['Gordura', tot.f, t.fat, st.within.f]].map(([l, v, g, ok]) => html`
            <div class=${`nd-bar ${empty ? '' : ok ? 'in' : 'out'}`}>
              <span class="nd-bar-l">${l}</span><b>${num(v)}<small> / ${num(g)} g</small></b>
              <i><u style=${`width:${Math.min(100, (v / Math.max(1, g)) * 100)}%`}></u></i>
            </div>`)}
        </div>
      </div>
      ${d.meals.some((m) => !m.items.length) && html`
        <button class="nd-fill" onClick=${() => fillEmpty(d, tg)}>
          <span class="nd-fill-i">💡</span>
          <span class="grow"><b>${empty ? 'Sem ideias? Monto um dia completo' : 'Sugerir as refeições vazias'}</b><span>Cardápios do dia a dia brasileiro com as quantidades calculadas. Depois é só trocar o que não gostar.</span></span>
          <${Icon} name="chev" />
        </button>`}
      ${stale && html`<div class="nd-hint row-sb"><span>Suas metas mudaram ou alguma refeição saiu da meta.</span><button class="btn xs dark" onClick=${() => recalcAll()}>Recalcular</button></div>`}

      ${d.meals.map((m) => html`<${MealBuilder} key=${m.key} s=${s} meal=${m} target=${tg[m.key]} today=${today} />`)}

      <div class="nd-actions">
        <button class="btn primary block" disabled=${empty} onClick=${logDay}><${Icon} name="check" />Registrar a dieta de hoje no diário</button>
        <div class="row wrap" style="gap:6px">
          <button class="tr-link" disabled=${empty} onClick=${() => openShoppingList(d)}><${Icon} name="diet" size="14" />Lista de compras</button>
          <button class="tr-link" onClick=${() => openModal((close) => html`<${Sheet} title="Refeições e treino" onClose=${close}><${DietSetup} s=${s} initial=${d} close=${close} /><//>`)}><${Icon} name="edit" size="14" />Refeições e horário do treino</button>
          ${all.some((i) => i.lock) && html`<button class="tr-link" onClick=${() => recalcAll(true)}><${Icon} name="bolt" size="14" />Destravar e recalcular tudo</button>`}
          <button class="tr-link danger" onClick=${async () => { if (await confirmDialog('Apagar a dieta montada e começar de novo?', { ok: 'Apagar' })) update((x) => { x.myDiet = null; }); }}><${Icon} name="trash" size="14" />Recomeçar</button>
        </div>
      </div>
      <p class="tiny muted">Quantidades calculadas pelos valores da TACO/UNICAMP e rótulos médios, em peso pronto para consumo (exceto quando indicado "cru"). O app é um assistente — não substitui um nutricionista, especialmente com condições de saúde específicas.</p>
    </div>
  `;
}

// Preenche as refeições vazias com a ideia que melhor bate a meta de cada uma (sem repetir).
function fillEmpty(d, tg) {
  const used = new Set();
  saveDiet((x) => {
    for (const m of x.meals) {
      if (m.items.length) continue;
      const ranked = rankIdeas(ideasFor(m.key, x.prefs ?? []), tg[m.key], m.key, x.prefs ?? []);
      const pick = ranked.find((r) => !used.has(r.idea.id)) ?? ranked[0];
      if (!pick) continue;
      used.add(pick.idea.id);
      m.items = pick.items;
      m.idea = pick.idea.id;
    }
    return x;
  });
  toast('Cardápio sugerido — toque em ⇄ para trocar um alimento');
}

const itemsLine = (items) => items.filter((i) => i.g > 0).map((i) => `${shortName(i.foodId).split(',')[0]} ${qtyText(i.foodId, i.g).split(' · ')[0]}`).join(' · ');

function IdeaCard({ r, onPick, tip }) {
  const { st } = r;
  return html`
    <button class="nd-idea" onClick=${onPick}>
      <span class="row-sb"><b>${r.idea.name}</b><span class=${`nd-badge ${st.ok ? 'ok' : ''}`}>${st.ok ? '✓ na meta' : `${num(st.totals.kcal)} kcal`}</span></span>
      <span class="nd-idea-s">${itemsLine(r.items)}</span>
      <span class="nd-idea-m">${[['P', 'p'], ['C', 'c'], ['G', 'f']].map(([l, k]) => html`<span class=${st.within[k] ? 'in' : 'out'}>${l} ${num(st.totals[k])}</span>`)}</span>
      ${tip && r.idea.tip && html`<span class="nd-idea-tip">${r.idea.tip}</span>`}
    </button>
  `;
}

function openIdeas(meal, target) {
  openModal((close) => html`<${IdeasSheet} meal=${meal} target=${target} close=${close} />`);
}

function IdeasSheet({ meal, target, close }) {
  const [prefs, setPrefs] = useState(() => getDietPrefs());
  const ranked = useMemo(() => rankIdeas(ideasFor(meal.key, prefs), target, meal.key, prefs), [prefs.join(), target.kcal, meal.key]);
  const toggle = (t) => {
    const next = prefs.includes(t) ? prefs.filter((x) => x !== t) : [...prefs, t];
    setPrefs(next);
    saveDiet((x) => ({ ...x, prefs: next }));
  };
  const pick = async (r) => {
    if (meal.items.length && !(await confirmDialog(`Trocar os alimentos do ${mealLabel(meal.key).toLowerCase()} por "${r.idea.name}"?`, { ok: 'Trocar', danger: false }))) return;
    saveDiet((x) => { const m = x.meals.find((y) => y.key === meal.key); m.items = r.items; m.idea = r.idea.id; return x; });
    close();
  };
  return html`
    <${Sheet} title=${`Ideias · ${mealLabel(meal.key)}`} onClose=${close} full>
      <p class="small muted">Meta da refeição: ${num(target.kcal)} kcal · P ${target.p} · C ${target.c} · G ${target.f}. As quantidades já estão calculadas para ela — depois de escolher, você troca ou ajusta o que quiser.</p>
      <div class="chips">${IDEA_TAGS.map(([v, l]) => html`<button class=${`chip ${prefs.includes(v) ? 'on' : ''}`} onClick=${() => toggle(v)}>${l}</button>`)}</div>
      ${ranked.length ? html`<div class="nd-ideas">${ranked.map((r) => html`<${IdeaCard} key=${r.idea.id} r=${r} tip onPick=${() => pick(r)} />`)}</div>`
        : html`<p class="small muted">Nenhuma ideia com esses filtros. Desmarque algum.</p>`}
    <//>
  `;
}

function getDietPrefs() {
  try { return [...(getState().myDiet?.prefs ?? [])]; } catch { return []; }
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
  const apply = (items) => { saveDiet((x) => { x.meals.find((y) => y.key === meal.key).items = items; return x; }); close(); };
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

function MealBuilder({ s, meal, target, today }) {
  const st = mealStatus(meal.items, target);
  const hints = mealHints(meal.items, target, meal.key);
  const hint = hints[0];
  const present = new Set(meal.items.map((i) => i.foodId));
  const prefs = s.myDiet?.prefs ?? [];
  const top = useMemo(() => (meal.items.length ? [] : rankIdeas(ideasFor(meal.key, prefs), target, meal.key, prefs).slice(0, 3)), [meal.items.length, prefs.join(), target.kcal, target.p]);
  const sugg = hint ? suggestions(meal.key, hint.need === 'start' ? null : hint.need).filter((id) => !present.has(id)).slice(0, 5) : [];
  const setItems = (fn) => saveDiet((x) => {
    const m = x.meals.find((y) => y.key === meal.key);
    m.items = solveMeal(fn(m.items), mealTargets(x, targets(s))[meal.key], meal.key);
    return x;
  });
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
      ${meal.items.length > 0 && html`
        <div class="nd-items">
          ${meal.items.map((it, i) => {
            const f = getFood(it.foodId);
            const m = sumMacros([it]);
            return html`
              <div class="nd-item" key=${i + ':' + it.foodId}>
                <button class="grow" onClick=${() => edit(i)}>
                  <span class="t">${shortName(it.foodId)}${it.lock ? html` <span class="nd-lock" title="Quantidade definida por você">🔒</span>` : ''}</span>
                  <span class="s">${qtyText(it.foodId, it.g)} · ${num(m.kcal)} kcal · P ${num(m.p)} · C ${num(m.c)} · G ${num(m.f)}</span>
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
      ${top.length > 0 && html`
        <div class="nd-ideas">
          <div class="nd-ideas-l">Ideias para esta refeição</div>
          ${top.map((r) => html`<${IdeaCard} key=${r.idea.id} r=${r} onPick=${() => saveDiet((x) => { const m = x.meals.find((y) => y.key === meal.key); m.items = r.items; m.idea = r.idea.id; return x; })} />`)}
          <button class="tr-link" onClick=${() => openIdeas(meal, target)}>Ver todas as ideias →</button>
        </div>
        <p class="nd-tip">Ou monte do seu jeito:</p>`}
      ${hint && !top.length && html`<p class="nd-tip">${hint.text}</p>`}
      ${sugg.length > 0 && html`<div class="nd-sugg">${sugg.map((id) => html`<button class="chip" onClick=${() => add(id)}>+ ${shortName(id)}</button>`)}</div>`}
      <div class="nd-meal-act">
        <button class="btn sm" onClick=${() => pickFood((f) => add(f.id))}><${Icon} name="search" size="16" />Buscar alimento</button>
        ${meal.items.length > 0 && html`<button class="tr-link" onClick=${() => openIdeas(meal, target)}>💡 Ideias</button>`}
        ${meal.items.length > 0 && html`<button class="tr-link" onClick=${() => { addItems(today, meal.key, meal.items.filter((i) => i.g > 0)); toast(`${mealLabel(meal.key)} registrado hoje`); }}>Registrar hoje</button>`}
      </div>
    </section>
  `;
}

// --- Lista de compras ---------------------------------------------------------------------

export function shoppingList(diet, days = 7) {
  const tot = new Map();
  for (const m of diet.meals) for (const it of m.items) tot.set(it.foodId, (tot.get(it.foodId) ?? 0) + it.g * days);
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
      <p class="small muted">Sua dieta repetida por 7 dias. Pesos de alimentos prontos (arroz, feijão e carnes cozidos rendem mais do que o peso cru).</p>
      ${list.map((g) => html`
        <div class="stack-sm">
          <div class="eyebrow">${g.cat}</div>
          <div class="list">${g.items.map((i) => html`<div class="li"><span class="t grow">${i.name}</span><b class="mono small">${i.qty}</b></div>`)}</div>
        </div>`)}
    <//>
  `);
}

