const { test, expect } = require('@playwright/test');
const path = require('path');
const { abrir } = require('./base');

// Fase 2 · Menú: nombre y orden de las baguettes, baguettes nuevas, ingredientes ligados a un insumo real y armado
async function abrirMenu(page, usuario = 'Andres') {
  const errores = await abrir(page, usuario);
  await page.evaluate(() => { _modo = 'admin'; applyModo(); openTab('config'); });
  await page.waitForTimeout(300);
  await page.locator('.cfg-grp-h', { hasText: 'Catálogos' }).click();
  await page.waitForTimeout(300);
  return errores;
}

test.describe('Menú: baguettes y armado (Fase 2)', () => {
  test('agregar una baguette nueva: entra inactiva, con pan y papas, y se puede vender al activarla', async ({ page }) => {
    const errores = await abrirMenu(page);
    await page.fill('#mnNueva', 'Caprese');
    await page.locator('#menuEditor button', { hasText: 'Agregar' }).first().click();
    await page.waitForTimeout(800);
    const r = await page.evaluate(() => ({
      nombre: BAG_NAMES.b_caprese, ultima: BAG_ORDER[BAG_ORDER.length - 1], activa: bagIsActive('b_caprese'),
      gram: (S.bagGramajes.b_caprese || []).map(c => c.id), precios: document.getElementById('salePricesEditor').innerText.includes('CAPRESE'),
      gramEditor: document.getElementById('bagGramajes').innerText.includes('CAPRESE'),
      subido: (window.__filas.fondo_config || []).filter(x => x.key === 'menu').pop().value.bags.b_caprese,
    }));
    expect(r).toMatchObject({ nombre: 'CAPRESE', ultima: 'b_caprese', activa: false, precios: true, gramEditor: true });
    expect(r.gram).toEqual(['pan', 'papas_caja', 'bolsa_papas']);
    expect(r.subido).toMatchObject({ n: 'CAPRESE', nueva: true });
    const v = await page.evaluate(() => { setBagActive('b_caprese', true); return { venta: ventaItemsList().some(i => i.k === 'b_caprese'), armado: ASSEMBLY.b_caprese.map(p => p.n), sobrevive: (saveS(), loadS(), BAG_NAMES.b_caprese) }; });
    expect(v.venta).toBe(true);
    expect(v.armado[0]).toBe('Pan Baguette');
    expect(v.armado[v.armado.length - 1]).toBe('Cerrar la caja');
    expect(v.sobrevive).toBe('CAPRESE');
    expect(errores).toEqual([]);
  });

  test('un ingrediente agregado se liga a un insumo real y entra al costo', async ({ page }) => {
    await abrirMenu(page);
    const r = await page.evaluate(() => {
      const antes = baguetteCost('vodka');
      addBagComp('vodka'); const i = S.bagGramajes.vodka.length - 1;
      const aviso = document.getElementById('bagGramajes').innerText.includes('Elige qué ingrediente es');
      const conNuevo = baguetteCost('vodka');
      setBagCompId('vodka', i, 'arugula'); updateBagComp('vodka', i, 'g', 10);
      return { antes, conNuevo, despues: baguetteCost('vodka'), aviso, comp: S.bagGramajes.vodka[i], esperado: 10 * insFifoPrecio('arugula') / 1000 };
    });
    expect(r.aviso).toBe(true);
    expect(r.conNuevo).toBeCloseTo(r.antes, 6);                 // "nuevo" sin elegir no costea
    expect(r.comp).toMatchObject({ id: 'arugula', n: 'Arúgula', g: 10 });
    expect(r.despues - r.antes).toBeCloseTo(r.esperado, 4);
  });

  test('renombrar, reordenar y editar el armado; "Cerrar la caja" siempre al final', async ({ page }) => {
    await abrirMenu(page);
    const r = await page.evaluate(() => {
      menuRenombrar('entrecot', 'la paris'); menuSubir('vodka');
      const venta = VENTA_ITEMS_ALL.find(i => i.k === 'entrecot').n;
      armadoTexto('vodka', 0, 'note', 'Cortar a lo largo y tostar'); armadoQuitar('vodka', 5);
      document.getElementById('mnPaso_vodka').value = '__accion'; armadoAgregar('vodka');
      const editado = ASSEMBLY.vodka.map(p => p.n);
      const nota = ASSEMBLY.vodka[0].note;
      armadoOriginal('vodka');
      return { nombre: BAG_NAMES.entrecot, venta, orden: BAG_ORDER.slice(0, 2), editado, nota, original: ASSEMBLY.vodka.length };
    });
    expect(r.nombre).toBe('LA PARIS');
    expect(r.venta).toBe('LA PARIS');
    expect(r.orden).toEqual(['entrecot', 'vodka']);
    expect(r.nota).toBe('Cortar a lo largo y tostar');
    expect(r.editado.slice(-2)).toEqual(['Nuevo paso', 'Cerrar la caja']);
    expect(r.original).toBe(8);
  });

  test('no se borran baguettes de siempre ni las que ya tienen ventas; los otros socios solo consultan', async ({ page }) => {
    await abrirMenu(page);
    page.on('dialog', d => d.accept());
    const r = await page.evaluate(() => {
      document.getElementById('mnNueva').value = 'Especial'; menuAgregarBag();
      S.ventas = [{ plat: 'base', items: { b_especial: 1 }, ts: Date.now() }];
      menuQuitarBag('b_especial'); menuQuitarBag('vodka');
      const siguen = !!BAG_NAMES.b_especial && !!BAG_NAMES.vodka;
      S.ventas = []; menuQuitarBag('b_especial');
      return { siguen, borrada: !BAG_NAMES.b_especial && !BAG_ORDER.includes('b_especial') };
    });
    expect(r).toEqual({ siguen: true, borrada: true });
    const c = await page.evaluate(() => { loginAs('Camila'); renderMenuEditor(); const antes = JSON.stringify(S.menu); menuRenombrar('vodka', 'OTRA'); return { igual: JSON.stringify(S.menu) === antes, editables: [...document.querySelectorAll('#menuEditor input, #menuEditor textarea')].filter(i => !i.disabled).length }; });
    expect(c).toEqual({ igual: true, editables: 0 });
  });

  test('extras de venta: crear uno con papas e ingrediente; se descuenta, se costea y aparece en el importador', async ({ page }) => {
    await abrirMenu(page);
    page.on('dialog', d => d.accept());
    const r = await page.evaluate(() => {
      document.getElementById('mnExtra').value = 'Queso extra'; extraAgregar();
      const k = Object.keys(VENTA_EXTRAS).find(x => VENTA_EXTRAS[x].n === 'Queso extra');
      extraCompAgregar(k);
      const incompleto = consumoVenta({ [k]: 1 });                    // ingrediente sin elegir: no toca nada
      extraComp(k, 0, 'id', 'queso_provolone'); extraComp(k, 0, 'g', '30'); extraPapas(k);
      const c = consumoVenta({ [k]: 2 });
      const importa = importOpciones().some(([x]) => x === k);
      extraNombre('extra_mantequilla', 'Mantequilla extra');
      S.ventas = [{ plat: 'uber', items: { [k]: 1 }, ts: Date.now() }]; extraBorrar(k); const sigue = !!VENTA_EXTRAS[k];
      S.ventas = []; extraBorrar(k);
      return { k, sinElegir: Object.keys(incompleto.directo).length + Object.keys(incompleto.prod).length, provolone: c.directo.queso_provolone, papas: c.directo.papas > 0, costo: costoUnitItem('extra_mantequilla') > 0, importa, nombre: VENTA_EXTRAS.extra_mantequilla.n, sigue, borrado: !VENTA_EXTRAS[k] };
    });
    expect(r.k).toBe('x_queso_extra');
    expect(r.sinElegir).toBe(0);
    expect(r.provolone).toBe(60);
    expect(r.papas).toBe(true);
    expect(r.costo).toBe(true);
    expect(r.importa).toBe(true);
    expect(r.nombre).toBe('Mantequilla extra');
    expect(r.sigue).toBe(true);
    expect(r.borrado).toBe(true);
  });

  test('pantalla: botones grandes, nada se sale y captura', async ({ page }) => {
    const errores = await abrirMenu(page);
    await page.locator('#menuEditor details.ci-cat summary').first().click();
    await page.waitForTimeout(200);
    await page.locator('#menuEditor details.ci-cat summary', { hasText: 'Papas con salsa Poivre' }).click();
    await page.waitForTimeout(200);
    const r = await page.evaluate(() => ({
      chicos: [...document.querySelectorAll('#menuEditor button, #menuEditor input, #menuEditor select, #menuEditor summary, #menuEditor textarea')].filter(e => e.offsetParent && e.getBoundingClientRect().height < 44).map(e => e.outerHTML.slice(0, 60)),
      desborda: [...document.querySelectorAll('#menuEditor *')].filter(e => e.offsetParent && e.getBoundingClientRect().right > innerWidth + 1).length,
    }));
    expect(r.chicos).toEqual([]);
    expect(r.desborda).toBe(0);
    await page.locator('#menuEditor').scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(__dirname, 'capturas', 'config-menu.png') });
    await page.locator('#menuEditor details.ci-cat').first().scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(__dirname, 'capturas', 'config-menu-armado.png') });
    await page.locator('#menuEditor details.ci-cat summary', { hasText: 'Papas con salsa Poivre' }).scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(__dirname, 'capturas', 'config-menu-extras.png') });
    await page.locator('.cfg-grp-h', { hasText: 'Baguettes y recetas' }).click();
    await page.waitForTimeout(300);
    await page.locator('#bagGramajes').scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(__dirname, 'capturas', 'config-gramajes.png') });
    expect(errores).toEqual([]);
  });
});
