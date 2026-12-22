// Avaliação física: composição (fita, dobras ou exame), perímetros guiados pelo mapa do corpo,
// fotos e o relatório do que mudou.
import { html, useState, useEffect, useMemo } from '../lib.js';
import { update, getState, latestWeight } from '../store.js';
import { estimateBf, bfClass, composition, age } from '../calc.js';
import { MEASURES, measureOf, assessmentsAsc, FOLDS, FOLD_SETS, bfFolds, METHOD_LABEL, compareAssessments, ffmi, GRADES } from '../physique.js';
import { putPhoto, getPhoto, deletePhoto, compressImage } from '../photos.js';
import { Icon, openModal, Sheet, Field, NumInput, Seg, toast, confirmDialog, Empty } from '../ui.js';
import { BodyMap } from './bodymap.js';
import { dateKey, diffDays, fmtDate, num, uid } from '../util.js';

export const POSES = [['front', 'Frente'], ['side', 'Lado'], ['back', 'Costas']];
const sgn = (v, d = 1) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${num(Math.abs(v), d)}`;
const EPS = 0.05;

export function openAssessment(existing) {
  openModal((close) => html`<${AssessmentForm} existing=${existing} close=${close} />`);
}

const STEPS = ['Composição', 'Medidas', 'Fotos'];
// músculo tocado no mapa → primeira medida correspondente
const FIRST = { peito: 'chest', costas: 'chest', ombros: 'shoulders', trapezio: 'shoulders', biceps: 'armR', triceps: 'armR', antebraco: 'foreR', abdomen: 'waist', gluteos: 'hip', quadriceps: 'thighR', posterior: 'thighR', panturrilha: 'calfR', pescoco: 'neck' };

function AssessmentForm({ existing, close }) {
  const s = getState();
  const sex = s.profile.sex;
  const past = assessmentsAsc(s).filter((a) => a.id !== existing?.id && a.date <= (existing?.date ?? '9999'));
  const prevOf = (k) => { for (let i = past.length - 1; i >= 0; i--) { const v = measureOf(past[i], k); if (v) return v; } return null; };
  const last = past[past.length - 1];
  const [m, setM] = useState(() => (existing ? structuredClone(existing) : { date: dateKey(), kg: latestWeight(s), waist: null, neck: null, hip: null, m: {}, folds: {}, photos: [], method: ['jp3', 'jp7', 'manual'].includes(last?.method) ? last.method : 'navy' }));
  const [step, setStep] = useState(0);
  const [cur, setCur] = useState('chest');
  const [thumbs, setThumbs] = useState({});
  const kind = ['jp3', 'jp7', 'manual'].includes(m.method) ? m.method : 'fita';
  const set = (k) => (v) => setM((o) => ({ ...o, [k]: v }));
  const setMeas = (k) => (v) => setM((o) => (MEASURES[k].top ? { ...o, [k]: v } : { ...o, m: { ...(o.m ?? {}), [k]: v } }));
  const tape = estimateBf({ sex, height: s.profile.height, neck: m.neck, waist: m.waist, hip: m.hip });
  const est = kind === 'fita' ? { bf: tape.bf, method: tape.method }
    : kind === 'manual' ? { bf: m.bfManual ?? (existing?.method === 'manual' && m.bfManual === undefined ? existing.bf : null), method: 'manual' }
      : { bf: bfFolds({ protocol: kind, sex, ageYears: age(s.profile.birthYear), folds: m.folds }), method: kind };
  const f = ffmi(m.kg, est.bf, s.profile.height, sex);

  useEffect(() => {
    (async () => {
      const out = {};
      for (const p of m.photos ?? []) out[p.id] = (await getPhoto(p.id))?.data;
      setThumbs(out);
    })();
  }, []);

  const addPhoto = async (pose, file) => {
    if (!file) return;
    try {
      const data = await compressImage(file);
      const id = uid();
      await putPhoto({ id, data, date: m.date, pose });
      const old = m.photos.find((p) => p.pose === pose);
      if (old && !existing?.photos?.some((p) => p.id === old.id)) await deletePhoto(old.id);
      setM((o) => ({ ...o, photos: [...o.photos.filter((p) => p.pose !== pose), { id, pose }] }));
      setThumbs((t) => ({ ...t, [id]: data }));
    } catch {
      toast('Não foi possível carregar a foto');
    }
  };

  const save = async () => {
    if (!m.kg) { setStep(0); return toast('Informe o peso'); }
    const clean = (o) => Object.fromEntries(Object.entries(o ?? {}).filter(([, v]) => Number(v) > 0));
    const { bfManual, ...rest } = m;
    const rec = { ...rest, m: clean(m.m), folds: clean(m.folds), id: existing?.id ?? uid(), bf: est.bf, method: est.bf != null ? est.method : null };
    if (rec.bf == null && !Object.keys(MEASURES).some((k) => measureOf(rec, k)) && !rec.photos.length) return toast('Preencha pelo menos uma medida');
    // fotos substituídas numa edição saem do IndexedDB
    for (const p of existing?.photos ?? []) if (!rec.photos.some((x) => x.id === p.id)) await deletePhoto(p.id);
    update((st) => {
      st.assessments = st.assessments.filter((x) => x.id !== rec.id);
      st.assessments.push(rec);
      st.weights = st.weights.filter((w) => w.date !== rec.date);
      st.weights.push({ date: rec.date, kg: rec.kg });
      st.weights.sort((a, b) => a.date.localeCompare(b.date));
    });
    close();
    if (!existing) openReport(rec.id);
  };

  // fecha sem salvar: remove do IndexedDB as fotos adicionadas nesta edição
  const cancel = async () => {
    for (const p of m.photos ?? []) if (!existing?.photos?.some((x) => x.id === p.id)) await deletePhoto(p.id);
    close();
  };

  const input = (k) => {
    const v = measureOf(m, k);
    const p = prevOf(k);
    return html`
      <label class=${`as-in ${cur === k ? 'cur' : ''}`} key=${k} id=${`as-${k}`}>
        <span class="grow"><b>${MEASURES[k].label}</b><small>${p ? (v ? `${sgn(Math.round((v - p) * 10) / 10)} desde a última (${num(p, 1)})` : `última: ${num(p, 1)} cm`) : 'primeira vez'}</small></span>
        <span class="as-num" onFocusIn=${() => setCur(k)}><${NumInput} value=${v} onInput=${setMeas(k)} unit="cm" step="0.5" /></span>
      </label>`;
  };
  const tap = (mm) => {
    const k = FIRST[mm];
    setCur(k);
    const el = document.getElementById(`as-${k}`);
    el?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    el?.querySelector('input')?.focus({ preventScroll: true });
  };
  const filled = (mm) => Object.entries(MEASURES).some(([k, M]) => M.muscles.includes(mm) && measureOf(m, k));
  const isCur = (mm) => MEASURES[cur].muscles.includes(mm);

  const pages = [
    () => html`
      <div class="grid-2">
        <${Field} label="Data"><input class="input" type="date" value=${m.date} max=${dateKey()} onChange=${(e) => set('date')(e.target.value || dateKey())} /><//>
        <${Field} label="Peso"><${NumInput} value=${m.kg} onInput=${set('kg')} unit="kg" step="0.1" /><//>
      </div>
      <${Field} label="Como medir a gordura"><${Seg} value=${kind} onChange=${(v) => setM((o) => ({ ...o, method: v === 'fita' ? 'navy' : v }))} options=${[['fita', 'Fita'], ['jp3', '3 dobras'], ['jp7', '7 dobras'], ['manual', 'Exame']]} /><//>
      ${kind === 'fita' && html`
        <div class="as-list">${['waist', 'neck', ...(sex === 'F' ? ['hip'] : [])].map(input)}</div>
        <p class="small muted">${MEASURES[['waist', 'neck', 'hip'].includes(cur) ? cur : 'waist'].hint}</p>`}
      ${(kind === 'jp3' || kind === 'jp7') && html`
        <div class="as-list">${FOLD_SETS[kind][sex === 'F' ? 'F' : 'M'].map((k) => html`
          <label class="as-in" key=${k}><span class="grow"><b>${FOLDS[k].label}</b><small>${FOLDS[k].hint}</small></span><span class="as-num"><${NumInput} value=${m.folds?.[k] ?? null} onInput=${(v) => setM((o) => ({ ...o, folds: { ...(o.folds ?? {}), [k]: v } }))} unit="mm" step="0.5" /></span></label>`)}</div>
        <p class="small muted">Lado direito do corpo, músculo relaxado. Meça 3 vezes cada dobra e use a média.</p>`}
      ${kind === 'manual' && html`<${Field} label="% de gordura do exame" hint="Bioimpedância, DEXA ou avaliação de um profissional."><${NumInput} value=${m.bfManual ?? est.bf} onInput=${set('bfManual')} unit="%" step="0.1" /><//>`}
      <div class="as-res">
        <div><small>Gordura</small><b>${est.bf != null ? `${num(est.bf, 1)}%` : '—'}</b><span>${est.bf != null ? bfClass(est.bf, sex) : 'complete as medidas'}</span></div>
        <div><small>Massa magra</small><b>${est.bf != null && m.kg ? num(composition(m.kg, est.bf).leanKg, 1) : '—'}</b><span>kg</span></div>
        <div><small>FFMI</small><b>${f ? num(f.value, 1) : '—'}</b><span>${f ? GRADES[f.grade] : ''}</span></div>
      </div>
      ${last?.method && est.bf != null && last.method !== est.method && html`<p class="small muted">A última avaliação usou ${METHOD_LABEL[last.method]}. Métodos diferentes dão números diferentes: para comparar, repita sempre o mesmo.</p>`}`,
    () => html`
      <div class="as-map"><${BodyMap} cls=${(mm) => (isCur(mm) ? 'p-foco' : filled(mm) ? 'p-normal' : 'p-off')} onTap=${tap} />
      <p class="as-hint"><b>${MEASURES[cur].label}</b>${MEASURES[cur].hint}</p></div>
      <div class="as-list">${Object.keys(MEASURES).map(input)}</div>
      <p class="small muted">Preencha só o que quiser acompanhar. Fita justa, sem apertar a pele, sempre no mesmo horário.</p>`,
    () => html`
      <div class="photo-grid">
        ${POSES.map(([pose, label]) => {
          const p = (m.photos ?? []).find((x) => x.pose === pose);
          return html`
            <label class=${`photo-slot ${p ? 'has' : ''}`} style="cursor:pointer">
              <input type="file" accept="image/*" class="sr" onChange=${(e) => addPhoto(pose, e.target.files[0])} />
              ${p && thumbs[p.id] ? html`<img src=${thumbs[p.id]} alt=${label} />` : html`<span><${Icon} name="camera" /><br />${label}</span>`}
              ${p && html`<span class="lbl">${label}</span>`}
            </label>`;
        })}
      </div>
      <p class="small muted">Mesma luz, mesmo lugar e mesma hora, de preferência em jejum. Opcional.</p>`,
  ];
  return html`
    <${Sheet} title=${existing ? 'Editar avaliação' : 'Avaliação física'} full onClose=${cancel} footer=${html`<div class="pw-nav">
        ${step > 0 && html`<button class="btn" onClick=${() => setStep(step - 1)}>Voltar</button>`}
        ${step < 2 && html`<button class="btn" onClick=${save}>Salvar</button>`}
        <button class="btn primary grow" onClick=${() => (step < 2 ? setStep(step + 1) : save())}>${step < 2 ? 'Continuar' : 'Salvar avaliação'}</button></div>`}>
      <div class="pw-steps">${STEPS.map((l, i) => html`<button class=${i === step ? 'on' : i < step ? 'done' : ''} onClick=${() => setStep(i)}><i></i><span>${l}</span></button>`)}</div>
      ${pages[step]()}
    <//>
  `;
}

// --- Relatório: o que mudou ----------------------------------------------------------------------

export function openReport(id, baseId) {
  openModal((close) => html`<${Report} id=${id} baseId=${baseId} close=${close} />`);
}

function Report({ id, baseId, close }) {
  const s = getState();
  const list = assessmentsAsc(s);
  const b = list.find((a) => a.id === id);
  const older = list.filter((a) => a.id !== id && a.date <= b.date);
  const [base, setBase] = useState(baseId ?? (older.filter((a) => diffDays(b.date, a.date) >= 10).pop() ?? older[older.length - 1])?.id);
  const a = older.find((x) => x.id === base);
  const cmp = useMemo(() => (a ? compareAssessments(s, a, b) : null), [base]);
  // cor por grupo: média da variação das medidas do músculo
  const change = (m) => {
    if (!cmp) return 'd-x';
    const rows = cmp.rows.filter((r) => MEASURES[r.key].muscles.includes(m));
    if (!rows.length) return 'd-x';
    const d = rows.reduce((x, r) => x + (MEASURES[r.key].less ? -r.delta : r.delta), 0) / rows.length;
    return d > EPS ? 'g-up' : d < -EPS ? 'g-down' : 'g-same';
  };
  const c = composition(b.kg, b.bf);
  return html`
    <${Sheet} title=${`Avaliação ${fmtDate(b.date)}`} full onClose=${close} footer=${html`<button class="btn primary block" onClick=${close}>Fechar</button>`}>
      ${!cmp && html`
        <div class="as-res"><div><small>Peso</small><b>${num(b.kg, 1)}</b><span>kg</span></div><div><small>Gordura</small><b>${b.bf != null ? `${num(b.bf, 1)}%` : '—'}</b><span>${b.bf != null ? bfClass(b.bf, s.profile.sex) : ''}</span></div><div><small>Massa magra</small><b>${c ? num(c.leanKg, 1) : '—'}</b><span>kg</span></div></div>
        <p>Este é o seu ponto de partida. Repita em 2 a 4 semanas, com o mesmo método, e aqui aparece o que mudou em cada grupo.</p>`}
      ${cmp && html`
        <${Field} label="Comparar com"><select class="input" value=${base} onChange=${(e) => setBase(e.target.value)}>${older.map((x) => html`<option value=${x.id}>${fmtDate(x.date, { year: true })} · ${num(x.kg, 1)} kg${x.bf != null ? ` · ${num(x.bf, 1)}%` : ''}</option>`)}</select><//>
        <p class="as-verdict">${cmp.verdict}</p>
        <div class="as-res">
          <div><small>Peso</small><b>${sgn(cmp.kg)}</b><span>kg em ${cmp.days} dias</span></div>
          <div><small>Massa magra</small><b class=${cmp.lean > 0.2 ? 'ok' : cmp.lean < -0.5 ? 'danger' : ''}>${cmp.lean == null ? '—' : sgn(cmp.lean)}</b><span>kg</span></div>
          <div><small>Gordura</small><b class=${cmp.fat < -0.2 ? 'ok' : cmp.fat > 0.4 ? 'danger' : ''}>${cmp.fat == null ? '—' : sgn(cmp.fat)}</b><span>kg${cmp.bf != null ? ` (${sgn(cmp.bf)} pp)` : ''}</span></div>
        </div>
        ${!cmp.sameMethod && cmp.bf != null && html`<p class="small muted">Os métodos são diferentes (${METHOD_LABEL[a.method]} e ${METHOD_LABEL[b.method]}), então a mudança na gordura é aproximada.</p>`}
        ${cmp.rows.length > 0 && html`
          <${BodyMap} cls=${change} legend=${[['g-up', 'Melhorou'], ['g-same', 'Igual'], ['g-down', 'Piorou'], ['d-x', 'Sem medida']]} />
          <div class="ph-meas">${cmp.rows.map((r) => {
            const good = ['neck', 'hip'].includes(r.key) || Math.abs(r.delta) <= EPS ? null : MEASURES[r.key].less ? r.delta < 0 : r.delta > 0;
            return html`<div key=${r.key}><span class="grow"><b>${MEASURES[r.key].label}</b></span><span class="mono small">${num(r.from, 1)} → ${num(r.to, 1)}</span><em class=${good == null ? '' : good ? 'ok' : 'danger'}>${sgn(r.delta)}</em></div>`;
          })}</div>`}`}
    <//>`;
}

// --- Lista ------------------------------------------------------------------------------------------

export function AssessmentList({ s }) {
  const list = assessmentsAsc(s).reverse();
  if (!list.length) return html`<${Empty} title="Nenhuma avaliação" text="Refaça a cada 2 a 4 semanas para acompanhar a composição corporal." action=${html`<button class="btn primary" onClick=${() => openAssessment()}>Nova avaliação</button>`} />`;
  const remove = async (a) => {
    if (!(await confirmDialog('Excluir esta avaliação e suas fotos?', { ok: 'Excluir' }))) return;
    for (const p of a.photos ?? []) await deletePhoto(p.id);
    update((st) => { st.assessments = st.assessments.filter((x) => x.id !== a.id); });
  };
  return html`
    <div class="list">
      ${list.map((a) => {
        const n = Object.keys(MEASURES).filter((k) => measureOf(a, k)).length;
        return html`
          <div class="li" key=${a.id}>
            <button class="grow as-row" onClick=${() => openReport(a.id)}>
              <span class="t">${fmtDate(a.date, { year: true })}</span>
              <span class="s mono">${num(a.kg, 1)} kg${a.bf != null ? ` · ${num(a.bf, 1)}% ${METHOD_LABEL[a.method] ?? ''}` : ''}</span>
              <span class="s">${n} medida${n === 1 ? '' : 's'}${a.photos?.length ? `, ${a.photos.length} foto${a.photos.length > 1 ? 's' : ''}` : ''}</span>
            </button>
            <button class="icon-btn" aria-label="Editar" onClick=${() => openAssessment(a)}><${Icon} name="edit" /></button>
            <button class="icon-btn" aria-label="Excluir" onClick=${() => remove(a)}><${Icon} name="trash" /></button>
          </div>`;
      })}
    </div>
  `;
}
