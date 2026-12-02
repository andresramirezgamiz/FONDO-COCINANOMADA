const { test, expect } = require('@playwright/test');
const path = require('path');
const { abrir } = require('./base');

// Fase 2 · Socios y acceso: la lista vive en fondo_socios (supabase/017); solo Andres la cambia; Andres siempre es socio
async function abrirSocios(page, usuario = 'Andres') {
  const errores = await abrir(page, usuario);
  await page.evaluate(() => { _modo = 'admin'; applyModo(); openTab('config'); });
  await page.waitForTimeout(300);
  await page.locator('.cfg-grp-h', { hasText: 'Socios' }).click();
  await page.waitForTimeout(300);
  return errores;
}
const nombresLogin = page => page.evaluate(() => [...document.querySelectorAll('#loginSocios .login-btn')].map(b => b.textContent));
const nombresChips = (page, id) => page.evaluate(i => [...document.querySelectorAll('#' + i + ' .chip')].map(c => c.textContent), id);

test.describe('Socios y acceso (Fase 2)', () => {
  test('sin cambios: los 3 socios de siempre en el inicio y en "¿Quién…?"', async ({ page }) => {
    const errores = await abrirSocios(page);
    expect(await nombresLogin(page)).toEqual(['Andres', 'Camila', 'Daniel']);
    for (const id of ['uEntrada', 'uSalida', 'uReg', 'uInsEntrada', 'uCompra', 'uVenta']) expect(await nombresChips(page, id)).toEqual(['Andres', 'Camila', 'Daniel']);
    expect(await page.evaluate(() => document.querySelector('#uVenta .chip.on').textContent)).toBe('Andres');
    expect(errores).toEqual([]);
  });

  test('agregar a alguien: aparece al entrar y en los registros, y se sube a la nube', async ({ page }) => {
    await abrirSocios(page);
    await page.fill('#socNombre', 'Mariana');
    await page.fill('#socCorreo', 'Mariana@Example.com ');
    await page.locator('#sociosEditor button', { hasText: 'Agregar' }).click();
    await page.waitForTimeout(300);
    const r = await page.evaluate(() => ({
      correo: SOCIO_EMAIL.Mariana, subido: (window.__filas.fondo_socios || []).flat().pop(),
      copia: JSON.parse(localStorage.getItem('fondo_socios')).some(x => x.nombre === 'Mariana'),
    }));
    expect(r.correo).toBe('mariana@example.com');
    expect(r.subido).toEqual({ email: 'mariana@example.com', nombre: 'Mariana', activo: true, orden: 3 });
    expect(r.copia).toBe(true);
    expect(await nombresLogin(page)).toEqual(['Andres', 'Camila', 'Daniel', 'Mariana']);
    expect(await nombresChips(page, 'uVenta')).toContain('Mariana');
  });

  test('no deja nombres repetidos, correos malos ni símbolos', async ({ page }) => {
    await abrirSocios(page);
    const r = await page.evaluate(() => {
      const intenta = (n, c) => { document.getElementById('socNombre').value = n; document.getElementById('socCorreo').value = c; socioAgregar(); };
      intenta('camila', 'otra@example.com'); intenta('Pedro', 'daniel@example.com'); intenta('Pedro', 'sin-arroba');
      intenta("Pe'dro<b>", 'pedro@example.com'); intenta('Andres', 'falso@example.com');
      socioRenombrar('camila@example.com', 'Daniel'); socioRenombrar('andres@example.com', 'Jefe');
      return { n: SOCIOS.length, subidos: (window.__filas.fondo_socios || []).length, andres: SOCIO_EMAIL.Andres };
    });
    expect(r).toEqual({ n: 3, subidos: 0, andres: 'andres@example.com' });
  });

  test('dar de baja y reactivar; Andres no se puede dar de baja; renombrar', async ({ page }) => {
    await abrirSocios(page);
    page.on('dialog', d => d.accept());
    const r = await page.evaluate(() => {
      socioActivo('daniel@example.com', false); socioActivo('andres@example.com', false);
      const baja = { daniel: !!SOCIO_EMAIL.Daniel, andres: !!SOCIO_EMAIL.Andres, boton: document.getElementById('sociosEditor').innerText.includes('Reactivar') };
      socioRenombrar('camila@example.com', 'Cami');
      return { baja, cami: SOCIO_EMAIL.Cami, camila: SOCIO_EMAIL.Camila || null };
    });
    expect(r.baja).toEqual({ daniel: false, andres: true, boton: true });
    expect(r.cami).toBe('camila@example.com');
    expect(r.camila).toBeNull();
    expect(await nombresLogin(page)).toEqual(['Andres', 'Cami']);
    await page.evaluate(() => socioActivo('daniel@example.com', true));
    expect(await nombresLogin(page)).toEqual(['Andres', 'Cami', 'Daniel']);
    await page.evaluate(() => socioSubir('daniel@example.com'));
    expect(await nombresLogin(page)).toEqual(['Andres', 'Daniel', 'Cami']);
  });

  test('la lista de la nube manda: si te cambian el nombre lo toma, si te dan de baja cierra tu sesión', async ({ page }) => {
    await abrirSocios(page, 'Camila');
    const lista = activoCamila => [
      { email: 'andres@example.com', nombre: 'Andres', activo: true, orden: 0 },
      { email: 'camila@example.com', nombre: 'Cami', activo: activoCamila, orden: 1 },
      { email: 'daniel@example.com', nombre: 'Daniel', activo: true, orden: 2 },
      { email: 'intruso@example.com', nombre: 'Andres', activo: true, orden: 3 }];
    const r = await page.evaluate(async (L) => {
      const viejo = _sb.from; _sb.from = t => t === 'fondo_socios' ? { select: () => ({ order: async () => ({ data: L, error: null }) }) } : viejo(t);
      window.__salio = false; doLogout = () => { window.__salio = true; };
      await cargarSocios();
      return { yo: S.activeUser, venta: document.querySelector('#uVenta .chip.on').textContent, andres: SOCIO_EMAIL.Andres };
    }, lista(true));
    expect(r).toEqual({ yo: 'Cami', venta: 'Cami', andres: 'andres@example.com' });
    await page.evaluate(async (L) => { _sb.from = t => ({ select: () => ({ order: async () => ({ data: L, error: null }) }) }); await cargarSocios(); }, lista(false));
    await page.waitForTimeout(2700);
    expect(await page.evaluate(() => window.__salio)).toBe(true);
  });

  test('sin el SQL 017 la app sigue con los socios de siempre y avisa', async ({ page }) => {
    await abrirSocios(page);
    const r = await page.evaluate(async () => {
      _sb.from = () => ({ select: () => ({ order: async () => ({ data: null, error: { message: 'relation "fondo_socios" does not exist' } }) }) });
      await cargarSocios(); renderSociosEditor();
      document.getElementById('sociosEditor').querySelector('input').value;
      socioActivo('daniel@example.com', false);
      return { nombres: Object.keys(SOCIO_EMAIL), aviso: document.getElementById('sociosEditor').innerText.includes('017_socios.sql'), editables: [...document.querySelectorAll('#sociosEditor input')].filter(i => !i.disabled).length };
    });
    expect(r).toEqual({ nombres: ['Andres', 'Camila', 'Daniel'], aviso: true, editables: 0 });
  });

  test('entrar con "¿No aparece tu nombre?": usa su correo y entra con el nombre de la lista', async ({ page }) => {
    await abrir(page);
    const r = await page.evaluate(async () => {
      document.getElementById('loginScreen').style.display = '';
      _sb.auth.signInWithPassword = async ({ email, password }) => ({ data: { user: { email } }, error: null });
      _sb.auth.signOut = async () => { window.__cerro = true; };
      const L = [{ email: 'andres@example.com', nombre: 'Andres', activo: true, orden: 0 }, { email: 'mariana@example.com', nombre: 'Mariana', activo: true, orden: 1 }];
      _sb.from = () => ({ select: () => ({ order: async () => ({ data: L, error: null }) }) });
      window.__entro = null; loginAs = n => { window.__entro = n; };
      pickSocio('__otro');
      const visible = getComputedStyle(document.getElementById('loginCorreo')).display !== 'none';
      document.getElementById('loginCorreo').value = 'Mariana@example.com'; document.getElementById('loginCode').value = '123456';
      await doLogin();
      const entro = window.__entro;
      window.__entro = null; pickSocio('__otro');
      document.getElementById('loginCorreo').value = 'nadie@example.com'; document.getElementById('loginCode').value = '123456';
      await doLogin();
      return { visible, entro, otro: window.__entro, cerro: !!window.__cerro, err: document.getElementById('loginErr').textContent };
    });
    expect(r).toMatchObject({ visible: true, entro: 'Mariana', otro: null, cerro: true });
    expect(r.err).toContain('no está activo');
  });

  test('los otros socios solo consultan', async ({ page }) => {
    await abrirSocios(page, 'Daniel');
    const r = await page.evaluate(() => {
      socioActivo('camila@example.com', false); socioRenombrar('camila@example.com', 'X');
      return { nombres: Object.keys(SOCIO_EMAIL), editables: [...document.querySelectorAll('#sociosEditor input, #sociosEditor button')].filter(i => !i.disabled).length, form: !!document.getElementById('socNombre') };
    });
    expect(r).toEqual({ nombres: ['Andres', 'Camila', 'Daniel'], editables: 0, form: false });
  });

  test('pantalla: botones grandes, nada se sale y capturas', async ({ page }) => {
    const errores = await abrirSocios(page);
    await page.locator('#sociosEditor details.ci-cat summary').click();
    await page.waitForTimeout(200);
    const r = await page.evaluate(() => ({
      chicos: [...document.querySelectorAll('#sociosEditor button, #sociosEditor input, #sociosEditor summary')].filter(e => e.offsetParent && e.getBoundingClientRect().height < 44).map(e => e.outerHTML.slice(0, 60)),
      desborda: [...document.querySelectorAll('#sociosEditor *')].filter(e => e.offsetParent && e.getBoundingClientRect().right > innerWidth + 1).length,
    }));
    expect(r.chicos).toEqual([]);
    expect(r.desborda).toBe(0);
    await page.locator('#sociosEditor').scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(__dirname, 'capturas', 'config-socios.png') });
    await page.evaluate(() => { const l = document.getElementById('loginScreen'); l.classList.remove('fade-out'); l.style.display = 'flex'; pickSocio('__otro'); });
    await page.waitForTimeout(200);
    const login = await page.evaluate(() => [...document.querySelectorAll('#loginScreen button, #loginScreen input')].filter(e => e.offsetParent && e.getBoundingClientRect().height < 44).length);
    expect(login).toBe(0);
    await page.screenshot({ path: path.join(__dirname, 'capturas', 'login-socios.png') });
    expect(errores).toEqual([]);
  });
});
