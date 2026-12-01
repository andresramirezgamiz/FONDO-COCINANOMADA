const { test, expect } = require('@playwright/test');
const path = require('path');
const { abrir } = require('./base');

test.describe('Bolsas numeradas de producto final', () => {
  test('entrada: bolsas completas + una incompleta, numeradas y sumadas al stock', async ({ page }) => {
    const errores = await abrir(page);
    await page.evaluate(() => { openTab('inv'); openEntrada('vacio'); });
    // 3 bolsas completas de 500 g + una incompleta de 320 g
    await page.locator('#mEntBags .bol-step button').nth(1).click();
    await page.locator('#mEntBags .bol-step button').nth(1).click();
    await page.fill('#mEntBags_inc', '320');
    await expect(page.locator('#mEntBags_res')).toContainText('las bolsas 1 a 4');
    await expect(page.locator('#mEntBags_res')).toContainText('1,820');
    await page.screenshot({ path: path.join(__dirname, 'capturas', 'bolsas-entrada.png') });
    await page.evaluate(() => confirmEntrada());
    await page.waitForTimeout(900);
    const r = await page.evaluate(() => ({ stock: S.inv.vacio, bolsas: bolsasDe('vacio').map(b => [b.n, b.g, !!b.inc]), nube: (window.__filas.fondo_config || []).filter(x => x.key === 'bolsas').length }));
    expect(r.stock).toBe(1820);
    expect(r.bolsas).toEqual([[1, 500, false], [2, 500, false], [3, 500, false], [4, 320, true]]);
    expect(r.nube).toBeGreaterThan(0);        // se comparte con los otros socios
    expect(errores).toEqual([]);
  });

  test('tocar una bolsa la marca abierta sin mover los gramos; "Se acabó" la quita', async ({ page }) => {
    const errores = await abrir(page);
    await page.evaluate(() => { S.inv.vacio = 1820; bolsasAgregar('vacio', [500, 500, 500, 320], 'Andres'); openTab('inv'); renderInv(); });
    const tarjeta = page.locator('.inv-card', { hasText: 'Vacío' }).first();
    await expect(tarjeta).toContainText('4 cerradas');
    await expect(tarjeta).toContainText('Toca usar la 4');        // la incompleta va primero
    await tarjeta.locator('.bol').nth(3).click();
    await expect(page.locator('.inv-card', { hasText: 'Vacío' }).first()).toContainText('3 cerradas · 1 abierta');
    expect(await page.evaluate(() => S.inv.vacio)).toBe(1820);     // marcar no cambia el stock
    await page.evaluate(() => { const c = [...document.querySelectorAll('.inv-card')].find(e => /Vacío/.test(e.textContent)); document.querySelector('.main').scrollTo({ top: c.offsetTop - 130 }); });
    await page.waitForTimeout(3000);          // deja que termine la animación y se vaya el aviso
    await page.screenshot({ path: path.join(__dirname, 'capturas', 'bolsas-producto.png') });
    await page.locator('.inv-card', { hasText: 'Vacío' }).first().getByText('Se acabó').click();
    const r = await page.evaluate(() => ({ nums: bolsasDe('vacio').map(b => b.n), stock: S.inv.vacio, sig: bolsaSigNum('vacio') }));
    expect(r.nums).toEqual([1, 2, 3]);
    expect(r.stock).toBe(1820);
    expect(r.sig).toBe(4);                    // mientras queden bolsas, la cuenta sigue
    expect(errores).toEqual([]);
  });

  test('cuando ya no queda ninguna bolsa, la numeración vuelve a empezar en 1', async ({ page }) => {
    await abrir(page);
    const r = await page.evaluate(() => { bolsasAgregar('pollo', [500], 'Andres'); bolsaTerminar('pollo', 1); return { sig: bolsaSigNum('pollo'), nuevas: bolsasAgregar('pollo', [500, 500], 'Andres').map(b => b.n) }; });
    expect(r.sig).toBe(1);
    expect(r.nuevas).toEqual([1, 2]);
  });

  test('receta terminada: propone las bolsas según lo que debe rendir', async ({ page }) => {
    const errores = await abrir(page);
    await page.evaluate(() => { openTab('esc'); pickRecipe('colmorada'); openFinishModal(); });
    await page.waitForTimeout(300);
    // col lombarda rinde 3,700 g y la bolsa es de 500 g → 7 completas (los 200 g que sobran se capturan como incompleta)
    await expect(page.locator('#mRegBags_n')).toHaveText('7');
    await expect(page.locator('#mRegBags_res')).toContainText('3,500');
    const alto = await page.evaluate(() => Math.min(...[...document.querySelectorAll('#mRegBags .bol-step button')].map(b => b.getBoundingClientRect().height)));
    expect(alto).toBeGreaterThanOrEqual(56);
    expect(errores).toEqual([]);
  });
});
