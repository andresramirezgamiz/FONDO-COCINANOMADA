const { test, expect } = require('@playwright/test');
const path = require('path');
const { abrir } = require('./base');

test.describe('Checklists de turno', () => {
  test('hay tres fases: Abre, Durante y Cierre, cada una con puntos', async ({ page }) => {
    await abrir(page);
    const f = await page.evaluate(() => Object.keys(CHK_FASES).map(k => [k, chkItems(k).length]));
    expect(f.map(x => x[0])).toEqual(['abre', 'durante', 'cierre']);
    for (const [k, n] of f) expect(n, k).toBeGreaterThan(3);
    // las claves de Durante no chocan con las de otras fases
    const repetidas = await page.evaluate(() => { const a = new Set([...CHK_FASES.abre.items, ...CHK_FASES.cierre.items].map(i => i.k)); return CHK_FASES.durante.items.filter(i => a.has(i.k)).length; });
    expect(repetidas).toBe(0);
  });

  test('la fase Durante se puede abrir y marcar', async ({ page }) => {
    const errores = await abrir(page);
    await page.evaluate(() => { openTab('check'); chkFaseSet('durante'); });
    await page.waitForTimeout(400);
    await expect(page.locator('#checkRoot')).toContainText('Durante el servicio');
    await expect(page.locator('#checkRoot')).toContainText('Salsas aparte');
    await page.screenshot({ path: path.join(__dirname, 'capturas', 'checklist-durante.png') });
    expect(errores).toEqual([]);
  });

  test('el tablero muestra quién firmó cada fase, el avance y las incidencias', async ({ page }) => {
    const errores = await abrir(page);
    await page.evaluate(() => {
      const hoy = chkHoy(), h = (hh) => { const d = new Date(); d.setHours(hh, 5, 0, 0); return d.toISOString(); };
      _chkFirmas = [{ fecha: hoy, fase: 'abre', usuario: 'Daniel', hora: h(13) }];
      _chkRows = [...chkItems('abre').map(i => ({ fase: 'abre', item: i.k, estado: 'hecho', usuario: 'Daniel', hora: h(13) })),
        { fase: 'durante', item: 'd_manos', estado: 'hecho', usuario: 'Camila', hora: h(16) },
        { fase: 'durante', item: 'd_pan', estado: 'no_hecho', motivo: 'Pan llegó tarde', usuario: 'Camila', hora: h(16) }];
      _chkIncs = [{ id: 1, texto: 'Se fue la luz 10 min', usuario: 'Camila' }];
      _chkDashTs = Date.now();      // no volver a leer de la nube falsa
      openTab('dash'); renderDashChk();
    });
    const c = page.locator('#dashChk');
    await expect(c).toContainText('Firmó Daniel');
    await expect(c).toContainText('2 de 10 marcados');
    await expect(c).toContainText('1 no hecho');
    await expect(c).toContainText('Sin empezar');
    await expect(c).toContainText('1 incidencia abierta');
    const alto = await page.evaluate(() => Math.min(...[...document.querySelectorAll('.chk-d')].map(b => b.getBoundingClientRect().height)));
    expect(alto).toBeGreaterThanOrEqual(56);
    await page.evaluate(() => document.querySelector('.main').scrollTo({ top: document.getElementById('dashChk').offsetTop - 130 }));
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(__dirname, 'capturas', 'tablero-checklist.png') });
    // tocar una fase lleva a esa fase
    await page.locator('.chk-d').nth(1).click();
    expect(await page.evaluate(() => _chkFase + '|' + document.getElementById('page-check').classList.contains('on'))).toBe('durante|true');
    expect(errores).toEqual([]);
  });
});
