const { test, expect } = require('@playwright/test');
const path = require('path');
const { abrir } = require('./base');

// Recetas en curso: dejar una a la mitad, empezar otra y regresar sin perder paso, escala ni cronómetro
async function abrirRecetario(page) {
  const errores = await abrir(page);
  await page.evaluate(() => { openTab('esc'); });
  page.on('dialog', d => d.accept());
  return errores;
}
// Primera receta con cronómetro en algún paso (que no sea la de la otra prueba)
const conTimer = () => Object.keys(R).find(k => k !== 'mayodip' && R[k].steps.some(p => p.timer) && R[k].steps.length > 2);

test.describe('Recetas en curso', () => {
  test('hacer dos a la vez: cada una guarda su paso y su escala; se cambia entre ellas', async ({ page }) => {
    const errores = await abrirRecetario(page);
    const r = await page.evaluate((otra) => {
      pickRecipe('mayodip'); S.scaleFactor = 2; startGuide(); goNext();
      pausarGuia();
      const tras = { abierta: document.getElementById('guideOverlay').classList.contains('on'), tira: document.getElementById('guiasEnCurso').innerText };
      pickRecipe(otra); startGuide(); goNext(); goNext();
      const chips = [...document.querySelectorAll('#gOtras .g-otra')].map(b => b.textContent);
      cambiarGuia('mayodip');
      const a = { rec: S.guide.recKey, paso: S.guide.step, escala: S.scaleFactor, sal: S.guide.scaledIng.find(i => i.k === 'sal').scaled };
      cambiarGuia(otra);
      return { tras, chips, a, b: { rec: S.guide.recKey, paso: S.guide.step, escala: S.scaleFactor }, n: guiasEnCurso().length };
    }, await page.evaluate(conTimer));
    expect(r.tras.abierta).toBe(false);
    expect(r.tras.tira).toContain('Recetas en curso (1)');
    expect(r.tras.tira).toContain('Paso 2 de');
    expect(r.chips.length).toBe(1);
    expect(r.chips[0]).toContain('2/');
    expect(r.a).toMatchObject({ rec: 'mayodip', paso: 1, escala: 2 });
    expect(r.a.sal).toBeCloseTo(await page.evaluate(() => R.mayodip.ing.find(i => i.k === 'sal').a * 2), 1);
    expect(r.b).toMatchObject({ paso: 2, escala: 1 });
    expect(r.n).toBe(2);
    expect(errores).toEqual([]);
  });

  test('el cronómetro sigue corriendo en otra receta y suena al terminar', async ({ page }) => {
    await abrirRecetario(page);
    const otra = await page.evaluate(conTimer);
    await page.evaluate((k) => {
      pickRecipe(k); startGuide();
      S.guide.step = R[k].steps.findIndex(p => p.timer); renderStep();
      startTimer(60);
      window.__pitidos = 0; beep = () => { window.__pitidos++; };
      pickRecipe('mayodip'); startGuide();
      // simula que ya casi se acaba
      const m = guiasLeer(); m[k].timer.endTs = Date.now() + 1200; guiasGuardar(m);
    }, otra);
    const corriendo = await page.evaluate((k) => ({ corre: !!getGuideProgress(k).timer.endTs, chip: document.querySelector('#gOtras .g-otra').textContent }), otra);
    expect(corriendo.corre).toBe(true);
    expect(corriendo.chip).toMatch(/⏱ \d\d:\d\d/);
    await page.waitForTimeout(2600);
    const fin = await page.evaluate((k) => ({ pitidos: window.__pitidos, t: getGuideProgress(k).timer, aviso: document.getElementById('toast').textContent, chip: document.querySelector('#gOtras .g-otra').textContent }), otra);
    expect(fin.pitidos).toBe(1);
    expect(fin.t).toMatchObject({ done: true, endTs: null });
    expect(fin.aviso).toContain('¡Tiempo!');
    expect(fin.chip).toContain('¡Tiempo!');
  });

  test('pausar y seguir el cronómetro; volver a empezar una receta en curso pregunta', async ({ page }) => {
    await abrirRecetario(page);
    const otra = await page.evaluate(conTimer);
    const r = await page.evaluate((k) => {
      pickRecipe(k); startGuide(); const i = R[k].steps.findIndex(p => p.timer); S.guide.step = i; renderStep();
      startTimer(600); S.guide.timer.endTs -= 100000; pauseTimer();
      const pausado = getGuideProgress(k).timer.rest;
      startTimer(600); const sigue = Math.round((getGuideProgress(k).timer.endTs - Date.now()) / 1000);
      closeGuide();
      pickRecipe(k); startGuide();
      const ventana = { on: document.getElementById('mResume').classList.contains('on'), txt: document.getElementById('mResume').innerText };
      closeM('mResume'); startGuide(true);
      return { pausado, sigue, ventana, paso: S.guide.step, timer: S.guide.timer };
    }, otra);
    expect(r.pausado).toBeGreaterThan(490);
    expect(r.pausado).toBeLessThan(505);
    expect(Math.abs(r.sigue - r.pausado)).toBeLessThan(3);
    expect(r.ventana.on).toBe(true);
    expect(r.ventana.txt).toContain('Empezar de cero');
    expect(r.paso).toBe(0);
    expect(r.timer).toBeNull();
  });

  test('al entrar muestra todas las recetas en curso; la de antes (una sola) no se pierde; descartar', async ({ page }) => {
    await abrir(page);
    page.on('dialog', d => d.accept());
    const r = await page.evaluate(() => {
      localStorage.setItem('fondo_guide_Andres', JSON.stringify({ recKey: 'mayodip', step: 1, scaleFactor: 1, ts: Date.now() }));
      const m = guiasLeer(); m.aupoivre = { recKey: 'aupoivre', step: 0, scaleFactor: 1, ts: Date.now() - 1000 }; guiasGuardar(m);
      checkGuideProgress();
      const txt = document.getElementById('mResume').innerText;
      discardGuide('aupoivre');
      return { txt, quedan: guiasEnCurso().map(p => p.recKey), vieja: localStorage.getItem('fondo_guide_Andres') };
    });
    expect(r.txt).toContain('Tienes 2 recetas en curso');
    expect(r.quedan).toEqual(['mayodip']);
    expect(r.vieja).toBeNull();
  });

  test('registrar la producción usa la receta que terminaste, aunque el Recetario tenga otra abierta', async ({ page }) => {
    await abrirRecetario(page);
    const r = await page.evaluate(() => {
      pickRecipe('mayodip'); startGuide(); S.guide.step = R.mayodip.steps.length - 1; renderStep(); pausarGuia();
      pickRecipe('aupoivre');
      resumeGuide('mayodip'); goNext();
      const reg = { modal: document.getElementById('mReg').classList.contains('on'), nombre: document.getElementById('mRegName').textContent, prod: bagsProd('mRegBags') };
      closeM('mReg');
      return reg;
    });
    expect(r.modal).toBe(true);
    expect(r.nombre).toContain(await page.evaluate(() => R.mayodip.name));
    expect(r.prod).toBe(await page.evaluate(() => R.mayodip.invId));
  });

  test('pantalla: botones grandes, nada se sale y capturas', async ({ page }) => {
    const errores = await abrirRecetario(page);
    const otra = await page.evaluate(conTimer);
    await page.waitForTimeout(800);   // pasa el aviso de "recetas en curso" que sale al entrar
    await page.evaluate((k) => { pickRecipe('mayodip'); startGuide(); goNext(); pausarGuia(); pickRecipe(k); startGuide(); S.guide.step = R[k].steps.findIndex(p => p.timer); renderStep(); startTimer(R[k].steps[S.guide.step].timer * 60); }, otra);
    await page.waitForTimeout(1500);
    const medir = sel => page.evaluate(s => ({
      chicos: [...document.querySelectorAll(s + ' button')].filter(e => e.offsetParent && e.getBoundingClientRect().height < 44).map(e => e.outerHTML.slice(0, 70)),
      desborda: [...document.querySelectorAll(s + ' *')].filter(e => e.offsetParent && e.getBoundingClientRect().right > innerWidth + 1).length,
    }), sel);
    expect(await medir('.guide-hdr')).toEqual({ chicos: [], desborda: 0 });
    await page.screenshot({ path: path.join(__dirname, 'capturas', 'guia-dos-recetas.png') });
    await page.evaluate(() => { checkGuideProgress(); });
    await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(__dirname, 'capturas', 'recetas-en-curso-ventana.png') });
    await page.evaluate(() => { closeM('mResume'); pausarGuia(); document.getElementById('toast').classList.remove('on'); });
    await page.waitForTimeout(600);
    expect(await medir('#guiasEnCurso')).toEqual({ chicos: [], desborda: 0 });
    await page.screenshot({ path: path.join(__dirname, 'capturas', 'recetas-en-curso.png') });
    expect(errores).toEqual([]);
  });
});
