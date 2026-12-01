const { test, expect } = require('@playwright/test');
const path = require('path');
const { abrir } = require('./base');

// Fase 2 · Horario, días y modos: salen de Configuración (config "oper"), no del código.
// Fechas de diciembre 2026: miércoles 2, viernes 4, domingo 6, lunes 7.
test.describe('Horario, días y modos (Fase 2)', () => {
  test('valores de inicio: servicio miércoles a domingo, de 2 pm a 10 pm más limpieza', async ({ page }) => {
    await abrir(page);
    const r = await page.evaluate(() => {
      const f = (d, h, m) => modoSugerido(new Date(2026, 11, d, h, m));
      return {
        dias: diasServ(), semana: semanaServTxt(),
        antes: f(2, 12, 50), unaHoraAntes: f(2, 13, 0), cierre: f(2, 22, 0), limpieza: f(2, 22, 45), despues: f(2, 22, 50), lunes: f(7, 15, 0),
        restaVie: diasServicioRestantes(new Date(2026, 11, 4)), restaDom: diasServicioRestantes(new Date(2026, 11, 6)), restaLun: diasServicioRestantes(new Date(2026, 11, 7)),
        hasta: hastaTxt(new Date(2026, 11, 4)), mes: diasServMes(),
      };
    });
    expect(r.dias).toEqual([3, 4, 5, 6, 0]);
    expect(r.semana).toBe('mié–dom');
    expect([r.antes, r.unaHoraAntes, r.cierre, r.limpieza, r.despues, r.lunes]).toEqual(['produccion', 'servicio', 'servicio', 'servicio', 'produccion', 'produccion']);
    expect([r.restaVie, r.restaDom, r.restaLun]).toEqual([3, 1, 5]);
    expect(r.hasta).toBe('el domingo');
    expect(r.mes).toBeCloseTo(5 * 52 / 12, 5);
  });

  test('con días de producción, "qué preparar" cubre hasta el siguiente día de producción', async ({ page }) => {
    await abrir(page);
    const r = await page.evaluate(() => {
      guardarOper(o => { o.dias[1].prod = true; o.dias[4].prod = true; o.dias[5].abre = '16:00'; });
      return {
        lunes: diasServicioRestantes(new Date(2026, 11, 7)), hastaLunes: hastaTxt(new Date(2026, 11, 7)),
        jueves: diasServicioRestantes(new Date(2026, 11, 3)),
        vie1430: modoSugerido(new Date(2026, 11, 4, 14, 30)), vie1510: modoSugerido(new Date(2026, 11, 4, 15, 10)),
      };
    });
    expect(r.lunes).toBe(1);                 // produce lunes: alcanza para el miércoles; el jueves vuelve a producir
    expect(r.hastaLunes).toContain('jueves');
    expect(r.jueves).toBe(4);                // produce jueves: jueves, viernes, sábado y domingo
    expect(r.vie1430).toBe('produccion');    // el viernes abre a las 4
    expect(r.vie1510).toBe('servicio');
  });

  test('las pantallas de cada modo se editan; Inicio y Configuración no se pueden quitar', async ({ page }) => {
    await abrir(page);
    const r = await page.evaluate(() => {
      operPantalla('servicio', 'costos'); operPantalla('servicio', 'dash'); operPantalla('admin', 'config'); operPantalla('produccion', 'hist');
      setModo('servicio');
      const visible = sel => { const e = document.querySelector(sel); return !!e && e.style.display !== 'none'; };
      return { serv: MODOS.servicio.tabs, bn: MODOS.servicio.bn, admin: MODOS.admin.tabs, prod: MODOS.produccion.tabs, costosEnMas: visible('.sheet-item[data-tab="costos"]'), costosAbajo: visible('.bn[data-tab="costos"]') };
    });
    expect(r.serv).toEqual(['check', 'dash', 'armado', 'ventas', 'costos']);
    expect(r.bn).toEqual(['check', 'dash', 'armado', 'ventas']);
    expect(r.admin).toContain('config');
    expect(r.prod).not.toContain('hist');
    expect(r.costosEnMas).toBe(true);
    expect(r.costosAbajo).toBe(false);
  });

  test('pantalla de Configuración: se guarda solo en la nube y los botones son grandes', async ({ page }) => {
    const errores = await abrir(page, 'Camila');   // lo pueden editar los tres socios
    await page.evaluate(() => { _modo = 'admin'; applyModo(); openTab('config'); });
    await page.waitForTimeout(300);
    await page.locator('.cfg-grp-h', { hasText: 'Operación' }).click();
    await page.waitForTimeout(400);
    await expect(page.locator('#operEditor')).toContainText('Pendiente');
    await page.locator('#operEditor .oper-dia').first().locator('button', { hasText: 'Producción' }).click();
    await page.waitForTimeout(1000);
    const r = await page.evaluate(() => ({
      subido: (window.__filas.fondo_config || []).filter(x => x.key === 'oper').pop(),
      chicos: [...document.querySelectorAll('#operEditor button, #operEditor input')].filter(e => e.offsetParent && e.getBoundingClientRect().height < 44).length,
      desborda: [...document.querySelectorAll('#operEditor *')].filter(e => e.offsetParent && e.getBoundingClientRect().right > innerWidth + 1).length,
    }));
    expect(r.subido.value.dias[1].prod).toBe(true);
    expect(r.subido.value.editado).toBe(true);
    expect(r.chicos).toBe(0);
    expect(r.desborda).toBe(0);
    await expect(page.locator('#operEditor')).not.toContainText('Pendiente');
    await page.locator('#operEditor').scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(__dirname, 'capturas', 'config-horario.png') });
    expect(errores).toEqual([]);
  });
});
