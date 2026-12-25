// Shell do app: roteamento por hash, barra superior, navegação e aviso de novo nível.
import { html, render, useEffect, useRef, useState } from './lib.js';
import { useStore, getState, epochOf, update } from './store.js';
import { cloudEnabled, useAuth, useRecovery } from './cloud.js';
import { AuthView, NewPasswordView, Splash } from './views/auth.js';
import { computeGame } from './game.js';
import { Icon, toast } from './ui.js';
import { Emblem } from './views/emblem.js';
import { dateKey } from './util.js';
import { go } from './nav.js';
import { Onboarding } from './views/onboarding.js';
import { TodayView } from './views/today.js';
import { TrainingView } from './views/training.js';
import { DietView } from './views/diet.js';
import { BodyView } from './views/body.js';
import { JourneyView, openLevelUp } from './views/journey.js';
import { SettingsView } from './views/settings.js';
import { SocialView } from './views/social.js';
import './social.js';

const TABS = [
  ['hoje', 'Início', 'home'],
  ['treino', 'Treino', 'train'],
  ['dieta', 'Dieta', 'diet'],
  ['corpo', 'Corpo', 'body'],
  ['jornada', 'Nível', 'trophy'],
  ['social', 'Social', 'users'],
];

function parseHash() {
  const [route, ...rest] = location.hash.replace(/^#\/?/, '').split('/');
  return { route: route || 'hoje', params: rest };
}

function useRoute() {
  const [r, set] = useState(parseHash());
  useEffect(() => {
    const on = () => {
      set(parseHash());
      window.scrollTo(0, 0);
    };
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  }, []);
  return r;
}

function useTheme(theme) {
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'auto') root.removeAttribute('data-theme');
    else root.setAttribute('data-theme', theme);
    const dark = theme === 'dark' || (theme === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#0d0d0d' : '#f1efe8');
  }, [theme]);
}

// Novo nível e novos troféus: cada um avisa uma única vez. O que já foi avisado fica salvo junto dos
// dados (density e trophies). Carregar o app ou receber dados da nuvem nunca avisa nem grava: só uma
// alteração feita aqui, senão um aparelho desatualizado sobrescreveria dados mais novos na nuvem.
function useProgressFeedback(s, game) {
  const prev = useRef(null);
  useEffect(() => {
    const p = prev.current;
    const on = game.achievements.filter((a) => a.unlocked).map((a) => a.id);
    const lv = game.level.level;
    prev.current = { level: lv, on, epoch: epochOf(s), at: s.updatedAt };
    if (!p || p.epoch !== epochOf(s) || p.at === s.updatedAt) return;
    const told = s.trophies ?? p.on;
    const fresh = on.filter((id) => !told.includes(id));
    const levelUp = lv > (s.density?.level ?? p.level);
    if (!s.trophies || fresh.length || lv > (s.density?.level ?? 0)) {
      update((st) => {
        st.trophies = [...new Set([...told, ...on])];
        if (lv > (st.density?.level ?? 0)) st.density = { level: lv, at: dateKey() };
      });
    }
    if (levelUp) openLevelUp(lv);
    game.achievements.filter((a) => fresh.includes(a.id)).slice(0, 2).forEach((a, i) => setTimeout(() => toast(`Troféu: ${a.name}`, 'xp'), 300 + i * 500));
  }, [game]);
}

function useOnline() {
  const [on, set] = useState(navigator.onLine);
  useEffect(() => {
    const a = () => set(true);
    const b = () => set(false);
    addEventListener('online', a);
    addEventListener('offline', b);
    return () => { removeEventListener('online', a); removeEventListener('offline', b); };
  }, []);
  return on;
}

function TopBar({ game }) {
  const lv = game.level;
  const online = useOnline();
  return html`
    <header class="topbar">
      <div class="topbar-in">
        <button class="brand" onClick=${() => go('hoje')} aria-label="Início">
          <span class="brand-mark">FQ</span><span class="hide-xs">FitQuest</span>
        </button>
        <div class="spacer"></div>
        ${!online && html`<span class="net-chip" title="Sem internet: tudo continua salvo no aparelho e sincroniza depois">OFFLINE</span>`}
        <button class="lvl-chip" onClick=${() => go('jornada')} aria-label=${`Nível ${lv.level}, ${lv.name}`}><${Emblem} level=${lv.level} size=${20} /><span class="lv">${lv.name}</span></button>
        <button class="icon-btn" onClick=${() => go('config')} aria-label="Configurações"><${Icon} name="gear" /></button>
      </div>
    </header>
  `;
}

function Nav({ route }) {
  return html`
    <nav class="nav" aria-label="Principal">
      <div class="nav-in">
        ${TABS.map(([key, label, icon]) => html`
          <button class=${route === key ? 'on' : ''} onClick=${() => go(key)} aria-current=${route === key ? 'page' : null}>
            <${Icon} name=${icon} /><span>${label}</span>
          </button>
        `)}
      </div>
    </nav>
  `;
}

function App() {
  const auth = useAuth();
  const recovery = useRecovery();
  const s = useStore();
  const { route, params } = useRoute();
  useTheme(s.settings.theme);
  const [today, setToday] = useState(dateKey());

  // Vira o dia automaticamente se o app ficar aberto.
  useEffect(() => {
    const t = setInterval(() => setToday(dateKey()), 60000);
    return () => clearInterval(t);
  }, []);

  const game = computeGame(s, today);
  useProgressFeedback(s, game);

  if (cloudEnabled && !auth.ready) return html`<${Splash} />`;
  if (cloudEnabled && !auth.user) return html`<${AuthView} />`;
  if (recovery) return html`<${NewPasswordView} />`;
  if (!s.profile) return html`<${Onboarding} />`;

  let view;
  switch (route) {
    case 'treino': view = html`<${TrainingView} s=${s} params=${params} today=${today} />`; break;
    case 'dieta': view = html`<${DietView} s=${s} params=${params} today=${today} />`; break;
    case 'corpo': view = html`<${BodyView} s=${s} params=${params} today=${today} />`; break;
    case 'jornada': view = html`<${JourneyView} s=${s} game=${game} today=${today} />`; break;
    case 'config': view = html`<${SettingsView} s=${s} />`; break;
    case 'social': view = html`<${SocialView} s=${s} />`; break;
    default: view = html`<${TodayView} s=${s} game=${game} today=${today} />`;
  }

  return html`
    <div class="shell">
      <${TopBar} game=${game} />
      <main class="main">${view}</main>
      <${Nav} route=${route} />
    </div>
  `;
}

render(html`<${App} />`, document.getElementById('app'));

// iPhone: "Agitar para Desfazer". O iOS só oferece desfazer quando o campo tem histórico
// de digitação; regravar o valor por código apaga esse histórico. Fazemos isso logo após
// cada pausa na digitação e ao sair do campo — assim nunca há o que desfazer e o aviso
// não aparece. Se o desfazer for acionado mesmo assim, ele é cancelado.
const TEXT_TYPES = ['text', 'search', 'email', 'password', 'tel', 'url', 'number', ''];
const isTextField = (el) => el && (el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && TEXT_TYPES.includes(el.type)));
function clearUndo(el) {
  if (!isTextField(el)) return;
  const v = el.value;
  let a = null, b = null;
  try { a = el.selectionStart; b = el.selectionEnd; } catch { /* type sem seleção */ }
  el.value = '';
  el.value = v;
  try { if (a != null && document.activeElement === el) el.setSelectionRange(a, b); } catch { /* ignore */ }
}
let undoTimer = 0;
document.addEventListener('input', (e) => {
  if (e.isComposing || !isTextField(e.target)) return;
  clearTimeout(undoTimer);
  const el = e.target;
  undoTimer = setTimeout(() => clearUndo(el), 350);
}, true);
document.addEventListener('compositionend', (e) => clearUndo(e.target), true);
document.addEventListener('focusout', (e) => clearUndo(e.target), true);
document.addEventListener('beforeinput', (e) => {
  if (e.inputType === 'historyUndo' || e.inputType === 'historyRedo') e.preventDefault();
}, true);

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  // Quando uma versão nova do app assume, recarrega uma vez para usá-la já.
  const hadController = !!navigator.serviceWorker.controller;
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || reloading) return;
    reloading = true;
    location.reload();
  });
  addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).then((reg) => {
      // app instalado no iPhone quase nunca "reinicia": verifica atualização ao voltar para ele
      document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && reg.update().catch(() => {}));
    }).catch(() => {});
  });
}

// Expor para depuração no console.
window.fitquest = { getState };
