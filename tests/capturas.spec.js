const { test, expect } = require('@playwright/test');
const path = require('path');
const { abrir } = require('./base');

// Una captura por pantalla, a tamaño de celular (375 × 812). Quedan en tests/capturas/.
const PANTALLAS = ['dash', 'check', 'esc', 'armado', 'inv', 'insumos', 'compras', 'ventas', 'hist', 'costos', 'cotiza', 'config'];
const foto = (page, n) => page.screenshot({ path: path.join(__dirname, 'capturas', n + '.png') });

for (const t of PANTALLAS) {
  test(`pantalla ${t}: sin errores, sin desbordarse y con botones grandes`, async ({ page }) => {
    const errores = await abrir(page);
    await page.evaluate((t) => openTab(t), t);
    await page.waitForTimeout(700);
    const r = await page.evaluate((t) => {
      const pg = document.getElementById('page-' + t);
      const visibles = [...pg.querySelectorAll('*')].filter(e => e.offsetParent);
      const dentroDeScroll = e => { for (let p = e.parentElement; p && p !== pg; p = p.parentElement) { const o = getComputedStyle(p).overflowX; if (o === 'auto' || o === 'scroll' || o === 'hidden') return true; } return false; };
      return {
        activa: pg.classList.contains('on'), vacia: pg.innerText.trim().length < 20,
        desborda: visibles.filter(e => e.getBoundingClientRect().right > innerWidth + 1 && !dentroDeScroll(e)).map(e => (e.className || e.tagName) + '').slice(0, 5),
        chicos: visibles.filter(e => e.matches('button.btn,.pill,.fch,.cot-step button,.modal-close')).filter(e => e.getBoundingClientRect().height < 40).map(e => e.textContent.trim().slice(0, 20)).slice(0, 5),
      };
    }, t);
    await foto(page, t);
    expect(r.activa).toBe(true);
    expect(r.vacia, 'la pantalla no debe quedar en blanco').toBe(false);
    expect(r.desborda, 'nada se sale de la pantalla').toEqual([]);
    expect(r.chicos, 'botones de al menos 40 px de alto').toEqual([]);
    expect(errores).toEqual([]);
  });
}

test('paso a paso de una receta (col lombarda)', async ({ page }) => {
  const errores = await abrir(page);
  await page.evaluate(() => { openTab('esc'); pickRecipe('colmorada'); startGuide(); S.guide.step = 4; renderStep(); });
  await page.waitForTimeout(600);
  await foto(page, 'receta-paso-a-paso');
  const b = await page.evaluate(() => [...document.querySelectorAll('#guideOverlay .guide-footer .btn')].map(x => Math.round(x.getBoundingClientRect().height)));
  expect(Math.min(...b)).toBeGreaterThanOrEqual(56);
  expect(errores).toEqual([]);
});

test('cotización de mayoreo con vista previa', async ({ page }) => {
  const errores = await abrir(page);
  await page.evaluate(() => { openTab('cotiza'); const c = cot(); c.tipo = 'mayoreo'; c.cliente = 'Cliente de prueba'; c.evento = 'Comida de empresa'; c.fecha = '2026-12-05'; c.items = { entrecot: 20, vodka: 15, papas: 10 }; renderCotiza(); document.getElementById('cotDoc').scrollIntoView(); });
  await page.waitForTimeout(600);
  await foto(page, 'cotizacion-vista-previa');
  await expect(page.locator('#cotDoc')).toContainText('Anticipo (30 %)');
  await expect(page.locator('#cotDoc')).toContainText('Las salsas se entregan aparte');
  expect(errores).toEqual([]);
});
