// Hell oder dunkel. Läuft vor allem anderen, damit beim Öffnen nichts weiß aufblitzt.
(() => {
  const root = document.documentElement, night = matchMedia('(prefers-color-scheme: dark)');
  let choice = '';
  try { choice = localStorage.getItem('farbe') ?? ''; } catch { /* ohne Speicher bleibt es hell */ }
  const show = () => {
    const dark = choice === 'dunkel' || (choice === 'auto' && night.matches);
    root.dataset.farbe = dark ? 'dunkel' : 'hell';
    document.querySelector('meta[name=theme-color]').content = dark ? '#0f1c21' : '#edf3f5';
  };
  night.addEventListener?.('change', show);
  show();
  window.farbe = { get: () => choice, set: (value) => {
    choice = value;
    try { if (value) localStorage.setItem('farbe', value); else localStorage.removeItem('farbe'); } catch { /* gilt dann bis zum Schließen */ }
    show();
  } };
})();
