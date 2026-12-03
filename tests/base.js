// Abre la app sin tocar la nube: se bloquea Supabase y se pone una base falsa en memoria.
// Así las pruebas usan los datos que vienen en el código (recetas, gramajes y precios de referencia).
// El recetario ya no viene en index.html (es público): las pruebas lo toman de supabase/recetario_base.json,
// que solo existe en la computadora de Andres (no se sube a GitHub). Se pone en el celular como si ya lo hubiera bajado.
const fs = require('fs'), path = require('path');
const RECETARIO_LOCAL = path.join(__dirname, '..', 'supabase', 'recetario_base.json');
function recetarioLocal() {
  if (!fs.existsSync(RECETARIO_LOCAL)) throw new Error('Falta supabase/recetario_base.json (el recetario; no está en GitHub).');
  return fs.readFileSync(RECETARIO_LOCAL, 'utf8');
}
async function abrir(page, usuario = 'Andres', { sinRecetario = false } = {}) {
  const errores = [];
  page.on('pageerror', e => errores.push(String(e)));
  await page.route(/supabase\.co/, r => r.abort());
  if (!sinRecetario) await page.addInitScript(t => { if (!sessionStorage.getItem('sin_rec')) localStorage.setItem('fondo_recetario', t); }, recetarioLocal());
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
module.exports = { abrir, recetarioLocal };
