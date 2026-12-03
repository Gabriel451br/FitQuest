// DIETA (estilo MacroFactor): diário alimentar, "Minha dieta" (nutricionista assistido),
// gasto calórico adaptativo com check-in a cada 14 dias e banco de alimentos.
import { html, useState, useMemo } from '../lib.js';
import { update, getState, targets, dayEntry, MEALS } from '../store.js';
import { searchFoods, getFood, macrosFor, sumMacros, categoryName } from '../foods.js';
import { TACO, TACO_CATEGORIES } from '../data/taco.js';
import { kcalFromMacros } from '../calc.js';
import { Icon, openModal, Sheet, Field, NumInput, Seg, Ring, MacroRow, toast, confirmDialog, Stat, Empty } from '../ui.js';
import { openScanner } from './scanner.js';
import { unitsFor, unitText } from '../data/units.js';
import { MyDietTab } from './mydiet.js';
import { EnergyTab, CheckInBanner } from './energy.js';
import { go } from '../nav.js';
import { addDays, fmtDate, weekdayShort, num, uid } from '../util.js';

const TABS = [['diario', 'Diário'], ['dieta', 'Minha dieta'], ['gasto', 'Gasto'], ['alimentos', 'Alimentos']];

export function DietView({ s, params = [], today }) {
  const tab = TABS.some(([k]) => k === params[0]) ? params[0] : 'diario';
  return html`
    <div class="stack">
      <div class="page-head"><h1>Dieta</h1></div>
      <div class="tabs tabs-fill">
        ${TABS.map(([k, l]) => html`<button class=${tab === k ? 'on' : ''} onClick=${() => go(k === 'diario' ? 'dieta' : `dieta/${k}`)}>${l}</button>`)}
      </div>
      ${tab === 'diario' && html`<${DiaryTab} s=${s} today=${today} />`}
      ${tab === 'dieta' && html`<${MyDietTab} s=${s} today=${today} />`}
      ${tab === 'gasto' && html`<${EnergyTab} s=${s} today=${today} />`}
      ${tab === 'alimentos' && html`<${FoodsHub} s=${s} />`}
    </div>
  `;
}

const fmtMacros = (m) => `${num(m.kcal)} kcal · P ${num(m.p)} · C ${num(m.c)} · G ${num(m.f)}`;

// --- Diário ------------------------------------------------------------------------

function DiaryTab({ s, today }) {
  const [date, setDate] = useState(today);
  const t = targets(s);
  const entry = dayEntry(s, date);
  const all = MEALS.flatMap((m) => entry.meals[m.key] ?? []);
  const tot = sumMacros(all);
  const label = date === today ? 'Hoje' : date === addDays(today, -1) ? 'Ontem' : `${weekdayShort(date)} ${fmtDate(date)}`;

  const copyPrevDay = async () => {
    const prev = dayEntry(s, addDays(date, -1));
    if (!Object.values(prev.meals).some((l) => l.length)) return toast('Dia anterior vazio');
    if (all.length && !(await confirmDialog('Substituir as refeições deste dia pelas do dia anterior?', { ok: 'Substituir', danger: false }))) return;
    update((st) => {
      const d = (st.diary[date] ??= { meals: {}, water: 0 });
      d.meals = Object.fromEntries(Object.entries(prev.meals).map(([k, l]) => [k, l.map((it) => ({ ...it, id: uid() }))]));
    });
  };

  return html`
    <div class="stack">
      <${CheckInBanner} s=${s} today=${today} />
      <div class="date-nav">
        <button onClick=${() => setDate(addDays(date, -1))} aria-label="Dia anterior">‹</button>
        <div class="lbl">${label}</div>
        <button onClick=${() => setDate(addDays(date, 1))} disabled=${date >= today} aria-label="Próximo dia">›</button>
      </div>

      <div class="card">
        <div class="row" style="gap:16px">
          <${Ring} value=${Math.round(tot.kcal)} target=${t?.kcal} />
          <div class="stack-sm grow">
            <${MacroRow} label="Prot" color="p" value=${tot.p} target=${t?.protein} />
            <${MacroRow} label="Carb" color="c" value=${tot.c} target=${t?.carbs} />
            <${MacroRow} label="Gord" color="f" value=${tot.f} target=${t?.fat} />
            <div class="row-sb tiny mono muted"><span>FIBRA ${num(tot.fiber)}/${num(t?.fiber)}g</span><button class="link-btn tiny" onClick=${() => go('dieta/gasto')}>RESTA ${num(Math.max(0, (t?.kcal ?? 0) - tot.kcal))} KCAL</button></div>
          </div>
        </div>
      </div>

      ${MEALS.map((m) => html`<${MealCard} key=${m.key} s=${s} date=${date} meal=${m} items=${entry.meals[m.key] ?? []} />`)}

      <div class="row wrap">
        <button class="btn sm" onClick=${copyPrevDay}><${Icon} name="copy" />Copiar dia anterior</button>
        ${s.myDiet?.meals?.some((m) => m.items.length) && html`<button class="btn sm" onClick=${() => applyPlan(s.myDiet, date)}><${Icon} name="check" />Registrar minha dieta</button>`}
      </div>
    </div>
  `;
}

function MealCard({ s, date, meal, items }) {
  const tot = sumMacros(items);
  const planMeal = s.myDiet?.meals.find((m) => m.key === meal.key && m.items.length);
  return html`
    <div class="meal">
      <div class="meal-head">
        <h3>${meal.label}</h3>
        ${items.length > 0 && html`<span class="mono tiny">${num(tot.kcal)} kcal · ${num(tot.p)}P</span>`}
        ${items.length > 0 && html`<button class="btn xs" onClick=${() => saveMealFromDiary(items, meal.label)} aria-label="Salvar como refeição" title="Salvar como refeição"><${Icon} name="star" size="14" /></button>`}
        <button class="btn xs dark" onClick=${() => openFoodSearch(date, meal.key)} aria-label=${`Adicionar em ${meal.label}`}><${Icon} name="plus" size="14" /></button>
      </div>
      ${items.map((it) => {
        const f = getFood(it.foodId);
        const m = macrosFor(f, it.g);
        return html`
          <div class="food-li" key=${it.id}>
            <button class="grow" style="background:none;border:0;padding:0;text-align:left" onClick=${() => openPortion(f, { date, meal: meal.key, item: it })}>
              <div class="t">${f?.name ?? 'Alimento removido'}</div>
              <div class="s">${itemQty(f, it)} · ${fmtMacros(m)}</div>
            </button>
            <button class="x-btn" aria-label="Remover" onClick=${() => removeItem(date, meal.key, it.id)}>×</button>
          </div>
        `;
      })}
      ${!items.length && planMeal && html`
        <div class="food-li">
          <span class="grow small muted">Minha dieta: ${planMeal.items.map((x) => getFood(x.foodId)?.name.split(',')[0]).join(', ')}</span>
          <button class="btn xs" onClick=${() => addItems(date, meal.key, planMeal.items.filter((x) => x.g > 0))}>Usar</button>
        </div>
      `}
    </div>
  `;
}

// "2 ovos (100 g)" quando foi lançado em medida caseira; senão "100 g".
function itemQty(f, it) {
  const u = it.u && unitsFor(f).units.find((x) => x.label === it.u);
  return u && it.q ? `${unitText(it.q, u)} (${num(it.g)} g)` : `${num(it.g)} g`;
}

export function addItems(date, meal, items) {
  update((s) => {
    const d = (s.diary[date] ??= { meals: {}, water: 0 });
    const l = (d.meals[meal] ??= []);
    for (const it of items) {
      l.push({ id: uid(), foodId: it.foodId, g: it.g, ...(it.u ? { u: it.u, q: it.q } : {}) });
      s.recentFoods = [it.foodId, ...s.recentFoods.filter((x) => x !== it.foodId)].slice(0, 30);
    }
  });
}

function removeItem(date, meal, id) {
  update((s) => {
    const l = s.diary[date]?.meals?.[meal];
    if (l) s.diary[date].meals[meal] = l.filter((x) => x.id !== id);
  });
}

async function applyPlan(plan, date) {
  const s = getState();
  const has = Object.values(dayEntry(s, date).meals).some((l) => l.length);
  if (has && !(await confirmDialog('Substituir as refeições deste dia pela sua dieta?', { ok: 'Substituir', danger: false }))) return;
  update((st) => {
    const d = (st.diary[date] ??= { meals: {}, water: 0 });
    d.meals = Object.fromEntries(plan.meals.map((m) => [m.key, m.items.filter((it) => it.g > 0).map((it) => ({ id: uid(), foodId: it.foodId, g: it.g, ...(it.u ? { u: it.u, q: it.q } : {}) }))]));
  });
  toast('Minha dieta registrada no diário');
}

// --- Busca de alimentos -----------------------------------------------------------------

function openFoodSearch(date, meal) {
  openModal((close) => html`<${FoodSearch}
    close=${close}
    onPick=${(f) => { close(); openPortion(f, { date, meal }); }}
    onSavedMeal=${(sm) => { close(); addItems(date, meal, sm.items); toast(`${sm.name} adicionada`); }}
    onScanned=${(f, g) => { close(); openPortion(f, { date, meal, defaultG: g }); }}
  />`);
}

// Escaneia e devolve um alimento salvo (já existente ou recém-cadastrado) + porção sugerida.
export function scanFood(onReady) {
  openScanner({
    onFound: (food, g) => onReady(food, g),
    onNew: (prefill) => openCustomFood(null, { prefill, title: prefill.name ? 'Confirmar produto' : 'Cadastrar produto', onSaved: (rec) => onReady(rec, rec.serving ?? 100) }),
  });
}

function FoodSearch({ close, onPick, onSavedMeal, onScanned }) {
  const s = getState();
  const [q, setQ] = useState('');
  const [cat, setCat] = useState(null);
  const results = useMemo(() => {
    if (!q && !cat) {
      const rec = s.recentFoods.map(getFood).filter(Boolean);
      return rec.length ? rec : searchFoods('', { limit: 30 });
    }
    return searchFoods(q, { cat, limit: 60 });
  }, [q, cat]);
  return html`
    <${Sheet} title="Adicionar alimento" onClose=${close} full sub=${html`
      <div class="row">
        <button class="btn sm dark grow" onClick=${() => scanFood((f, g) => (onScanned ? onScanned(f, g) : onPick(f)))}><${Icon} name="scan" />Escanear código</button>
      </div>
      ${onSavedMeal && (s.savedMeals ?? []).length > 0 && html`
        <div class="chips" style="flex-wrap:nowrap;overflow-x:auto;padding-bottom:2px">
          ${(s.savedMeals ?? []).map((sm) => html`<button class="chip saved-chip" style="white-space:nowrap" onClick=${() => onSavedMeal(sm)}>★ ${sm.name} · ${num(sumMacros(sm.items).kcal)} kcal</button>`)}
        </div>
      `}
      <input class="input" type="search" enterkeyhint="search" placeholder="Buscar na TACO: frango, arroz, banana…" value=${q} onInput=${(e) => setQ(e.target.value)} />
      <div class="chips" style="flex-wrap:nowrap;overflow-x:auto;padding-bottom:4px">
        <button class=${`chip ${!cat ? 'on' : ''}`} onClick=${() => setCat(null)}>Todas</button>
        ${TACO_CATEGORIES.map((c, i) => html`<button class=${`chip ${cat === i + 1 ? 'on' : ''}`} style="white-space:nowrap" onClick=${() => setCat(i + 1)}>${c.split(' ')[0].replace(',', '')}</button>`)}
      </div>
    `}>
      ${!q && !cat && s.recentFoods.length > 0 && html`<div class="eyebrow">Recentes</div>`}
      <div class="list">
        ${results.map((f) => html`
          <button class="li btnlike" key=${f.id} onClick=${() => onPick(f)}>
            <div class="grow">
              <div class="t" style="white-space:normal">${f.name}${f.custom ? html` <span class="tag">Meu</span>` : f.extra ? html` <span class="tag">Rótulo</span>` : ''}</div>
              <div class="s mono">100 g · ${num(f.kcal)} kcal · P ${num(f.p, 1)} · C ${num(f.c, 1)} · G ${num(f.f, 1)}${unitsFor(f).units[0] ? html` · <b>1 ${unitsFor(f).units[0].label} = ${num(unitsFor(f).units[0].g)} g</b>` : ''}</div>
            </div>
            <${Icon} name="plus" />
          </button>
        `)}
        ${!results.length && html`<div class="li small muted">Nada encontrado. Cadastre em Dieta → TACO → Novo alimento.</div>`}
      </div>
    <//>
  `;
}

// Escolher um alimento (busca/scanner) e receber o alimento escolhido.
export function pickFood(onPick) {
  openModal((close) => html`<${FoodSearch} close=${close} onPick=${(f) => { close(); onPick(f); }} onScanned=${(f) => { close(); onPick(f); }} />`);
}

export function openPortion(food, ctx) {
  if (!food) return;
  openModal((close) => html`<${Portion} food=${food} ctx=${ctx} close=${close} />`);
}

function Portion({ food, ctx, close }) {
  const { units, preferred } = unitsFor(food);
  // medida inicial: a do item editado; senão a medida caseira preferida (ex.: 1 ovo); senão gramas
  const initUnit = ctx.item?.u ? Math.max(-1, units.findIndex((x) => x.label === ctx.item.u)) : ctx.defaultG == null && preferred && units.length ? 0 : -1;
  const [ui, setUi] = useState(initUnit);
  const [q, setQ] = useState(ctx.item?.u && initUnit >= 0 ? ctx.item.q : 1);
  const [grams, setGrams] = useState(ctx.item?.g ?? ctx.defaultG ?? 100);
  const [meal, setMeal] = useState(ctx.meal);
  const unit = ui >= 0 ? units[ui] : null;
  const g = unit ? Math.round((q || 0) * unit.g * 10) / 10 : grams;
  const m = macrosFor(food, g || 0);
  const pickUnit = (i) => {
    if (i === ui) return;
    if (i < 0) setGrams(g || 100);
    else setQ(unit || !g ? 1 : Math.max(0.5, Math.round((g / units[i].g) * 2) / 2));
    setUi(i);
  };
  const save = () => {
    if (!g || g <= 0) return toast('Informe a quantidade');
    const extra = unit ? { u: unit.label, q } : {};
    if (ctx.onSave) {
      ctx.onSave(food.id, g, extra);
      return close();
    }
    if (ctx.item) {
      update((s) => {
        const src = s.diary[ctx.date].meals[ctx.meal];
        const it = src.find((x) => x.id === ctx.item.id);
        it.g = g;
        if (unit) { it.u = unit.label; it.q = q; } else { delete it.u; delete it.q; }
        if (meal !== ctx.meal) {
          s.diary[ctx.date].meals[ctx.meal] = src.filter((x) => x.id !== it.id);
          (s.diary[ctx.date].meals[meal] ??= []).push(it);
        }
      });
    } else {
      addItems(ctx.date, meal, [{ foodId: food.id, g, ...extra }]);
    }
    close();
  };
  return html`
    <${Sheet} title=${ctx.item ? 'Editar porção' : 'Porção'} onClose=${close} footer=${html`<button class="btn primary block" onClick=${save}>${ctx.item ? 'Salvar' : 'Adicionar'}</button>`}>
      <div>
        <h3>${food.name}</h3>
        <div class="tiny muted mono" style="margin-top:4px">${food.custom ? (food.recipe ? 'Refeição salva como alimento' : 'Alimento personalizado') : food.extra ? 'Valor médio de rótulo' : `TACO · ${categoryName(food.cat)}`}</div>
      </div>
      ${units.length > 0 && html`
        <div class="chips">
          ${units.map((x, i) => html`<button class=${`chip ${ui === i ? 'on' : ''}`} onClick=${() => pickUnit(i)}>${x.label}</button>`)}
          <button class=${`chip ${ui < 0 ? 'on' : ''}`} onClick=${() => pickUnit(-1)}>gramas</button>
        </div>`}
      ${unit
        ? html`
          <${Field} label="Quantidade" hint=${`1 ${unit.label} ≈ ${num(unit.g)} g · total ${num(g)} g`}>
            <${NumInput} key=${`u${ui}`} value=${q} onInput=${setQ} unit=${q > 1 ? unit.plural.split(' (')[0] : unit.label.split(' (')[0]} step="any" onKeyDown=${(e) => e.key === 'Enter' && save()} />
          <//>
          <div class="chips">${[0.5, 1, 2, 3, 4].map((v) => html`<button class=${`chip ${q === v ? 'on' : ''}`} onClick=${() => setQ(v)}>${unitText(v, unit)}</button>`)}</div>`
        : html`
          <${Field} label="Quantidade">
            <${NumInput} key="g" value=${grams} onInput=${setGrams} unit="g" onKeyDown=${(e) => e.key === 'Enter' && save()} />
          <//>
          <div class="chips">${[25, 50, 100, 150, 200, 300].map((v) => html`<button class=${`chip ${grams === v ? 'on' : ''}`} onClick=${() => setGrams(v)}>${v} g</button>`)}</div>`}
      <div class="grid-4">
        <${Stat} v=${num(m.kcal)} l="kcal" />
        <${Stat} v=${num(m.p, 1)} unit="g" l="Prot" />
        <${Stat} v=${num(m.c, 1)} unit="g" l="Carb" />
        <${Stat} v=${num(m.f, 1)} unit="g" l="Gord" />
      </div>
      ${!ctx.onSave && html`
        <${Field} label="Refeição">
          <select class="input" value=${meal} onChange=${(e) => setMeal(e.target.value)}>
            ${MEALS.map((x) => html`<option value=${x.key}>${x.label}</option>`)}
          </select>
        <//>
      `}
    <//>
  `;
}

// --- Refeições salvas ------------------------------------------------------------------

function saveMealFromDiary(items, label) {
  openModal((close) => html`<${SavedMealEditor} initial=${{ name: label, items: items.map((x) => ({ foodId: x.foodId, g: x.g, ...(x.u ? { u: x.u, q: x.q } : {}) })) }} close=${close} />`);
}

function FoodsHub({ s }) {
  const [v, setV] = useState('alimentos');
  return html`
    <div class="stack">
      <${Seg} value=${v} onChange=${setV} options=${[['alimentos', 'Alimentos'], ['refeicoes', 'Refeições salvas']]} />
      ${v === 'alimentos' ? html`<${FoodsTab} s=${s} />` : html`<${SavedMealsTab} s=${s} />`}
    </div>
  `;
}

function SavedMealsTab({ s }) {
  const list = s.savedMeals ?? [];
  return html`
    <div class="stack">
      <p class="small muted">Salve combinações que você repete (ex.: “Café de sempre”) e adicione tudo com um toque no diário. Ou transforme uma receita/marmita em <b>um alimento só</b> (opção “Um alimento só” ao criar).</p>
      <button class="btn primary" onClick=${() => openModal((close) => html`<${SavedMealEditor} close=${close} />`)}><${Icon} name="plus" />Nova refeição</button>
      ${!list.length && html`<${Empty} title="Nenhuma refeição salva" text="Crie aqui ou toque em ★ numa refeição do diário para salvá-la." />`}
      ${list.map((sm) => {
        const t = sumMacros(sm.items);
        return html`
          <div class="meal" key=${sm.id}>
            <div class="meal-head">
              <h3>★ ${sm.name}</h3>
              <span class="mono tiny">${num(t.kcal)} kcal · ${num(t.p)}P</span>
              <button class="btn xs" onClick=${() => openModal((close) => html`<${SavedMealEditor} meal=${sm} close=${close} />`)} aria-label="Editar"><${Icon} name="edit" size="14" /></button>
            </div>
            ${sm.items.map((it, i) => html`<div class="food-li" key=${i}><div class="grow"><div class="t">${getFood(it.foodId)?.name ?? 'Alimento removido'}</div><div class="s">${itemQty(getFood(it.foodId), it)} · ${fmtMacros(macrosFor(it.foodId, it.g))}</div></div></div>`)}
          </div>
        `;
      })}
    </div>
  `;
}

// Refeição → um alimento só: macros por 100 g a partir da soma dos itens; 1 porção = peso total.
export function mealAsFood(name, items, id) {
  const t = sumMacros(items);
  const total = items.reduce((a, it) => a + (Number(it.g) || 0), 0);
  const k = total > 0 ? 100 / total : 0;
  const sodium = items.reduce((a, it) => a + ((getFood(it.foodId)?.sodium || 0) * (Number(it.g) || 0)) / 100, 0);
  const r1 = (v) => Math.round(v * k * 10) / 10;
  return {
    id: id ?? `c-${uid()}`, name, cat: 99,
    kcal: Math.round(t.kcal * k), p: r1(t.p), c: r1(t.c), f: r1(t.f), fiber: r1(t.fiber), sodium: Math.round(sodium * k),
    serving: Math.round(total), recipe: items.map((x) => ({ foodId: x.foodId, g: x.g })),
  };
}

function SavedMealEditor({ meal, initial, close }) {
  const [name, setName] = useState(meal?.name ?? initial?.name ?? '');
  const [items, setItems] = useState(meal?.items ?? initial?.items ?? []);
  const [mode, setMode] = useState('meal');
  const t = sumMacros(items);
  const totalG = items.reduce((a, it) => a + (Number(it.g) || 0), 0);
  const addFood = () => {
    openModal((c2) => html`<${FoodSearch} close=${c2} onPick=${(f) => { c2(); openPortion(f, { onSave: (foodId, g, extra) => setItems((cur) => [...cur, { foodId, g, ...extra }]) }); }} />`);
  };
  const save = () => {
    if (!name.trim()) return toast(mode === 'food' ? 'Dê um nome ao alimento' : 'Dê um nome à refeição');
    if (!items.length) return toast('Adicione ao menos um alimento');
    if (mode === 'food') {
      if (totalG <= 0) return toast('Informe as quantidades');
      const rec = mealAsFood(name.trim(), items);
      update((st) => {
        st.customFoods.push(rec);
        if (meal) st.savedMeals = (st.savedMeals ?? []).filter((x) => x.id !== meal.id);
      });
      toast(`“${rec.name}” virou alimento · 1 porção = ${num(rec.serving)} g`);
      return close();
    }
    update((st) => {
      st.savedMeals ??= [];
      const rec = { id: meal?.id ?? uid(), name: name.trim(), items };
      const i = st.savedMeals.findIndex((x) => x.id === rec.id);
      if (i >= 0) st.savedMeals[i] = rec;
      else st.savedMeals.push(rec);
    });
    toast('Refeição salva');
    close();
  };
  const remove = async () => {
    if (!(await confirmDialog(`Excluir a refeição "${meal.name}"?`, { ok: 'Excluir' }))) return;
    update((st) => { st.savedMeals = (st.savedMeals ?? []).filter((x) => x.id !== meal.id); });
    close();
  };
  return html`
    <${Sheet} title=${meal ? 'Editar refeição' : 'Nova refeição'} onClose=${close} footer=${html`
      ${meal && html`<button class="btn danger" onClick=${remove}><${Icon} name="trash" /></button>`}
      <button class="btn primary grow" onClick=${save}>${mode === 'food' ? 'Salvar como alimento' : 'Salvar'}</button>
    `}>
      <${Field} label="Salvar como">
        <${Seg} value=${mode} onChange=${setMode} options=${[['meal', 'Refeição (itens separados)'], ['food', 'Um alimento só']]} />
      <//>
      <p class="tiny muted">${mode === 'food'
        ? 'Vira um alimento único na busca (ex.: “Marmita de frango”, “Vitamina”). No diário entra como 1 item, em porções ou gramas — não lança cada ingrediente.'
        : 'Ao usar, adiciona cada alimento separado no diário.'}</p>
      <${Field} label="Nome"><input class="input" value=${name} onInput=${(e) => setName(e.target.value)} placeholder=${mode === 'food' ? 'Ex.: Marmita de frango, Bolo de banana fit' : 'Ex.: Café de sempre, Pós-treino'} /><//>
      <div class="mono small">${num(t.kcal)} kcal · P ${num(t.p)} · C ${num(t.c)} · G ${num(t.f)}${mode === 'food' && totalG > 0 ? html` · <b>1 porção = ${num(totalG)} g</b>` : ''}</div>
      <div class="list">
        ${items.map((it, i) => html`
          <div class="food-li" key=${i + ':' + it.foodId}>
            <div class="grow"><div class="t">${getFood(it.foodId)?.name ?? '—'}</div>${it.u && html`<div class="s">${itemQty(getFood(it.foodId), it)}</div>`}</div>
            <div style="width:96px"><${NumInput} value=${it.g} onInput=${(v) => setItems((cur) => cur.map((x, j) => (j === i ? { foodId: x.foodId, g: v || 0 } : x)))} unit="g" /></div>
            <button class="x-btn" aria-label="Remover" onClick=${() => setItems((cur) => cur.filter((_, j) => j !== i))}>×</button>
          </div>
        `)}
      </div>
      <div class="row">
        <button class="btn grow" onClick=${addFood}><${Icon} name="plus" />Alimento</button>
        <button class="btn grow" onClick=${() => scanFood((f, g) => setItems((cur) => [...cur, { foodId: f.id, g }]))}><${Icon} name="scan" />Escanear</button>
      </div>
    <//>
  `;
}

// --- Banco de alimentos -----------------------------------------------------------------

function FoodsTab({ s }) {
  const [q, setQ] = useState('');
  const results = useMemo(() => searchFoods(q, { limit: 80 }), [q, s.customFoods]);
  return html`
    <div class="stack">
      <div class="row">
        <input class="input grow" placeholder=${`Buscar entre ${TACO.length + s.customFoods.length} alimentos`} value=${q} onInput=${(e) => setQ(e.target.value)} />
        <button class="btn dark" onClick=${() => openCustomFood()}><${Icon} name="plus" />Novo</button>
      </div>
      <div class="list">
        ${results.map((f) => html`
          <button class="li btnlike" key=${f.id} onClick=${() => (f.custom ? openCustomFood(f) : null)} style=${f.custom ? '' : 'cursor:default'}>
            <div class="grow">
              <div class="t" style="white-space:normal">${f.name}${f.custom ? html` <span class="tag">Meu</span>` : ''}</div>
              <div class="s mono">${num(f.kcal)} kcal · P ${num(f.p, 1)} · C ${num(f.c, 1)} · G ${num(f.f, 1)} · Fibra ${num(f.fiber, 1)} · Na ${num(f.sodium)}mg</div>
            </div>
          </button>
        `)}
      </div>
      <p class="tiny muted">Tabela Brasileira de Composição de Alimentos (TACO), 4ª ed. — NEPA/UNICAMP. Valores por 100 g.</p>
    </div>
  `;
}

export function openCustomFood(food, { prefill, onSaved, title } = {}) {
  openModal((close) => html`<${CustomFood} food=${food} prefill=${prefill} onSaved=${onSaved} title=${title} close=${close} />`);
}

function CustomFood({ food, prefill, onSaved, title, close }) {
  const [f, setF] = useState(food ?? { name: '', kcal: null, p: null, c: null, f: null, fiber: 0, sodium: 0, ...(prefill ?? {}) });
  const set = (k) => (v) => setF((o) => ({ ...o, [k]: v }));
  const [basis, setBasis] = useState('100');
  const [portion, setPortion] = useState(f.serving ?? 30);
  const save = () => {
    if (!f.name?.trim()) return toast('Informe o nome');
    if (basis === 'porcao') {
      if (!portion || portion <= 0) return toast('Informe o tamanho da porção');
      const k = 100 / portion;
      const conv = (v) => (v == null ? v : Math.round(v * k * 10) / 10);
      f.p = conv(f.p); f.c = conv(f.c); f.f = conv(f.f); f.kcal = f.kcal == null ? null : Math.round(f.kcal * k);
      f.fiber = conv(f.fiber); f.sodium = f.sodium == null ? f.sodium : Math.round(f.sodium * k);
      f.serving = portion;
    }
    const rec = {
      id: food?.id ?? `c-${uid()}`, name: f.name.trim(), cat: 99,
      kcal: f.kcal ?? kcalFromMacros(f.p || 0, f.c || 0, f.f || 0), p: f.p || 0, c: f.c || 0, f: f.f || 0,
      fiber: f.fiber || 0, sodium: f.sodium || 0,
      ...(f.barcode ? { barcode: String(f.barcode) } : {}), ...(f.serving ? { serving: f.serving } : {}),
    };
    update((s) => {
      s.customFoods = s.customFoods.filter((x) => x.id !== rec.id);
      s.customFoods.push(rec);
    });
    close();
    onSaved?.(rec);
  };
  const remove = async () => {
    if (!(await confirmDialog('Excluir este alimento? Registros antigos com ele ficarão sem valores.', { ok: 'Excluir' }))) return;
    update((s) => { s.customFoods = s.customFoods.filter((x) => x.id !== food.id); });
    close();
  };
  return html`
    <${Sheet} title=${title ?? (food ? 'Editar alimento' : 'Novo alimento')} onClose=${close} footer=${html`
      ${food && html`<button class="btn" onClick=${remove} aria-label="Excluir"><${Icon} name="trash" /></button>`}
      <button class="btn primary grow" onClick=${save}>Salvar</button>
    `}>
      <${Field} label="Nome"><input class="input" value=${f.name} onInput=${(e) => set('name')(e.target.value)} placeholder="Ex.: Barra de proteína X" /><//>
      <${Field} label="Valores informados por" hint=${basis === 'porcao' ? 'Copie direto do rótulo; o app converte para 100 g ao salvar.' : null}>
        <div class="row">
          <${Seg} value=${basis} onChange=${setBasis} options=${[['100', '100 g'], ['porcao', 'Porção']]} />
          ${basis === 'porcao' && html`<div style="width:120px"><${NumInput} value=${portion} onInput=${setPortion} unit="g" /></div>`}
        </div>
      <//>
      <div class="grid-2">
        <${Field} label="Proteína"><${NumInput} value=${f.p} onInput=${set('p')} unit="g" /><//>
        <${Field} label="Carboidrato"><${NumInput} value=${f.c} onInput=${set('c')} unit="g" /><//>
        <${Field} label="Gordura"><${NumInput} value=${f.f} onInput=${set('f')} unit="g" /><//>
        <${Field} label="Kcal" hint="Vazio = calcula pelos macros"><${NumInput} value=${f.kcal} onInput=${set('kcal')} /><//>
        <${Field} label="Fibra"><${NumInput} value=${f.fiber} onInput=${set('fiber')} unit="g" /><//>
        <${Field} label="Sódio"><${NumInput} value=${f.sodium} onInput=${set('sodium')} unit="mg" /><//>
      </div>
      <${Field} label="Código de barras (opcional)" hint="Com o código salvo, escanear de novo já encontra este alimento.">
        <input class="input num" inputmode="numeric" value=${f.barcode ?? ''} onInput=${(e) => set('barcode')(e.target.value.replace(/\D/g, ''))} />
      <//>
    <//>
  `;
}

