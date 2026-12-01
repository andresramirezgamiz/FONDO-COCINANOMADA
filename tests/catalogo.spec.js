const { test, expect } = require('@playwright/test');
const path = require('path');
const { abrir } = require('./base');

// Fase 2 · Catálogo de insumos y proveedores: se edita en Configuración, solo Andres, y se guarda solo
async function abrirCatalogo(page, usuario = 'Andres') {
  const errores = await abrir(page, usuario);
  await page.evaluate(() => { _modo = 'admin'; applyModo(); openTab('config'); });
  await page.waitForTimeout(300);
  await page.locator('.cfg-grp-h', { hasText: 'Catálogos' }).click();
  await page.waitForTimeout(300);
  return errores;
}
const subido = (page, clave) => page.evaluate(c => (window.__filas.fondo_config || []).filter(x => x.key === c).pop(), clave);

test.describe('Catálogo de insumos y proveedores (Fase 2)', () => {
  test('agregar un insumo nuevo: entra al catálogo, a precios y se sube a la nube', async ({ page }) => {
    const errores = await abrirCatalogo(page);
    await page.fill('#ciNombre', 'Queso Brie');
    await page.fill('#ciCat', 'Lacteos');
    await page.fill('#ciPrecio', '420');
    await page.getByRole('button', { name: 'Agregar insumo' }).click();
    await page.waitForTimeout(900);
    const r = await page.evaluate(() => { const p = INSUMOS.find(x => x.n === 'Queso Brie'); return { p, precio: insPrecioRef(p.id), u: unitOfIns(p.id), libro: document.getElementById('priceBookEditor').innerText.includes('Queso Brie') }; });
    expect(r.p.id).toBe('queso_brie');
    expect(r.u).toBe('g');
    expect(r.precio).toBe(420);
    expect(r.libro).toBe(true);
    expect((await subido(page, 'catInsumos')).value.nuevos[0]).toMatchObject({ id: 'queso_brie', n: 'Queso Brie', cat: 'Lacteos', u: 'g' });
    // Sobrevive a recargar los datos del celular
    expect(await page.evaluate(() => { saveS(); loadS(); return INSUMOS.some(x => x.id === 'queso_brie'); })).toBe(true);
    // Un insumo por pieza guarda sus gramos por pieza
    await page.fill('#ciNombre', 'Brioche');
    await page.selectOption('#ciU', 'pza');
    await page.fill('#ciEq', '80');
    await page.getByRole('button', { name: 'Agregar insumo' }).click();
    expect(await page.evaluate(() => ({ u: unitOfIns('brioche'), eq: INS_PZA.brioche.eq, lbl: priceLbl('brioche') }))).toEqual({ u: 'pza', eq: 80, lbl: 'pza' });
    expect(errores).toEqual([]);
  });

  test('renombrar, cambiar categoría y archivar solo lo que no se usa ni tiene stock', async ({ page }) => {
    await abrirCatalogo(page);
    const r = await page.evaluate(() => {
      guardarCatIns(c => c.nuevos.push({ id: 'prueba_x', n: 'Prueba X', cat: 'Abarrotes', u: 'g', precio: 10 }));
      ciCambio('pechuga_pollo', 'n', 'Pechuga de pollo sin hueso');
      ciCambio('prueba_x', 'cat', 'Vegetales');
      ciArchivar('pechuga_pollo', true);                 // se usa en el pollo empanizado
      S.insumos.prueba_x = 500; ciArchivar('prueba_x', true);   // tiene stock
      const conStock = INSUMOS.some(x => x.id === 'prueba_x');
      S.insumos.prueba_x = 0; ciArchivar('prueba_x', true);
      const archivado = !INSUMOS.some(x => x.id === 'prueba_x') && insName('prueba_x') === 'Prueba X';
      ciArchivar('prueba_x', false);
      return { nombre: insName('pechuga_pollo'), cat: INSUMOS.find(x => x.id === 'prueba_x').cat, pechuga: INSUMOS.some(x => x.id === 'pechuga_pollo'), conStock, archivado, uso: insumoEnUso('pechuga_pollo') };
    });
    expect(r.nombre).toBe('Pechuga de pollo sin hueso');
    expect(r.cat).toBe('Vegetales');
    expect(r.pechuga).toBe(true);
    expect(r.conStock).toBe(true);
    expect(r.archivado).toBe(true);
    expect(r.uso.length).toBeGreaterThan(0);
  });

  test('proveedores: agregar, renombrar (los insumos se van con él), ordenar y quitar', async ({ page }) => {
    await abrirCatalogo(page);
    page.on('dialog', d => d.accept());
    const r = await page.evaluate(() => {
      setProvRule('vacio_raw', 'El Bife');
      document.getElementById('provNuevo').value = 'La Comer'; provAgregar();
      provRenombrar(provLista().indexOf('El Bife'), 'El Bife Providencia');
      const regla = provRule('vacio_raw');
      provSubir(provLista().indexOf('La Comer'));
      const orden = provLista().slice(-2);
      provQuitar(provLista().indexOf('El Bife Providencia'));
      return { regla, orden, despues: provRule('vacio_raw'), lista: provLista() };
    });
    expect(r.regla).toBe('El Bife Providencia');
    expect(r.orden).toEqual(['La Comer', 'Chedraui']);
    expect(r.despues).toBe('Mejor precio');
    expect(r.lista).not.toContain('El Bife Providencia');
    await page.waitForTimeout(800);
    expect((await subido(page, 'proveedores')).value.lista).toContain('La Comer');
  });

  test('los otros socios solo consultan el catálogo', async ({ page }) => {
    await abrirCatalogo(page, 'Camila');
    const r = await page.evaluate(() => {
      const antes = JSON.stringify(S.catIns); ciArchivar('sardinas', true); provAgregar && document.getElementById('provNuevo');
      return { form: !!document.getElementById('ciNombre'), igual: JSON.stringify(S.catIns) === antes, editables: [...document.querySelectorAll('#catInsEditor input[type=text]:not([aria-label="Buscar insumo"])')].filter(i => !i.disabled).length, selectProv: [...document.querySelectorAll('#priceBookEditor select')].some(s => s.getAttribute('onchange').startsWith('setProvRule') && !s.disabled) };
    });
    expect(r).toEqual({ form: false, igual: true, editables: 0, selectProv: false });
  });

  test('pantalla: botones grandes, nada se sale y captura', async ({ page }) => {
    const errores = await abrirCatalogo(page);
    await page.locator('#catInsEditor details.ci-cat summary', { hasText: 'Carniceria' }).click();
    await page.waitForTimeout(200);
    const r = await page.evaluate(() => ({
      chicos: [...document.querySelectorAll('#catInsEditor button, #catInsEditor input, #catInsEditor select, #catInsEditor summary')].filter(e => e.offsetParent && e.getBoundingClientRect().height < 44).map(e => e.outerHTML.slice(0, 60)),
      desborda: [...document.querySelectorAll('#catInsEditor *')].filter(e => e.offsetParent && e.getBoundingClientRect().right > innerWidth + 1).length,
    }));
    expect(r.chicos).toEqual([]);
    expect(r.desborda).toBe(0);
    await page.locator('#catInsEditor').scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(__dirname, 'capturas', 'config-insumos.png') });
    await page.locator('#catInsEditor details.ci-cat summary', { hasText: 'Carniceria' }).scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(__dirname, 'capturas', 'config-insumos-lista.png') });
    expect(errores).toEqual([]);
  });
});
