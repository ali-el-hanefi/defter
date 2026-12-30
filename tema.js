'use strict';
/* Sayfa çizilmeden önce temayı uygular; eski WebView'larda da çalışır */
window.applyTheme = () => {
  let t = null;
  try { t = JSON.parse(localStorage.getItem('defter.theme')); } catch {}
  const dark = t ? t === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
  document.documentElement.classList.toggle('dark', dark);
  const m = document.querySelector('meta[name=theme-color]');
  if (m) m.content = dark ? '#191919' : '#ffffff';
};
applyTheme();
addEventListener('storage', e => { if (e.key === 'defter.theme') applyTheme(); });
(q => q.addEventListener ? q.addEventListener('change', applyTheme) : q.addListener(applyTheme))(matchMedia('(prefers-color-scheme: dark)'));
