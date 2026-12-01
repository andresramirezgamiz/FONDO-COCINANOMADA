const { test, expect } = require('@playwright/test');
const { abrir } = require('./base');

// Fase 5 · Cada venta guarda el costo de cada producto al venderla (supabase/015) y el tablero usa ese costo
test.describe('Costo guardado en cada venta', () => {
  test('el costo por producto se guarda al vender y suma el costo total de la venta', async ({ page }) => {
    await abrir(page);
    const r = await page.evaluate(() => {
      const items = { vodka: 2, entrecot: 1, papaspp: 1 }, d = costoDetalle(items);
      return { d, total: costoItems(items), suma: 2 * d.vodka + d.entrecot + d.papaspp, vodka: baguetteCost('vodka') };
    });
    expect(r.d.vodka).toBeCloseTo(r.vodka, 2);
    expect(r.suma).toBeCloseTo(r.total, 1);
  });

  test('el margen por baguette usa el costo guardado; las ventas viejas cuentan como estimadas', async ({ page }) => {
    await abrir(page);
    const r = await page.evaluate(() => {
      const hoy = new Date(); hoy.setHours(20, 0, 0, 0);
      const p = getSalePrice('vodka', 'base');
      S.ventas = [
        { plat: 'base', items: { vodka: 2 }, bruto: 2 * p, comision: 0, costo: 100, ts: hoy.getTime(), orden: '', costoDet: { vodka: 50 } },   // costo guardado
        { plat: 'base', items: { vodka: 1 }, bruto: p, comision: 0, costo: 0, ts: hoy.getTime() - 60000, orden: '' },                      // anterior a 015
      ];
      _modo = 'admin'; openTab('dash'); renderDashSales();
      const R_ = dvRange(), recs = S.ventas.map(dvRec).filter(x => x && x.ts >= R_.start && x.ts <= R_.end);
      return { B: dvMargenBag(recs).vodka, hoyCosto: baguetteCost('vodka'), texto: document.getElementById('dashVentas').innerText };
    });
    expect(r.B.q).toBe(3);
    expect(r.B.costo).toBeCloseTo(2 * 50 + r.hoyCosto, 2);
    expect(r.B.est).toBe(1);
    expect(r.texto).toContain('1 de 3 piezas son de ventas anteriores');
  });

  test('sin supabase/015 la venta se guarda igual; un folio repetido no se vuelve a subir sin folio', async ({ page }) => {
    await abrir(page);
    const r = await page.evaluate(async () => {
      const llamadas = [];
      const nube = (fallo) => ({ from: () => ({ insert: (f) => { llamadas.push({ ...f }); return Promise.resolve({ error: fallo(f) }); } }) });
      const venta = () => ({ plat: 'uber', items: { vodka: 1 }, bolsas: 0, orden: 'A1', costoDet: { vodka: 70 }, bruto: 260, comision: 65, neto: 195, costo: 70, utilidad: 125, user: 'Andres', ts: Date.now() });
      const v1 = venta();
      await insertVenta(nube(f => 'costo_detalle' in f ? { message: "Could not find the 'costo_detalle' column of 'fondo_ventas'" } : null), v1);
      const sin015 = { n: llamadas.length, sin015: v1.sin015, orden: llamadas[1].orden, detalle: 'costo_detalle' in llamadas[1] };
      llamadas.length = 0;
      let lanzo = false;
      try { await insertVenta(nube(() => ({ code: '23505', message: 'duplicate key value violates unique constraint "fondo_ventas_plat_orden_uq"' })), venta()); } catch (e) { lanzo = e.code === '23505'; }
      return { sin015, dup: { n: llamadas.length, lanzo }, conDetalle: (() => { const v = venta(); return v.costoDet.vodka; })() };
    });
    expect(r.sin015).toEqual({ n: 2, sin015: true, orden: 'A1', detalle: false });
    expect(r.dup).toEqual({ n: 1, lanzo: true });
  });
});
