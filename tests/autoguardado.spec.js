const { test, expect } = require('@playwright/test');
const { abrir } = require('./base');

const escribir = (page, id, valor) => page.evaluate(([id, valor]) => { const el = document.getElementById(id); el.value = valor; el.dispatchEvent(new Event('input', { bubbles: true })); }, [id, valor]);

test.describe('Guardado automático (sin botones "Guardar")', () => {
  test('no queda ningún botón que diga Guardar', async ({ page }) => {
    await abrir(page);
    const botones = await page.evaluate(() => {
      ['check', 'dash', 'esc', 'armado', 'inv', 'insumos', 'compras', 'ventas', 'hist', 'costos', 'cotiza', 'config'].forEach(t => openTab(t));
      return [...document.querySelectorAll('button')].map(b => b.textContent.trim()).filter(t => /^\W*guardar/i.test(t));
    });
    expect(botones).toEqual([]);
  });

  test('niveles de alerta: se guardan al dejar de escribir y avisan', async ({ page }) => {
    await abrir(page);
    await page.evaluate(() => openTab('config'));
    await escribir(page, 'cfgCritico', '777');
    expect(await page.evaluate(() => S.levels.critico)).not.toBe(777);   // todavía no: espera a que dejes de escribir
    await page.waitForTimeout(1000);
    expect(await page.evaluate(() => S.levels.critico)).toBe(777);
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('fondo_v3')).levels.critico)).toBe(777);
    await expect(page.locator('#toast')).toContainText('Guardado');
  });

  test('precio manual: se guarda solo y no se vuelve a subir si no cambió', async ({ page }) => {
    await abrir(page);
    await page.evaluate(() => { _modo = 'produccion'; openTab('costos'); });
    await page.waitForTimeout(400);
    const id = await page.evaluate(() => document.querySelector('input[id^="pm_"]').id);
    await escribir(page, id, '123.45');
    await page.waitForTimeout(1400);
    // (las migraciones de precios también escriben en esta tabla al abrir: solo interesa el renglón editado)
    const filas = await page.evaluate((k) => (window.__filas.fondo_precios_manual || []).filter(r => r.insumo_id === k && r.precio === 123.45).length, id.replace('pm_', ''));
    expect(filas).toBe(1);
    await expect(page.locator('#toast')).toContainText('Guardado');
  });

  test('cotizador: lo escrito sobrevive a recargar la app', async ({ page }) => {
    await abrir(page);
    await page.evaluate(() => { openTab('cotiza'); cotSet('cliente', 'Cliente de prueba'); cotQty('entrecot', 3); });
    await page.waitForTimeout(700);
    const guardado = await page.evaluate(() => JSON.parse(localStorage.getItem('fondo_cotiza')));
    expect(guardado.cliente).toBe('Cliente de prueba');
    expect(guardado.items.entrecot).toBe(3);
  });
});
