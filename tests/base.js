// Abre la app sin tocar la nube: se bloquea Supabase y se pone una base falsa en memoria.
// Así las pruebas usan los datos que vienen en el código (recetas, gramajes y precios de referencia).
async function abrir(page, usuario = 'Andres') {
  const errores = [];
  page.on('pageerror', e => errores.push(String(e)));
  await page.route(/supabase\.co/, r => r.abort());
  await page.goto('/index.html');
  await page.waitForFunction(() => typeof loginAs === 'function' && typeof renderCotiza === 'function');
  await page.evaluate((u) => {
    window.__filas = {};
    _sb = { from: (t) => { const b = {}; ['select', 'insert', 'delete', 'eq', 'order', 'limit', 'single', 'update'].forEach(m => b[m] = () => b);
        b.upsert = (r) => { (window.__filas[t] = window.__filas[t] || []).push(r); return b; };
        b.then = (res) => Promise.resolve({ data: [], error: null }).then(res); return b; },
      rpc: () => Promise.resolve({ error: null }), auth: { getSession: async () => ({ data: {} }) }, storage: {} };
    localStorage.clear(); loadS(); loginAs(u);
    const l = document.getElementById('loginScreen'); if (l) l.style.display = 'none';
  }, usuario);
  return errores;
}
module.exports = { abrir };
