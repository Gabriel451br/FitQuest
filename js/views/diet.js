// DIETA (estilo MacroFactor): diário alimentar, "Minha dieta" (nutricionista assistido),
// gasto calórico adaptativo com check-in a cada 14 dias e banco de alimentos.
import { html, useState, useMemo } from '../lib.js';
import { update, getState, targets, targetsFor, dayEntry, MEALS } from '../store.js';
import { searchFoods, getFood, macrosFor, sumMacros, itemMacros, itemName, categoryName } from '../foods.js';
import { foodHistory, defaultPortion, lastMeal, remaining, weekIntake } from '../foodlog.js';
import { traitOf } from '../data/foodtraits.js';
import { mealOptions, defaultGen, resolvePlan } from '../dietgen.js';
import { TACO, TACO_CATEGORIES } from '../data/taco.js';
import { kcalFromMacros } from '../calc.js';
import { Icon, openModal, Sheet, Field, NumInput, Seg, toast, confirmDialog, choiceDialog, Stat, Empty } from '../ui.js';
import { openScanner } from './scanner.js';
import { unitsFor, unitText } from '../data/units.js';
import { MyDietTab } from './mydiet.js';
import { EnergyTab, CheckInBanner } from './energy.js';
import { addWater } from '../actions.js';
import { go } from '../nav.js';
import { addDays, fmtDate, weekdayShort, weekDays, parseKey, num, uid } from '../util.js';

const TABS = [['diario', 'Diário'], ['dieta', 'Plano'], ['gasto', 'Metas'], ['alimentos', 'Alimentos']];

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

const fmtMacros = (m) => `${num(m.kcal)} kcal · P${num(m.p)} C${num(m.c)} G${num(m.f)}`;

// --- Diário ------------------------------------------------------------------------

function DiaryTab({ s, today }) {
  const [date, setDate] = useState(today);
  const [left, setLeft] = useState(false);
  const base = targets(s);
  const t = targetsFor(s, date, base);
  const entry = dayEntry(s, date);
  const all = MEALS.flatMap((m) => entry.meals[m.key] ?? []);
  const tot = sumMacros(all);
  const label = date === today ? 'Hoje' : date === addDays(today, -1) ? 'Ontem' : `${weekdayShort(date)} ${fmtDate(date)}`;
  const wk = weekIntake(s, weekDays(date), (d) => targetsFor(s, d, base));
  const rem = remaining(t, tot);

  const copyPrevDay = async () => {
    const prev = dayEntry(s, addDays(date, -1));
    if (!Object.values(prev.meals).some((l) => l.length)) return toast('Dia anterior vazio');
    if (all.length && !(await confirmDialog('Substituir as refeições deste dia pelas do dia anterior?', { ok: 'Substituir', danger: false }))) return;
    update((st) => {
      const d = (st.diary[date] ??= { meals: {}, water: 0 });
      d.meals = Object.fromEntries(Object.entries(prev.meals).map(([k, l]) => [k, l.map((it) => ({ ...it, id: uid() }))]));
    });
  };
  const over = tot.kcal > t.kcal * 1.05;

  return html`
    <div class="stack">
      <${CheckInBanner} s=${s} today=${today} />
      <div class="fl-top">
        <div class="date-nav">
          <button onClick=${() => setDate(addDays(date, -1))} aria-label="Dia anterior">‹</button>
          <div class="lbl">${label}${t.dayType ? html`<small> · ${t.dayType}</small>` : ''}</div>
          <button onClick=${() => setDate(addDays(date, 1))} disabled=${date >= today} aria-label="Próximo dia">›</button>
        </div>
        <div class="fl-week">
          ${weekDays(date).map((d) => {
            const k = sumMacros(Object.values(s.diary[d]?.meals ?? {}).flat()).kcal;
            const tk = targetsFor(s, d, base).kcal;
            const r = k / tk;
            return html`<button class=${`${d === date ? 'on' : ''} ${k && Math.abs(r - 1) <= 0.1 ? 'hit' : ''}`} disabled=${d > today} onClick=${() => setDate(d)} aria-label=${`${weekdayShort(d)} ${fmtDate(d)}: ${num(k)} kcal`}>
              <span class="b"><i style=${`height:${Math.min(100, r * 100)}%`}></i></span><small>${weekdayShort(d)[0]}</small></button>`;
          })}
        </div>
        <button class="fl-head" onClick=${() => setLeft(!left)} aria-label="Alternar entre consumido e restante">
          <span class=${`fl-kcal ${over ? 'over' : ''}`}><b>${num(left ? Math.abs(rem.kcalLeft) : tot.kcal)}</b><small>${left ? (rem.kcalLeft >= 0 ? 'kcal restantes' : 'kcal acima') : `de ${num(t.kcal)} kcal`}</small></span>
          <span class="fl-toggle">${left ? 'Restante' : 'Consumido'} ⇄</span>
        </button>
        <div class="fl-macros">
          ${[['Proteína', 'p', tot.p, t.protein], ['Carbo', 'c', tot.c, t.carbs], ['Gordura', 'f', tot.f, t.fat]].map(([l, k, v, g]) => html`
            <div class=${`fl-m ${k}`}><span>${l}</span><i><u style=${`width:${Math.min(100, (v / Math.max(1, g)) * 100)}%`}></u></i>
            <b>${left ? num(Math.abs(g - v)) : num(v)}<small>${left ? (g - v >= 0 ? ' g faltam' : ' g acima') : ` / ${num(g)} g`}</small></b></div>`)}
        </div>
        <div class="fl-foot"><span>Fibra ${num(tot.fiber)} de ${num(t.fiber)} g</span>${wk && html`<span>Semana: ${num(wk.kcal)} kcal/dia (${wk.n} ${wk.n === 1 ? 'dia' : 'dias'})</span>`}</div>
      </div>

      ${MEALS.map((m) => html`<${MealCard} key=${m.key} s=${s} date=${date} meal=${m} items=${entry.meals[m.key] ?? []} />`)}

      <div class="card tight fl-water">
        <${Icon} name="water" /><span class="grow">Água <b class="mono">${num((entry.water || 0) / 1000, 2)}</b> de ${num((t.water ?? 0) / 1000, 1)} L</span>
        <button class="btn xs" onClick=${() => addWater(date, -250)} aria-label="Remover 250 ml">−</button>
        <button class="btn xs dark" onClick=${() => addWater(date, 250)}>+250</button>
        <button class="btn xs dark" onClick=${() => addWater(date, 500)}>+500</button>
      </div>

      ${rem.kcal >= 150 && tot.kcal > 0 && html`
        <button class="nd-fill" onClick=${() => openCloseDay(date, rem)}>
          <span class="grow"><b>O que comer para fechar o dia?</b><span>Faltam ${num(rem.p)} g de proteína, ${num(rem.c)} g de carbo e ${num(rem.f)} g de gordura. Mostro refeições prontas para isso.</span></span>
          <${Icon} name="chev" />
        </button>`}

      <div class="row wrap">
        <button class="btn sm" onClick=${copyPrevDay}><${Icon} name="copy" />Copiar dia anterior</button>
        ${s.myDiet?.meals?.some((m) => m.items.length) && html`<button class="btn sm" onClick=${() => applyPlan(planFor(s, date), date)}><${Icon} name="check" />Registrar meu plano</button>`}
      </div>
      ${tot.kcal > 0 && html`
        <label class="fl-partial"><input type="checkbox" checked=${!!s.diary[date]?.partial} onChange=${(e) => update((st) => { if (e.target.checked) st.diary[date].partial = true; else delete st.diary[date].partial; })} />
        <span>Faltou registrar coisa neste dia <small>(fica fora do cálculo do seu gasto)</small></span></label>`}
    </div>
  `;
}

// Plano com as quantidades do dia (dia de treino × descanso, se a ciclagem estiver ligada).
const planFor = (s, date) => (s.myDiet && s.nutrition?.cycle?.on && !s.manualTargets ? resolvePlan(s.myDiet, targetsFor(s, date)) : s.myDiet);

// Refeições prontas para o que ainda falta no dia.
function openCloseDay(date, rem) {
  const key = rem.kcal > 480 ? 'jantar' : 'lanche2';
  const target = { p: rem.p, c: rem.c, f: rem.f, kcal: rem.kcal };
  const gen = { ...defaultGen(), ...(getState().myDiet?.gen ?? {}), seed: parseKey(date).getDate() };
  const list = mealOptions(key, target, gen, { count: 6 });
  openModal((close) => html`
    <${Sheet} title="Fechar o dia" full onClose=${close}>
      <p class="small muted">Faltam ${num(rem.kcal)} kcal · P ${rem.p} · C ${rem.c} · G ${rem.f}. Toque para registrar${key === 'jantar' ? ' no jantar' : ' no lanche da tarde'}.</p>
      <div class="nd-ideas">
        ${list.map((r) => html`<button class="nd-idea" onClick=${() => { addItems(date, key, r.items); toast(`${r.name} registrado`); close(); }}>
          <span class="row-sb"><b>${r.name}</b><span class=${`nd-badge ${r.st.ok ? 'ok' : ''}`}>${num(r.st.totals.kcal)} kcal</span></span>
          <span class="nd-idea-s">${r.items.map((i) => `${traitOf(i.foodId)?.name ?? getFood(i.foodId).name.split(',')[0]} ${num(i.g)} g`).join(' · ')}</span>
        </button>`)}
      </div>
    <//>`);
}

function MealCard({ s, date, meal, items }) {
  const tot = sumMacros(items);
  const planMeal = items.length ? null : planFor(s, date)?.meals.find((m) => m.key === meal.key && m.items.length);
  const last = items.length ? null : lastMeal(s, meal.key, date);
  const menu = async () => {
    const v = await choiceDialog(meal.label, null, [
      { value: 'save', label: 'Salvar como refeição' },
      { value: 'plan', label: 'Copiar para outro dia' },
      { value: 'clear', label: 'Limpar refeição', danger: true },
    ]);
    if (v === 'save') saveMealFromDiary(items, meal.label);
    if (v === 'clear') update((st) => { st.diary[date].meals[meal.key] = []; });
    if (v === 'plan') openCopyMeal(items, meal, date);
  };
  return html`
    <div class="meal">
      <div class="meal-head">
        <h3>${meal.label}</h3>
        ${items.length > 0 && html`<span class="fl-tot"><b>${num(tot.kcal)}</b> P ${num(tot.p)} C ${num(tot.c)} G ${num(tot.f)}</span>`}
        ${items.length > 0 && html`<button class="tw-icon" onClick=${menu} aria-label=${`Opções de ${meal.label}`}><${Icon} name="dots" size="18" /></button>`}
        <button class="btn xs dark" onClick=${() => openLogger(date, meal.key)} aria-label=${`Adicionar em ${meal.label}`}><${Icon} name="plus" size="14" /></button>
      </div>
      ${items.map((it) => {
        const f = getFood(it.foodId);
        const m = itemMacros(it);
        return html`
          <div class="food-li" key=${it.id}>
            <button class="grow" style="background:none;border:0;padding:0;text-align:left" onClick=${() => (it.inl ? openQuickAdd({ item: it, onSave: (inl) => update((st) => { st.diary[date].meals[meal.key].find((x) => x.id === it.id).inl = inl; }) }) : openPortion(f, { date, meal: meal.key, item: it }))}>
              <div class="t">${itemName(it)}</div>
              <div class="s">${it.inl ? 'adição rápida' : itemQty(f, it)} · ${fmtMacros(m)}</div>
            </button>
            <button class="x-btn" aria-label="Remover" onClick=${() => removeItem(date, meal.key, it.id)}>×</button>
          </div>
        `;
      })}
      ${!items.length && (planMeal || last) && html`
        <div class="fl-fast">
          ${planMeal && html`<button onClick=${() => addItems(date, meal.key, planMeal.items.filter((x) => x.g > 0))}><b>Do plano</b><span>${planMeal.items.filter((x) => x.g > 0).map((x) => getFood(x.foodId)?.name.split(',')[0]).join(', ')}</span></button>`}
          ${last && html`<button onClick=${() => addItems(date, meal.key, last.items)}><b>Repetir ${last.date === addDays(date, -1) ? 'ontem' : fmtDate(last.date)}</b><span>${num(last.totals.kcal)} kcal · ${last.items.map((x) => itemName(x).split(',')[0]).join(', ')}</span></button>`}
        </div>`}
    </div>
  `;
}

function openCopyMeal(items, meal, from) {
  openModal((close) => {
    const days = [1, 2, 3, 4, 5, 6, 7].map((i) => addDays(from, i));
    return html`<${Sheet} title=${`Copiar ${meal.label.toLowerCase()}`} onClose=${close}>
      <p class="small muted">Para qual dia?</p>
      <div class="chips">${[addDays(from, -1), ...days].map((d) => html`<button class="chip" onClick=${() => { addItems(d, meal.key, items); toast(`Copiado para ${fmtDate(d)}`); close(); }}>${weekdayShort(d)} ${fmtDate(d)}</button>`)}</div>
    <//>`;
  });
}

// Lançamento sem alimento: só os macros (rótulo, restaurante, estimativa).
export function openQuickAdd({ item, onSave }) {
  openModal((close) => html`<${QuickAdd} item=${item} onSave=${onSave} close=${close} />`);
}
function QuickAdd({ item, onSave, close }) {
  const [v, setV] = useState(item?.inl ?? { name: '', kcal: null, p: null, c: null, f: null });
  const set = (k) => (x) => setV((o) => ({ ...o, [k]: x }));
  const auto = kcalFromMacros(v.p || 0, v.c || 0, v.f || 0);
  const save = () => {
    const kcal = v.kcal ?? auto;
    if (!kcal) return toast('Informe calorias ou macros');
    onSave({ name: v.name?.trim() || 'Adição rápida', kcal, p: v.p || 0, c: v.c || 0, f: v.f || 0 });
    close();
  };
  return html`
    <${Sheet} title="Adição rápida" onClose=${close} footer=${html`<button class="btn primary block" onClick=${save}>Salvar</button>`}>
      <${Field} label="Nome (opcional)"><input class="input" value=${v.name} onInput=${(e) => set('name')(e.target.value)} placeholder="Ex.: Almoço no restaurante" /><//>
      <div class="grid-3">
        <${Field} label="Proteína"><${NumInput} value=${v.p} onInput=${set('p')} unit="g" /><//>
        <${Field} label="Carbo"><${NumInput} value=${v.c} onInput=${set('c')} unit="g" /><//>
        <${Field} label="Gordura"><${NumInput} value=${v.f} onInput=${set('f')} unit="g" /><//>
      </div>
      <${Field} label="Calorias" hint=${auto ? `Pelos macros: ${num(auto)} kcal. Deixe vazio para usar esse valor.` : 'Só as calorias já servem.'}><${NumInput} value=${v.kcal} onInput=${set('kcal')} unit="kcal" /><//>
    <//>`;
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
      if (it.inl) { l.push({ id: uid(), foodId: 'quick', g: 0, inl: { ...it.inl } }); continue; }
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
  toast('Plano registrado no diário');
}

// --- Busca de alimentos -----------------------------------------------------------------

// Prato: escolhe vários alimentos, cada um já com a porção de costume, e registra de uma vez.
export function openLogger(date, meal) {
  openModal((close) => html`<${Logger} date=${date} initialMeal=${meal} close=${close} />`);
}

function Logger({ date, initialMeal, close }) {
  const s = getState();
  const [meal, setMeal] = useState(initialMeal);
  const [q, setQ] = useState('');
  const [tab, setTab] = useState('freq');
  const [plate, setPlate] = useState([]);
  const [open, setOpen] = useState(false);
  const hist = useMemo(() => foodHistory(s, meal, date), [meal]);
  const last = useMemo(() => lastMeal(s, meal, date), [meal]);
  const list = useMemo(() => {
    if (q) return searchFoods(q, { limit: 60 }).map((f) => f.id);
    const ids = hist.map((h) => h.foodId);
    return ids.length ? ids : searchFoods('', { limit: 30 }).map((f) => f.id);
  }, [q, hist]);
  const saved = s.savedMeals ?? [];
  const put = (it) => setPlate((p) => [...p, { ...it, k: uid() }]);
  const toggle = (id) => (plate.some((x) => x.foodId === id) ? setPlate((p) => p.filter((x) => x.foodId !== id)) : put(defaultPortion(id, hist)));
  const edit = (id) => {
    const cur = plate.find((x) => x.foodId === id);
    const base = cur ?? defaultPortion(id, hist);
    openPortion(getFood(id), { item: base, isNew: !cur, onSave: (foodId, g, extra) => setPlate((p) => {
      const it = { foodId, g, ...extra, k: cur?.k ?? uid() };
      return cur ? p.map((x) => (x.k === cur.k ? it : x)) : [...p, it];
    }) });
  };
  const tot = sumMacros(plate);
  const day = targetsFor(s, date);
  const eaten = sumMacros(Object.values(dayEntry(s, date).meals).flat());
  const after = Math.round(day.kcal - eaten.kcal - tot.kcal);
  const save = () => { addItems(date, meal, plate); toast(`${plate.length} ${plate.length > 1 ? 'itens registrados' : 'item registrado'}`); close(); };
  const row = (id) => {
    const f = getFood(id);
    const inPlate = plate.find((x) => x.foodId === id);
    const it = inPlate ?? defaultPortion(id, hist);
    const m = itemMacros(it);
    return html`
      <div class=${`fl-row ${inPlate ? 'on' : ''}`} key=${id}>
        <button class="grow" onClick=${() => edit(id)}>
          <span class="t">${f.name}</span>
          <span class="s">${itemQty(f, it)} · <b>${num(m.kcal)} kcal</b> · P ${num(m.p)} C ${num(m.c)} G ${num(m.f)}</span>
        </button>
        <button class="fl-add" aria-label=${inPlate ? `Tirar ${f.name}` : `Adicionar ${f.name}`} aria-pressed=${!!inPlate} onClick=${() => toggle(id)}><${Icon} name=${inPlate ? 'check' : 'plus'} /></button>
      </div>`;
  };
  return html`
    <${Sheet} title="Registrar" onClose=${async () => { if (!plate.length || (await confirmDialog('Sair sem registrar o prato?', { ok: 'Sair' }))) close(); }} full
      sub=${html`
        <div class="fl-search"><input class="input" type="search" enterkeyhint="search" placeholder="Buscar alimento" value=${q} onInput=${(e) => setQ(e.target.value)} />
        <button class="btn dark" aria-label="Escanear código de barras" onClick=${() => scanFood((f, g) => put({ foodId: f.id, g }))}><${Icon} name="scan" /></button></div>
        <div class="fl-meals">${MEALS.map((m) => html`<button class=${meal === m.key ? 'on' : ''} ref=${meal === m.key ? (el) => el?.scrollIntoView({ inline: 'center', block: 'nearest' }) : null} onClick=${() => setMeal(m.key)}>${m.label.replace('Café da manhã', 'Café').replace('Lanche da ', 'L. ')}</button>`)}</div>
        ${!q && html`<${Seg} value=${tab} onChange=${setTab} options=${[['freq', 'De costume'], ['meals', `Refeições${saved.length ? ` (${saved.length})` : ''}`], ['quick', 'Rápida']]} />`}`}
      footer=${plate.length > 0 && html`
        <div class="fl-plate">
          ${open && html`<div class="fl-plate-list">${plate.map((it) => html`<div key=${it.k}><button class="grow" onClick=${() => (it.inl ? null : edit(it.foodId))}>${itemName(it)} <small>${it.inl ? '' : itemQty(getFood(it.foodId), it)}</small></button><button class="x-btn" aria-label="Tirar" onClick=${() => setPlate((p) => p.filter((x) => x.k !== it.k))}>×</button></div>`)}</div>`}
          <div class="row">
            <button class="fl-plate-sum grow" onClick=${() => setOpen(!open)} aria-expanded=${open}><b>${plate.length} ${plate.length > 1 ? 'itens' : 'item'} · ${num(tot.kcal)} kcal</b><small>P ${num(tot.p)} C ${num(tot.c)} G ${num(tot.f)} · ${after >= 0 ? `sobram ${num(after)}` : `passa ${num(-after)}`} kcal</small></button>
            <button class="btn primary" onClick=${save}>Registrar</button>
          </div>
        </div>`}>
      ${q || tab === 'freq' ? html`
        ${!q && last && html`<button class="fl-repeat" onClick=${() => last.items.forEach(put)}><span class="grow"><b>Repetir ${last.date === addDays(date, -1) ? 'ontem' : fmtDate(last.date)}</b><span>${last.items.map((x) => itemName(x).split(',')[0]).join(', ')}</span></span><em>${num(last.totals.kcal)} kcal</em></button>`}
        <div class="fl-list">${list.map(row)}</div>
        ${q && !list.length && html`<div class="stack-sm"><p class="small muted">Nada encontrado para “${q}”.</p><button class="btn" onClick=${() => openCustomFood(null, { prefill: { name: q }, onSaved: (rec) => put({ foodId: rec.id, g: rec.serving ?? 100 }) })}><${Icon} name="plus" />Cadastrar “${q}”</button></div>`}`
      : tab === 'meals' ? html`
        ${!saved.length && html`<${Empty} title="Nenhuma refeição salva" text="Em qualquer refeição do diário, toque em ⋯ e “Salvar como refeição”." />`}
        <div class="fl-list">${saved.map((sm) => html`<div class="fl-row" key=${sm.id}><button class="grow" onClick=${() => sm.items.forEach(put)}><span class="t">${sm.name}</span><span class="s"><b>${num(sumMacros(sm.items).kcal)} kcal</b> · ${sm.items.map((i) => itemName(i).split(',')[0]).join(', ')}</span></button><button class="fl-add" aria-label=${`Adicionar ${sm.name}`} onClick=${() => sm.items.forEach(put)}><${Icon} name="plus" /></button></div>`)}</div>`
      : html`<p class="small muted">Comeu fora ou só tem os macros? Lance o valor direto, sem procurar alimento.</p><button class="btn" onClick=${() => openQuickAdd({ onSave: (inl) => put({ foodId: 'quick', g: 0, inl }) })}><${Icon} name="plus" />Informar calorias e macros</button>`}
    <//>`;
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
    <${Sheet} title=${ctx.item && !ctx.isNew ? 'Editar porção' : 'Porção'} onClose=${close} footer=${html`<button class="btn primary block" onClick=${save}>${ctx.item && !ctx.isNew ? 'Salvar' : 'Adicionar'}</button>`}>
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
  openModal((close) => html`<${SavedMealEditor} initial=${{ name: label, items: items.filter((x) => !x.inl).map((x) => ({ foodId: x.foodId, g: x.g, ...(x.u ? { u: x.u, q: x.q } : {}) })) }} close=${close} />`);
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

