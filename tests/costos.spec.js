const { test, expect } = require('@playwright/test');
const { abrir } = require('./base');

test.describe('Costeo y recetas', () => {
  test('cada baguette tiene costo y todos sus componentes cuestan', async ({ page }) => {
    await abrir(page);
    const r = await page.evaluate(() => Object.keys(BAG_NAMES).map(k => ({ k, total: baguetteCost(k), filas: baguetteCostBreakdown(k).map(f => ({ n: f.n, cost: f.cost })) })));
    for (const b of r) {
      expect(b.total, b.k).toBeGreaterThan(30);
      expect(b.total, b.k).toBeLessThan(200);
      for (const f of b.filas) expect(Number.isFinite(f.cost) && f.cost >= 0, `${b.k} · ${f.n}`).toBe(true);
    }
  });

  test('el costeo sale de la receta: mismas proporciones en Recetario y costeo', async ({ page }) => {
    await abrir(page);
    const dif = await page.evaluate(() => {
      const out = [];
      ['aupoivre', 'salsavodka', 'cebolla', 'colmorada', 'pulledporkbase', 'cebollafrita'].forEach(rk => {
        const base = R[rk].ing[0].a;
        RECIPE_INSUMOS[rk].forEach(i => {
          const ing = R[rk].ing.find(x => (PRICE_ALIAS[x.k] || x.k) === i.id && (x.u === 'g' || x.u === 'ml'));
          if (ing && Math.abs(ing.a / base - i.ratio) > 1e-9) out.push(rk + ':' + i.id);
        });
      });
      return out;
    });
    expect(dif).toEqual([]);
  });

  test('ningún paso deja cantidades sin calcular y todo escala al doble', async ({ page }) => {
    await abrir(page);
    const r = await page.evaluate(() => {
      const malos = [];
      Object.keys(R).forEach(rk => {
        S.currentRec = rk; S.scaleFactor = 2; S.guide.recKey = rk;
        S.guide.scaledIng = R[rk].ing.map(i => ({ ...i, scaled: Math.round(i.a * 2 * 10) / 10 }));
        R[rk].steps.forEach((s, n) => { S.guide.step = n; renderStep(); if (/\{[a-z_*0-9.]+\}/.test(document.getElementById('guideOverlay').innerText)) malos.push(rk + ' paso ' + (n + 1)); });
      });
      const ver = (rk, paso, re) => { S.guide.recKey = rk; S.scaleFactor = 2; S.guide.scaledIng = R[rk].ing.map(i => ({ ...i, scaled: i.a * 2 })); S.guide.step = paso; renderStep(); return (document.getElementById('guideOverlay').innerText.match(re) || [''])[0]; };
      return { malos, caldo: ver('caldo', 5, /Deben quedar[^.]*/), mayo: ver('mayoajneg', 0, /\(~[^)]*\)/) };
    });
    expect(r.malos).toEqual([]);
    expect(r.caldo).toContain('2,001');     // 1,000 ml a 1x → el doble
    expect(r.mayo).toContain('473');        // un cuarto de 1,890 g
  });

  test('rendimientos medidos: pulled pork, col lombarda y pollo', async ({ page }) => {
    await abrir(page);
    const r = await page.evaluate(() => ({ pp: rindeReceta('pulledporkbase'), col: rindeReceta('colmorada'), pollo: rindeReceta('polloempanizado'), polloKg: costPerGRecipe('pollo') * 1000, pechuga: insFifoPrecio('pechuga_pollo') }));
    expect(r.pp).toBe(900); expect(r.col).toBe(3700); expect(r.pollo).toBe(600);
    expect(r.polloKg).toBeGreaterThan(r.pechuga);   // el pollo empanizado no puede costar menos que la pechuga cruda
  });

  test('la venta descuenta producto preparado y los extras tienen gramaje', async ({ page }) => {
    await abrir(page);
    const r = await page.evaluate(() => { const c = consumoVenta({ vodka: 2, extra_salsavodka: 1, extra_mantequilla: 1, papas_poivre: 1 }); return { prod: c.prod, sinGramaje: c.sinGramaje, pan: c.directo.pan }; });
    expect(r.sinGramaje).toEqual([]);
    expect(r.prod.salsavodka).toBe(80 * 2 + 50);
    expect(r.prod.mantequillaentrecot).toBe(40);
    expect(r.prod.aupoivre).toBe(50);
    expect(r.prod.pollo).toBe(90 * 2);
    expect(r.pan).toBe(2);
  });
});

test.describe('Cotizador', () => {
  test('mayoreo: descuento por volumen, IVA, anticipo y resto', async ({ page }) => {
    await abrir(page);
    const r = await page.evaluate(() => {
      const x = cotCfg(); x.tiers = [{ desde: 20, desc: 5 }, { desde: 50, desc: 10 }]; x.mayoreo = { entrecot: 200 }; S.cotCfg = x;
      const c = cot(); c.tipo = 'mayoreo'; c.items = { entrecot: 30 }; c.precios = {}; c.desc = ''; c.envio = 100; c.factura = true;
      const m = cotCalc(); c.tipo = 'menudeo'; const d = cotCalc();
      return { m, directo: getSalePrice('entrecot', 'base'), menSub: d.sub, menAnt: d.ant, menDesc: d.desc };
    });
    expect(r.m.sub).toBe(6000);                 // 30 × $200 de mayoreo
    expect(r.m.descPct).toBe(5); expect(r.m.descVol).toBe(true);
    expect(r.m.iva).toBeCloseTo((6000 - 300 + 100) * 0.16, 2);
    expect(r.m.total).toBeCloseTo(5800 * 1.16, 2);
    expect(r.m.ant).toBeCloseTo(r.m.total * 0.30, 2);
    expect(r.m.resto).toBeCloseTo(r.m.total * 0.70, 2);
    expect(r.menSub).toBe(30 * r.directo);      // menudeo usa el precio directo, sin descuento ni anticipo
    expect(r.menDesc).toBe(0); expect(r.menAnt).toBe(0);
  });
});
