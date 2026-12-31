// Dragging cards with a mouse, a finger or a pen. Mouse: press and move. Finger: hold for a moment first, so swiping still scrolls.
const HOLD_MS = 240; const SLOP = 8; const EDGE = 56;

export function dragCards(root, scroller, { labelFor, onDrop }) {
  let d = null;
  const targetAt = (x, y) => document.elementFromPoint(x, y)?.closest('[data-drop]') ?? null;
  const mark = (el) => { if (d.over === el) return; d.over?.classList.remove('drop-here'); d.over = el; el?.classList.add('drop-here'); d.tip.textContent = el && el.dataset.drop !== d.from ? `Move to ${el.dataset.drop}` : labelFor(d.from); };
  const place = () => { d.ghost.style.transform = `translate(${d.x - d.dx}px, ${d.y - d.dy}px) ${d.touch ? 'scale(.75)' : 'rotate(1.5deg)'}`; mark(targetAt(d.x, d.y)); };

  function lift() {
    const box = d.card.getBoundingClientRect();
    d.on = true; d.dx = d.x0 - box.left; d.dy = d.y0 - box.top; d.from = d.card.closest('[data-drop]').dataset.drop;
    d.ghost = d.card.cloneNode(true);
    d.ghost.classList.add('ghost'); d.ghost.setAttribute('aria-hidden', 'true'); d.ghost.inert = true;
    d.ghost.querySelectorAll('select').forEach((s) => { s.value = d.from; });
    d.ghost.style.width = `${box.width}px`;
    d.ghost.style.transformOrigin = `${d.dx}px ${d.dy}px`; // stays under the finger, small enough to see the stages behind it
    d.tip = document.createElement('span'); d.tip.className = 'ghost-tip'; d.ghost.append(d.tip);
    document.body.append(d.ghost); document.body.classList.add('dragging'); d.card.classList.add('lifted');
    window.getSelection()?.removeAllRanges();
    if (d.touch) navigator.vibrate?.(12);
    place(); d.frame = requestAnimationFrame(edge);
  }
  function edge() { // near the left or right edge the board moves along under the card
    if (!d?.on) return;
    const box = scroller.getBoundingClientRect();
    const inside = d.y > box.top && d.y < box.bottom;
    const push = !inside ? 0 : d.x < box.left + EDGE ? -1 : d.x > box.right - EDGE ? 1 : 0;
    if (push) { const depth = push < 0 ? box.left + EDGE - d.x : d.x - box.right + EDGE; scroller.scrollLeft += push * Math.min(16, 4 + depth / 5); mark(targetAt(d.x, d.y)); }
    d.frame = requestAnimationFrame(edge);
  }
  function end(drop) {
    if (!d) return;
    const was = d; d = null;
    clearTimeout(was.timer); cancelAnimationFrame(was.frame);
    window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', cancel); window.removeEventListener('keydown', key, true); window.removeEventListener('blur', cancel);
    if (!was.on) return;
    was.ghost.remove(); was.card.classList.remove('lifted'); was.over?.classList.remove('drop-here'); document.body.classList.remove('dragging');
    const swallow = (e) => { e.preventDefault(); e.stopPropagation(); }; // the release must not also open the listing
    window.addEventListener('click', swallow, { capture: true, once: true }); setTimeout(() => window.removeEventListener('click', swallow, true), 60);
    if (drop && was.over) onDrop(was.card.dataset.id, was.over.dataset.drop);
  }
  const cancel = () => end(false);
  const key = (e) => { if (e.key === 'Escape' && d?.on) { e.preventDefault(); e.stopPropagation(); cancel(); } };
  function move(e) {
    if (e.pointerId !== d.id) return;
    d.x = e.clientX; d.y = e.clientY;
    if (d.on) { place(); return; }
    if (Math.hypot(d.x - d.x0, d.y - d.y0) < SLOP) return;
    if (d.touch) cancel(); else lift(); // a finger that moves early is scrolling
  }
  const up = (e) => { if (e.pointerId === d.id) end(true); };

  root.addEventListener('pointerdown', (e) => {
    if (d || e.button !== 0 || !e.isPrimary) return;
    const card = e.target.closest('.kcard');
    if (!card || e.target.closest('button, select')) return;
    d = { card, id: e.pointerId, touch: e.pointerType !== 'mouse', x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, on: false, over: null };
    if (d.touch) d.timer = setTimeout(lift, HOLD_MS);
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', cancel); window.addEventListener('keydown', key, true); window.addEventListener('blur', cancel);
  });
  // Without these two, the phone would scroll the page or open its own link menu during a drag.
  root.addEventListener('touchmove', (e) => { if (d?.on && e.cancelable) e.preventDefault(); }, { passive: false });
  root.addEventListener('contextmenu', (e) => { if (d?.touch) e.preventDefault(); });
  root.addEventListener('dragstart', (e) => e.preventDefault());
}
