const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const { abrir, recetarioLocal } = require('./base');

// El recetario ya no viene en index.html (público en GitHub): vive en Supabase (fondo_recetario, supabase/018)
// y se guarda en el celular del socio al entrar.
const PAGINAS = ['dash', 'esc', 'armado', 'inv', 'insumos', 'compras', 'ventas', 'hist', 'check', 'costos', 'cotiza', 'config'];

test.describe('Recetario fuera del código', () => {
  test('index.html ya no trae pasos, ingredientes ni gramajes', async () => {
    const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
    const { datos } = JSON.parse(recetarioLocal());
    const textos = [];
    Object.values(datos.R).forEach(r => { r.steps.forEach(p => { if ((p.x || '').length > 30) textos.push(p.x); }); r.ing.forEach(i => { if ((i.n || '').length > 25) textos.push(i.n); }); });
    Object.values(datos.ASSEMBLY).forEach(L => L.forEach(p => { if ((p.note || '').length > 30) textos.push(p.note); }));
    expect(textos.length).toBeGreaterThan(100);
    expect(textos.filter(t => html.includes(t))).toEqual([]);
    expect(html).not.toMatch(/\{id:'mostaza_dijon',ratio:/);
    expect(html).not.toMatch(/DEFAULT_BAG_GRAMAJES = \{\s*dip:/);
  });

  test('sin recetario en el celular: la app abre sin errores en todas las pantallas y avisa', async ({ page }) => {
    const errores = await abrir(page, 'Andres', { sinRecetario: true });
    await page.waitForTimeout(1200);
    const r = await page.evaluate(async (pags) => {
      const aviso = document.getElementById('toast') ? document.getElementById('toast').textContent : '';
      _modo = 'admin'; applyModo();
      for (const p of pags) { try { openTab(p); } catch (e) { throw new Error(p + ': ' + e.message); } await new Promise(r => setTimeout(r, 80)); }
      return { aviso, recetas: Object.keys(R).length };
    }, PAGINAS);
    expect(r.recetas).toBe(0);
    expect(r.aviso).toContain('Sin recetario');
    expect(errores).toEqual([]);
  });

  test('con recetario: las pantallas abren sin errores', async ({ page }) => {
    const errores = await abrir(page);
    await page.evaluate(async (pags) => { _modo = 'admin'; applyModo(); for (const p of pags) { openTab(p); await new Promise(r => setTimeout(r, 80)); } }, PAGINAS);
    expect(await page.evaluate(() => Object.keys(R).length)).toBe(28);
    expect(errores).toEqual([]);
  });

  test('bajar el recetario: igual, nuevo o sin conexión; al cerrar sesión se borra del celular', async ({ page }) => {
    await abrir(page);
    const r = await page.evaluate(async () => {
      const resp = (version, datos, error = null) => { _sb.from = () => ({ select: () => ({ eq: async () => (error ? { data: null, error } : { data: [{ version, datos }], error: null }) }) }); };
      resp(RECETARIO.version, null); const igual = await revisarRecetario();
      resp('v2', { R: { x: { name: 'X', ing: [], steps: [] } } }); const nuevo = await revisarRecetario();
      const guardado = JSON.parse(localStorage.getItem('fondo_recetario')).version;
      resp('v3', { sinR: 1 }); const malo = await revisarRecetario();
      resp(null, null, { message: 'relation "fondo_recetario" does not exist' }); const sin = await revisarRecetario();
      _sb.auth.signOut = async () => {}; borrarRecetarioLocal();
      return { igual, nuevo, guardado, malo, sin, borrado: localStorage.getItem('fondo_recetario') };
    });
    expect(r).toEqual({ igual: 'igual', nuevo: 'nuevo', guardado: 'v2', malo: 'sin', sin: 'sin', borrado: null });
  });
});
