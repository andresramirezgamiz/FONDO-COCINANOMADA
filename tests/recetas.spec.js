const { test, expect } = require('@playwright/test');
const path = require('path');
const { abrir } = require('./base');

// Fase 2 · Recetas y productos preparados: se editan en Configuración, solo Andres; costo y producción salen de la misma lista
async function abrirRecetas(page, usuario = 'Andres') {
  const errores = await abrir(page, usuario);
  await page.evaluate(() => { _modo = 'admin'; applyModo(); openTab('config'); });
  await page.waitForTimeout(300);
  await page.locator('.cfg-grp-h', { hasText: 'Baguettes y recetas' }).click();
  await page.waitForTimeout(300);
  return errores;
}

test.describe('Recetas y productos preparados (Fase 2)', () => {
  test('editar sin cambiar nada deja el costo igual en todas las sub-recetas', async ({ page }) => {
    const errores = await abrirRecetas(page);
    const r = await page.evaluate(() => {
      const ids = recetasSub().map(rk => R[rk].invId), antes = ids.map(id => costPerGRecipe(id));
      S.recetas = { rec: Object.fromEntries(recetasSub().map(rk => [rk, { ing: JSON.parse(JSON.stringify(R[rk].ing)) }])), prod: {} };
      aplicarRecetas();
      const despues = ids.map(id => costPerGRecipe(id));
      return { n: ids.length, dif: ids.filter((id, i) => Math.abs(antes[i] - despues[i]) > 1e-9) };
    });
    expect(r.n).toBe(18);
    expect(r.dif).toEqual([]);
    expect(errores).toEqual([]);
  });

  test('cambiar una cantidad cambia el costo y lo que se descuenta al producir', async ({ page }) => {
    await abrirRecetas(page);
    const r = await page.evaluate(() => {
      const antes = costPerGRecipe('mayodip');
      const i = R.mayodip.ing.findIndex(x => x.k === 'mostaza_dijon');
      recIngCampo('mayodip', i, 'a', '124');
      S.scaleFactor = 1;
      const consumo = Object.fromEntries(calcConsumo('mayodip').map(c => [c.id, c.need]));
      return { antes, despues: costPerGRecipe('mayodip'), mostaza: consumo.mostaza_dijon, ventaIns: consumoVenta({ dip: 1 }).ins.mostaza_dijon };
    });
    expect(r.mostaza).toBe(124);
    expect(r.despues).toBeGreaterThan(r.antes);
    expect(r.ventaIns).toBeGreaterThan(0);
    await page.waitForTimeout(800);
    expect(await page.evaluate(() => (window.__filas.fondo_config || []).filter(x => x.key === 'recetas').pop().value.rec.mayodip.ing.length)).toBe(8);
  });

  test('cambiar o quitar un ingrediente: la guía sigue mostrando cantidades y no deja claves sueltas', async ({ page }) => {
    await abrirRecetas(page);
    page.on('dialog', d => d.accept());
    const r = await page.evaluate(() => {
      const i = R.mayodip.ing.findIndex(x => x.k === 'eneldo');
      recIngCampo('mayodip', i, 'k', 'perejil');
      const ing = { ...R.mayodip.ing[i] };
      recIngQuitar('mayodip', R.mayodip.ing.findIndex(x => x.k === 'ajo'));
      document.getElementById('recSel').value = 'mayodip'; loadRecipe(); startGuide();
      const txt = document.getElementById('guideOverlay').innerText;
      stopTimer(); document.getElementById('guideOverlay').classList.remove('on');
      return { ing, llaves: /\{[a-z_]+\}/.test(txt), consumo: calcConsumo('mayodip').map(c => c.id) };
    });
    expect(r.ing).toMatchObject({ k: 'perejil', tok: 'eneldo', n: 'Perejil' });
    expect(r.llaves).toBe(false);
    expect(r.consumo).toContain('perejil');
    expect(r.consumo).not.toContain('eneldo');
    expect(r.consumo).not.toContain('ajo');
  });

  test('rendimiento, nombre del producto y mínimo; el historial reconoce el nombre anterior; volver al original', async ({ page }) => {
    await abrirRecetas(page);
    page.on('dialog', d => d.accept());
    const r = await page.evaluate(() => {
      const base = costPerGRecipe('aupoivre');
      recCampo('aupoivre', 'rendPct', '50');
      const conMenos = costPerGRecipe('aupoivre');
      recCampo('aupoivre', 'rindeG', '1500');
      const medido = rindeReceta('aupoivre');
      prodCampo('aupoivre', 'n', 'Salsa Poivre'); prodCampo('aupoivre', 'min', '2500');
      recCampo('aupoivre', 'name', 'Salsa Poivre de la casa');
      const p = INV.find(x => x.id === 'aupoivre');
      const viejo = prodPorNombre('Salsa Au Poivre'), receta = recetaPorNombre('Salsa Au Poivre');
      const unidad = unitByName('Salsa Au Poivre');
      const n = p.n, min = p.min;
      const sobrevive = (saveS(), loadS(), INV.find(x => x.id === 'aupoivre').n);
      recOriginal('aupoivre');
      return { base, conMenos, medido, n, min, viejo: viejo && viejo.id, receta, unidad, sobrevive, original: costPerGRecipe('aupoivre'), nombre: R.aupoivre.name, porAntes: recetaPorNombre('Salsa Poivre de la casa') };
    });
    expect(r.conMenos).toBeGreaterThan(r.base);
    expect(r.medido).toBe(1500);
    expect(r).toMatchObject({ n: 'Salsa Poivre', min: 2500, viejo: 'aupoivre', receta: 'aupoivre', unidad: 'ml', sobrevive: 'Salsa Poivre', nombre: 'Salsa Au Poivre', porAntes: 'aupoivre' });
    expect(r.original).toBeCloseTo(r.base, 9);
  });

  test('el pollo sigue contando solo el aceite que absorbe; un ingrediente Otro no se costea', async ({ page }) => {
    await abrirRecetas(page);
    const r = await page.evaluate(() => {
      const antes = costPerGRecipe('pollo');
      recIngAgregar('polloempanizado');
      const sinElegir = costPerGRecipe('pollo');
      const i = R.polloempanizado.ing.length - 1;
      recIngCampo('polloempanizado', i, 'n', 'Agua'); recIngCampo('polloempanizado', i, 'k', '__otro'); recIngCampo('polloempanizado', i, 'a', '50');
      return { antes, sinElegir, otro: costPerGRecipe('pollo'), k: R.polloempanizado.ing[i].k, aceite: RECIPE_INSUMOS.polloempanizado.find(x => x.id === 'aceite_freir').ratio };
    });
    expect(r.sinElegir).toBeCloseTo(r.antes, 9);
    expect(r.otro).toBeCloseTo(r.antes, 9);
    expect(r.k).toBe('otro_agua');
    expect(r.aceite).toBeCloseTo(3 / 120, 9);
  });

  test('pasos: editar texto, negritas, cantidad que escala y cronómetro; el HTML se escapa; subir y quitar', async ({ page }) => {
    await abrirRecetas(page);
    page.on('dialog', d => d.accept());
    const r = await page.evaluate(() => {
      // Pasar todos los pasos de siempre a texto y de vuelta no pierde ninguna clave de cantidad
      const claves = rk => (R[rk].steps.map(p => p.x).join(' ').match(/\{[a-z_0-9*.]+\}/g) || []).length;
      const perdidas = recetasSub().filter(rk => { const n = claves(rk); guardarRecetas(c => { pasosEd(c, rk); }); return claves(rk) !== n; });
      const originales = R.mayodip.steps.map(p => p.t);
      pasoCampo('mayodip', 1, 'txt', 'Mezclar **todo** con {sal} de sal <img src=x onerror=alert(1)>');
      pasoCampo('mayodip', 1, 'timer', '3');
      pasoCampo('mayodip', 1, 'ck', 'Sin grumos');
      pasoAgregar('mayodip'); pasoCampo('mayodip', 2, 't', 'Guardar');
      pasoSubir('mayodip', 2);
      const titulos = R.mayodip.steps.map(p => p.t);
      document.getElementById('recSel').value = 'mayodip'; loadRecipe(); startGuide();
      S.guide.step = 2; renderStep();
      const ov = document.getElementById('guideOverlay');
      const html = ov.innerHTML, txt = ov.innerText;
      stopTimer(); ov.classList.remove('on');
      pasoQuitar('mayodip', 1);
      return { perdidas, titulos, originales, negrita: html.includes('<strong>todo</strong>'), img: !!ov.querySelector('img[src="x"]'), sal: /5\s?g de sal/.test(txt), timer: txt.includes('3'), ck: txt.includes('Sin grumos'), quedan: R.mayodip.steps.length };
    });
    expect(r.perdidas).toEqual([]);
    expect(r.titulos).toEqual([r.originales[0], 'Guardar', r.originales[1]]);
    expect(r).toMatchObject({ negrita: true, img: false, sal: true, ck: true, quedan: 2 });
  });

  test('los otros socios solo consultan', async ({ page }) => {
    await abrirRecetas(page, 'Camila');
    const r = await page.evaluate(() => {
      const antes = JSON.stringify(S.recetas); recCampo('mayodip', 'name', 'X'); prodCampo('mayodip', 'min', 1);
      return { igual: JSON.stringify(S.recetas) === antes, editables: [...document.querySelectorAll('#recetasEditor input, #recetasEditor select')].filter(i => !i.disabled).length };
    });
    expect(r).toEqual({ igual: true, editables: 0 });
  });

  test('pantalla: botones grandes, nada se sale y captura', async ({ page }) => {
    const errores = await abrirRecetas(page);
    await page.locator('#recetasEditor details.ci-cat summary').first().click();
    await page.waitForTimeout(200);
    await page.locator('#recetasEditor details.ci-cat summary', { hasText: 'Pasos de preparación' }).first().click();
    await page.waitForTimeout(200);
    const r = await page.evaluate(() => ({
      chicos: [...document.querySelectorAll('#recetasEditor button, #recetasEditor input, #recetasEditor select, #recetasEditor summary')].filter(e => e.offsetParent && e.getBoundingClientRect().height < 44).map(e => e.outerHTML.slice(0, 60)),
      desborda: [...document.querySelectorAll('#recetasEditor *')].filter(e => e.offsetParent && e.getBoundingClientRect().right > innerWidth + 1).length,
    }));
    expect(r.chicos).toEqual([]);
    expect(r.desborda).toBe(0);
    await page.locator('#recetasEditor').scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(__dirname, 'capturas', 'config-recetas.png') });
    await page.locator('#recetasEditor .rc-ing').first().scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(__dirname, 'capturas', 'config-recetas-ingredientes.png') });
    await page.locator('#recetasEditor details.ci-cat summary', { hasText: 'Pasos de preparación' }).first().scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(__dirname, 'capturas', 'config-recetas-pasos.png') });
    expect(errores).toEqual([]);
  });
});
