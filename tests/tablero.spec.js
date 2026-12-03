const { test, expect } = require('@playwright/test');
const path = require('path');
const { abrir } = require('./base');

// Ventas de ejemplo: fechas relativas a hoy para que caigan en "7 días"
async function sembrar(page) {
  await page.evaluate(() => {
    const dia = (n, h) => { const d = new Date(); d.setDate(d.getDate() - n); d.setHours(h, 15, 0, 0); return d.getTime(); };
    const venta = (plat, items, bruto, comPct, n, h) => ({ plat, items, bruto, comision: bruto * comPct, neto: bruto * (1 - comPct), costo: 0, utilidad: 0, ts: dia(n, h), orden: plat + n + h, user: 'Andres' });
    S.ventas = [
      venta('uber', { entrecot: 1 }, getSalePrice('entrecot', 'uber'), 0.28, 0, 20),   // Uber cobra 28 %, configurado 25 %
      venta('uber', { vodka: 2 }, 2 * getSalePrice('vodka', 'uber'), 0.28, 1, 21),
      venta('rappi', { vodka: 1, entrecot: 1 }, getSalePrice('vodka', 'rappi') + getSalePrice('entrecot', 'rappi'), 0.30, 2, 15),
      venta('base', { entrecot: 2 }, 2 * getSalePrice('entrecot', 'base'), 0, 3, 19),
    ];
    _modo = 'admin'; openTab('dash'); renderDashSales();
  });
  await page.waitForTimeout(500);
}

test.describe('Tablero de ventas', () => {
  test('margen real por baguette: ingreso, comisión real y costo cuadran', async ({ page }) => {
    await abrir(page);
    await sembrar(page);
    const r = await page.evaluate(() => {
      const R_ = dvRange(), recs = S.ventas.map(dvRec).filter(x => x && x.ts >= R_.start && x.ts <= R_.end);
      return { B: dvMargenBag(recs), costoE: baguetteCost('entrecot'), pU: getSalePrice('entrecot', 'uber'), pR: getSalePrice('entrecot', 'rappi'), pB: getSalePrice('entrecot', 'base') };
    });
    const e = r.B.entrecot;
    expect(e.q).toBe(4);
    expect(e.ing).toBeCloseTo(r.pU + r.pR + 2 * r.pB, 2);
    expect(e.com).toBeCloseTo(r.pU * 0.28 + r.pR * 0.30, 2);      // comisión de cada pedido, no la configurada
    expect(e.costo).toBeCloseTo(4 * r.costoE, 2);
    expect(r.B.vodka.q).toBe(3);
  });

  test('muestra día de la semana, margen por baguette, comisión real, mermas y stock bajo', async ({ page }) => {
    const errores = await abrir(page);
    await sembrar(page);
    const t = page.locator('#dashVentas');
    await expect(t).toContainText('Por día de la semana');
    await expect(t).toContainText('Margen real por baguette');
    await expect(t).toContainText('comisión real 28.0% · configurada 25%');
    await expect(t).toContainText('Mermas del periodo');
    await expect(t).toContainText('Stock bajo');
    const desborda = await page.evaluate(() => [...document.querySelectorAll('#dashVentas *')].filter(e => e.offsetParent && e.getBoundingClientRect().right > innerWidth + 1 && !e.closest('[style*="overflow-x"],.frow,.dv-t')).length);
    expect(desborda).toBe(0);
    await page.evaluate(() => [...document.querySelectorAll('#dashVentas .ch-t')].find(e => /semana/.test(e.textContent)).scrollIntoView());
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(__dirname, 'capturas', 'tablero-ventas.png') });
    expect(errores).toEqual([]);
  });

  test('Didi ya no está: ni en el importador, ni en los canales, ni en la lista guardada', async ({ page }) => {
    await abrir(page);
    const r = await page.evaluate(() => {
      const antes = { importa: Object.keys(IMPORT_DEF).join(','), canales: getPlatforms().map(p => p.k).join(',') };
      S.platforms = [{ k: 'base', n: 'Directo', comm: 0, fixed: true }, { k: 'rappi', n: 'Rappi', comm: 0.3 }, { k: 'didi', n: 'Didi Food', comm: 0.3 }];
      S.commissions = { base: 0, rappi: 0.3, didi: 0.3 };
      saveS(); loadS();
      return { ...antes, guardado: S.platforms.map(p => p.k).join(','), comision: 'didi' in S.commissions, papas: document.body.innerHTML.includes('Papas Fondo (Didi)') };
    });
    expect(r).toEqual({ importa: 'uber,rappi', canales: 'base,rappi,uber', guardado: 'base,rappi', comision: false, papas: false });
  });
});
