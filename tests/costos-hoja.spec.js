const { test, expect } = require('@playwright/test');
const path = require('path');
const { abrir } = require('./base');

// Fase 5 · Hoja de costos estilo Excel FONDO: sub-receta por porción, costo real de producción y libro de Excel
test.describe('Hoja de costos (Fase 5)', () => {
  test('la sub-receta de cada componente suma lo mismo que el costeo de la receta', async ({ page }) => {
    await abrir(page);
    const malos = await page.evaluate(() => {
      const out = [], G = S.bagGramajes || DEFAULT_BAG_GRAMAJES;
      activeBagKeys().forEach(b => (G[b] || []).forEach(c => {
        if (!PROD_TO_RECIPE[c.id] || !(c.g > 0)) return;
        const fil = subRecetaPorcion(c.id, c.g), suma = fil.reduce((s, f) => s + f.cost, 0), esperado = c.g * costPerGRecipe(c.id);
        if (!fil.length || Math.abs(suma - esperado) > 0.01) out.push(`${b}·${c.id}: ${suma.toFixed(2)} vs ${esperado.toFixed(2)}`);
      }));
      return out;
    });
    expect(malos).toEqual([]);
  });

  test('costo real de producción contra receta: promedio de las últimas producciones y aviso de más de 10 %', async ({ page }) => {
    await abrir(page);
    const r = await page.evaluate(() => {
      const kg = costPerGRecipe('salsavodka') * 1000;
      S.producciones = [
        { subreceta: 'salsavodka', fecha: '2026-11-30', kg: 2, costo: kg * 2 * 1.3 },
        { subreceta: 'salsavodka', fecha: '2026-11-20', kg: 2, costo: kg * 2 * 1.1 },
      ];
      _modo = 'admin'; openTab('costos'); setCostoBag('vodka');
      const x = costoRealProduccion('salsavodka');
      return { pct: x.pct, n: x.n, texto: document.getElementById('page-costos').innerText };
    });
    expect(r.n).toBe(2);
    expect(r.pct).toBeCloseTo(20, 5);
    expect(r.texto).toContain('Sub-recetas: costo real vs receta');
    expect(r.texto).toContain('Real +20% vs receta');
  });

  test('libro de Excel: resumen, una hoja por baguette con sus sub-recetas, sub-recetas e insumos', async ({ page }) => {
    await abrir(page);
    await page.waitForFunction(() => typeof XLSX !== 'undefined', null, { timeout: 15000 });
    const r = await page.evaluate(() => {
      const wb = hojasCostos(XLSX.utils.book_new());
      const filas = n => XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1 });
      const totales = activeBagKeys().map(k => { const f = filas(BAG_NAMES[k]).find(x => x[0] === 'COSTO TOTAL'); return { k, xls: f && f[6], app: Math.round(baguetteCost(k) * 100) / 100 }; });
      const vodka = filas(BAG_NAMES.vodka);
      return { hojas: wb.SheetNames, totales, subVodka: vodka.some(x => x[1] === '· ' + insName('crema_batir') || /^· /.test(x[1] || '')), resumen: filas('RESUMEN COSTOS').length, nombres: activeBagKeys().map(k => BAG_NAMES[k]) };
    });
    for (const n of ['RESUMEN COSTOS', 'SUB-RECETAS', 'INSUMOS', ...r.nombres]) expect(r.hojas).toContain(n);
    for (const t of r.totales) expect(t.xls, t.k).toBeCloseTo(t.app, 2);
    expect(r.subVodka).toBe(true);
    expect(r.resumen).toBe(r.nombres.length + 1);
  });

  test('pantalla de Costos con la sub-receta abierta, sin desbordarse', async ({ page }) => {
    const errores = await abrir(page);
    await page.evaluate(() => { _modo = 'admin'; openTab('costos'); setCostoBag('vodka'); });
    await page.waitForTimeout(400);
    const d = page.locator('#page-costos details.cc-det', { hasText: 'ver sub-receta' }).first();
    await d.locator('summary').click();
    await expect(d).toContainText('Total receta hoy');
    const desborda = await page.evaluate(() => {
      const pg = document.getElementById('page-costos');
      const dentro = e => { for (let p = e.parentElement; p && p !== pg; p = p.parentElement) { const o = getComputedStyle(p).overflowX; if (o === 'auto' || o === 'scroll' || o === 'hidden') return true; } return false; };
      return [...pg.querySelectorAll('*')].filter(e => e.offsetParent && e.getBoundingClientRect().right > innerWidth + 1 && !dentro(e)).length;
    });
    expect(desborda).toBe(0);
    await d.scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(__dirname, 'capturas', 'costos-sub-receta.png') });
    await page.evaluate(() => [...document.querySelectorAll('#page-costos .card-title')].find(e => /real vs receta/.test(e.textContent)).scrollIntoView());
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(__dirname, 'capturas', 'costos-real-vs-receta.png') });
    expect(errores).toEqual([]);
  });
});
