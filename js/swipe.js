// Arrastar uma linha da tabela para o lado: esquerda e direita disparam ações diferentes.
// Só o movimento horizontal é nosso (touch-action: pan-y no CSS); o vertical continua rolando a
// página e chega aqui como pointercancel.
import { html, useRef } from './lib.js';

const START = 10; // px até decidir que é um arraste, e não um toque
const EDGE = 20; // borda da tela: gesto de voltar do iPhone
const threshold = (w) => Math.min(96, w * 0.26);

export function SwipeRows({ left, right, onLeft, onRight, children }) {
  const box = useRef(null);
  const drag = useRef(null);

  const paint = (d, dx) => {
    d.dx = dx;
    d.row.style.setProperty('--dx', `${dx}px`);
    const hint = box.current?.querySelector(dx < 0 ? '.sw-l' : '.sw-r');
    box.current?.querySelectorAll('.sw-hint').forEach((h) => { if (h !== hint || !dx) h.style.width = '0'; });
    if (!hint || !dx) return;
    hint.style.top = `${d.top}px`;
    hint.style.height = `${d.height}px`;
    hint.style.width = `${Math.abs(dx)}px`;
    hint.classList.toggle('armed', Math.abs(dx) >= d.limit);
  };

  const reset = (d) => {
    paint(d, 0);
    d.row.style.removeProperty('--dx');
    d.row.classList.remove('swiping');
  };

  const down = (e) => {
    if (drag.current || e.pointerType === 'mouse' || !e.isPrimary) return;
    if (e.clientX < EDGE || e.clientX > innerWidth - EDGE) return;
    const row = e.target.closest?.('tr[data-row]');
    if (!row) return;
    drag.current = { id: e.pointerId, row, x: e.clientX, y: e.clientY, on: false, dx: 0 };
  };

  const move = (e) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId || d.done) return;
    const dx = e.clientX - d.x;
    if (!d.on) {
      const dy = Math.abs(e.clientY - d.y);
      if (dy > START && dy >= Math.abs(dx)) { drag.current = null; return; }
      if (Math.abs(dx) < START || Math.abs(dx) <= dy) return;
      const a = box.current.getBoundingClientRect();
      const b = d.row.getBoundingClientRect();
      Object.assign(d, { on: true, top: b.top - a.top, height: b.height, limit: threshold(a.width) });
      document.activeElement?.blur?.();
      d.row.classList.add('swiping');
      box.current.setPointerCapture?.(e.pointerId);
    }
    // passa do ponto com resistência
    const over = Math.max(0, Math.abs(dx) - d.limit);
    paint(d, Math.sign(dx) * (Math.min(Math.abs(dx), d.limit) + over * 0.35));
  };

  const end = (e, cancelled) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId || d.done) return;
    if (!d.on) { drag.current = null; return; }
    d.done = true;
    const fire = !cancelled && Math.abs(d.dx) >= d.limit;
    const toLeft = d.dx < 0;
    const j = Number(d.row.dataset.row);
    d.row.classList.remove('swiping'); // volta a ter transição
    paint(d, fire && toLeft ? -box.current.offsetWidth : 0);
    setTimeout(() => {
      d.row.classList.add('swiping'); // a linha é reaproveitada: zera sem animar
      reset(d);
      drag.current = null;
      if (fire) (toLeft ? onLeft : onRight)(j);
    }, 160);
  };

  // o toque que terminou um arraste não pode virar clique no botão da linha
  const click = (e) => {
    if (!drag.current?.on) return;
    e.preventDefault();
    e.stopPropagation();
  };

  return html`
    <div class="sw" ref=${box} onPointerDown=${down} onPointerMove=${move} onPointerUp=${(e) => end(e, false)} onPointerCancel=${(e) => end(e, true)} onClickCapture=${click}>
      <div class="sw-hint sw-l" aria-hidden="true"><span>${left}</span></div>
      <div class="sw-hint sw-r" aria-hidden="true"><span>${right}</span></div>
      ${children}
    </div>
  `;
}
