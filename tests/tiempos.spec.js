const { test, expect } = require('@playwright/test');
const path = require('path');
const { abrir } = require('./base');

// Cronómetro calibrado por tamaño de tanda ("Ya quedó") y pantalla encendida mientras corre
async function abrirConWake(page) {
  await page.addInitScript(() => {
    window.__wake = { pide: 0, suelta: 0 };
    Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request: async () => { window.__wake.pide++; return { release: async () => { window.__wake.suelta++; }, addEventListener() {} }; } } });
  });
  const errores = await abrir(page);
  await page.waitForTimeout(800);   // pasa lo que se hace al entrar
  page.on('dialog', d => d.accept());
  return errores;
}
// Un paso con cronómetro de una sub-receta (Salsa Au Poivre)
const PASO = `(() => { const rk = 'aupoivre'; return { rk, si: R[rk].steps.findIndex(p => p.timer) }; })()`;

test.describe('Cronómetro calibrado', () => {
  test('el cálculo: entre dos tandas, fuera de lo medido y con una sola medición', async ({ page }) => {
    await abrirConWake(page);
    const r = await page.evaluate((PASO) => {
      const { rk, si } = eval(PASO), k = pasoClave(rk, si), base = R[rk].steps[si].timer;
      const med = (g, min) => ({ id: nuevoId(), receta: rk, paso: k, cantidad_g: g, minutos: min, created_at: new Date().toISOString() });
      S.tiempos = [med(1000, 10), med(4000, 25)];
      const t = g => { const x = tiempoPaso(rk, si, g); return [x.min, x.calibrado, x.estimado]; };
      const dos = { medio: t(2500), igual: t(4000), grande: t(6000), chica: t(500) };
      S.tiempos = [med(2000, 12)];
      const una = { cerca: t(2100), lejos: t(4000), nota: tiempoPaso(rk, si, 4000).nota };
      S.tiempos = [med(1000, 10), med(1010, 12), med(3000, 20)];
      const promedio = t(1000);
      return { base, dos, una, promedio };
    }, PASO);
    expect(r.dos.medio).toEqual([17.5, true, false]);
    expect(r.dos.igual).toEqual([25, true, false]);
    expect(r.dos.grande).toEqual([35, true, true]);
    expect(r.dos.chica).toEqual([7.5, true, true]);
    expect(r.una.cerca).toEqual([12, true, false]);
    expect(r.una.lejos).toEqual([r.base, false, false]);
    expect(r.una.nota).toContain('Hay una medición');
    expect(r.promedio[0]).toBe(11);
  });

  test('la guía usa el tiempo calibrado para la tanda que vas a hacer', async ({ page }) => {
    await abrirConWake(page);
    const r = await page.evaluate((PASO) => {
      const { rk, si } = eval(PASO);
      pickRecipe(rk); S.scaleFactor = 2; startGuide(); S.guide.step = si; renderStep();
      const g = cantidadPaso(rk, si).g, k = pasoClave(rk, si);
      S.tiempos = [{ id: nuevoId(), receta: rk, paso: k, cantidad_g: g / 2, minutos: 6, created_at: new Date().toISOString() },
                   { id: nuevoId(), receta: rk, paso: k, cantidad_g: g * 2, minutos: 18, created_at: new Date().toISOString() }];
      renderStep();
      const card = document.querySelector('.timer-card');
      return { lbl: card.querySelector('.timer-lbl').textContent, nota: card.querySelector('.t-cal').textContent, disp: document.getElementById('timerDisp').textContent, inicia: card.querySelector('#tBtnStart').getAttribute('onclick') };
    }, PASO);
    // entre 6 min (media tanda) y 18 min (doble): con la tanda de hoy salen 10 min
    expect(r.lbl).toContain('10 min · calibrado');
    expect(r.nota).toContain('Para una tanda de');
    expect(r.disp).toBe('10:00');
    expect(r.inicia).toBe('startTimer(600)');
  });

  test('"Ya quedó" anota la tanda y los minutos reales (también si se pasó del tiempo); se puede borrar', async ({ page }) => {
    await abrirConWake(page);
    const r = await page.evaluate(async (PASO) => {
      const { rk, si } = eval(PASO);
      pickRecipe(rk); startGuide(); S.guide.step = si; renderStep();
      startTimer(600); S.guide.timer.endTs -= 5 * 60000; saveGuideProgress();
      const boton = getComputedStyle(document.getElementById('tBtnListo')).display !== 'none';
      await yaQuedo();
      const a = S.tiempos[S.tiempos.length - 1];
      // se pasó: sonó hace 3 min
      startTimer(600); S.guide.timer = { ...S.guide.timer, endTs: null, done: true, doneTs: Date.now() - 3 * 60000, rest: 0 }; saveGuideProgress();
      await yaQuedo();
      const b = S.tiempos[S.tiempos.length - 1];
      const filas = (renderStep(), document.querySelectorAll('.t-med-r').length);
      await borrarMedicion(a.id);
      return { boton, a: { min: a.minutos, g: a.cantidad_g, pend: a.pend, paso: a.paso, quien: a.usuario }, b: b.minutos, esperado: cantidadPaso(rk, si).g, filas, quedan: S.tiempos.length, timer: S.guide.timer };
    }, PASO);
    expect(r.boton).toBe(true);
    expect(r.a.min).toBe(5);
    expect(r.a.g).toBe(r.esperado);
    expect(r.a.pend).toBe(false);
    expect(r.a.quien).toBe('Andres');
    expect(r.b).toBe(13);
    expect(r.filas).toBe(2);
    expect(r.quedan).toBe(1);
    expect(r.timer).toBeNull();
  });

  test('la pantalla se queda encendida mientras corre y se suelta al terminar', async ({ page }) => {
    await abrirConWake(page);
    const r = await page.evaluate(async (PASO) => {
      const { rk, si } = eval(PASO);
      pickRecipe(rk); startGuide(); S.guide.step = si; renderStep();
      beep = () => {};
      startTimer(60); await new Promise(z => setTimeout(z, 50));
      const pide = window.__wake.pide;
      const m = guiasLeer(); m[rk].timer.endTs = Date.now() + 300; guiasGuardar(m); S.guide.timer = m[rk].timer;
      await new Promise(z => setTimeout(z, 1600));
      return { pide, suelta: window.__wake.suelta, extra: document.getElementById('timerDisp').textContent };
    }, PASO);
    expect(r.pide).toBe(1);
    expect(r.suelta).toBe(1);
    expect(r.extra).toMatch(/^\+00:0\d$/);
  });

  test('pantalla: botones grandes, nada se sale y captura', async ({ page }) => {
    const errores = await abrirConWake(page);
    await page.evaluate((PASO) => {
      const { rk, si } = eval(PASO);
      pickRecipe(rk); S.scaleFactor = 2; startGuide(); S.guide.step = si;
      const g = cantidadPaso(rk, si).g, k = pasoClave(rk, si);
      S.tiempos = [{ id: nuevoId(), receta: rk, paso: k, cantidad_g: g / 2, minutos: 6, usuario: 'Daniel', created_at: new Date().toISOString() },
                   { id: nuevoId(), receta: rk, paso: k, cantidad_g: g * 2, minutos: 18, usuario: 'Andres', created_at: new Date().toISOString() }];
      renderStep(); startTimer(600); S.guide.timer.endTs -= 61000; saveGuideProgress(); pintarTimers();
      document.querySelector('.t-med').open = true;
      document.querySelector('.timer-card').scrollIntoView({ block: 'center' });
    }, PASO);
    await page.waitForTimeout(1200);   // termina la animación de entrada de la tarjeta
    const r = await page.evaluate(() => ({
      chicos: [...document.querySelectorAll('.timer-card button, .timer-card summary')].filter(e => e.offsetParent && e.getBoundingClientRect().height < 44).map(e => e.outerHTML.slice(0, 60)),
      desborda: [...document.querySelectorAll('.timer-card *')].filter(e => e.offsetParent && e.getBoundingClientRect().right > innerWidth + 1).length,
    }));
    expect(r.chicos).toEqual([]);
    expect(r.desborda).toBe(0);
    await page.screenshot({ path: path.join(__dirname, 'capturas', 'cronometro-calibrado.png') });
    expect(errores).toEqual([]);
  });
});
