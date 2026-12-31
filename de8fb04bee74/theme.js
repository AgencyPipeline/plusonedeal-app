// Dark or light, before anything is drawn. A plain script, so the page never flashes in the wrong one.
// The choice is kept with the person's account; this browser remembers it only to be right from the first moment.
(() => {
  const system = matchMedia('(prefers-color-scheme: dark)');
  const read = () => { try { return localStorage.getItem('theme') ?? 'system'; } catch { return 'system'; } };
  let choice = read();
  const isDark = () => (choice === 'system' ? system.matches : choice === 'dark');
  const paint = () => {
    document.documentElement.dataset.theme = isDark() ? 'dark' : 'light';
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', isDark() ? '#0C0E17' : '#F1F4FB');
    window.dispatchEvent(new Event('theme'));
  };
  window.theme = {
    picked: false,
    get choice() { return choice; },
    get dark() { return isDark(); },
    set(next) { choice = ['light', 'dark'].includes(next) ? next : 'system'; try { localStorage.setItem('theme', choice); } catch { /* private window */ } paint(); },
  };
  system.addEventListener('change', () => { if (choice === 'system') paint(); });
  paint();
})();
