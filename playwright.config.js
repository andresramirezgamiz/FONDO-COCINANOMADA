// Pruebas de FONDO: sirve index.html en local y lo abre a tamaño de celular. No toca Supabase (ver tests/base.js).
const { defineConfig } = require('@playwright/test');
module.exports = defineConfig({
  testDir: './tests',
  timeout: 60000,
  workers: 1,
  reporter: [['list']],
  use: { baseURL: 'http://127.0.0.1:5179', viewport: { width: 375, height: 812 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'es-MX', timezoneId: 'America/Mexico_City' },
  webServer: { command: 'node tests/servidor.js', url: 'http://127.0.0.1:5179/index.html', reuseExistingServer: true, timeout: 20000 },
});
