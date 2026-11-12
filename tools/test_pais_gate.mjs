// Test del componente assets/js/pais-gate.js (2026-11-10). Sin dependencias:
//   node --test tools/test_pais_gate.mjs
// Comprueba la lógica PURA (PaisGate.evaluar): el botón de pago solo se activa cuando
// todo está correcto, y una opción puede salir como «consultar» en vez de pago.
// Además, que contratar.html conecta el componente a los 3 productos de Audio a Libro.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
globalThis.window = globalThis;
await import(join(RAIZ, "assets/js/pais-gate.js"));
const { evaluar, paises, ISO } = globalThis.PaisGate;

const TER = [
  { v: "peninsula", t: "Península", ok: true }, { v: "baleares", t: "Islas Baleares", ok: true },
  { v: "canarias", t: "Islas Canarias", ok: false }, { v: "ceuta", t: "Ceuta", ok: false },
  { v: "melilla", t: "Melilla", ok: false },
];
const LINKS = { digital: "https://buy.stripe.com/DIG", envio: "https://buy.stripe.com/ENV", recogida: "" };

// Config con papel (como la rama de papel): digital / papel + envío / recogida «consultar».
function cfg({ recogidaPagable = false } = {}) {
  return {
    paisesPermitidos: ["ES"], territorios: TER, msgPais: "solo España", msgTerritorio: "no disponible",
    opciones: [
      { id: "papel", tipo: "casilla", texto: "Lo quiero también en papel (tapa blanda)" },
      { id: "entrega", tipo: "radio", texto: "Entrega del libro en papel", si: (e) => !!e.papel,
        valores: [{ v: "envio", t: "Envío a domicilio (15 €)" }, { v: "recogida", t: "Recogida en papelería" }] },
    ],
    casillas: ["particular", "mayor", "condiciones", "inmediato"].map((id) => ({ id, html: id }))
      .concat([{ id: "personalizado", html: "e", si: (e) => !!e.papel }]),
    destino(e) {
      if (!e.papel) return { pagar: LINKS.digital };
      if (e.entrega === "envio") return { pagar: LINKS.envio };
      if (e.entrega === "recogida") {
        return recogidaPagable ? { pagar: "https://buy.stripe.com/REC" } : { consultar: { html: "Próximamente" } };
      }
      return null;
    },
  };
}
const TODAS = { particular: true, mayor: true, condiciones: true, inmediato: true };

test("lista ISO completa, en español y con España arriba", () => {
  assert.equal(ISO.length, 249);
  assert.equal(new Set(ISO).size, 249);
  const p = paises();
  assert.equal(p[0].v, "ES");
  assert.equal(p.length, 249);
});

test("sin país o con país distinto de España: botón desactivado", () => {
  assert.equal(evaluar(cfg(), {}).ok, false);
  for (const pais of ["FR", "PT", "AD", "US", "GI"]) {
    const r = evaluar(cfg(), { pais, casillas: TODAS });
    assert.equal(r.ok, false);
    assert.equal(r.bloqueo, "pais");
    assert.equal(r.motivo, "solo España");
  }
});

test("España sin territorio, o Canarias/Ceuta/Melilla: bloqueado", () => {
  assert.equal(evaluar(cfg(), { pais: "ES", casillas: TODAS }).ok, false);
  for (const territorio of ["canarias", "ceuta", "melilla", "inventado"]) {
    const r = evaluar(cfg(), { pais: "ES", territorio, casillas: TODAS });
    assert.equal(r.ok, false);
    assert.equal(r.bloqueo, "territorio");
  }
});

test("Península/Baleares: el botón solo se activa con las 4 casillas", () => {
  for (const territorio of ["peninsula", "baleares"]) {
    const base = { pais: "ES", territorio };
    for (const falta of Object.keys(TODAS)) {
      const casillas = { ...TODAS, [falta]: false };
      assert.equal(evaluar(cfg(), { ...base, casillas }).ok, false, falta);
    }
    const r = evaluar(cfg(), { ...base, casillas: TODAS });
    assert.equal(r.ok, true);
    assert.equal(r.destino, LINKS.digital);
  }
});

test("papel: exige elegir la entrega y la casilla e); envío → link de envío", () => {
  const base = { pais: "ES", territorio: "peninsula", papel: true };
  assert.equal(evaluar(cfg(), { ...base, casillas: TODAS }).ok, false);                       // sin entrega
  assert.equal(evaluar(cfg(), { ...base, entrega: "envio", casillas: TODAS }).ok, false);     // sin e)
  const r = evaluar(cfg(), { ...base, entrega: "envio", casillas: { ...TODAS, personalizado: true } });
  assert.equal(r.ok, true);
  assert.equal(r.destino, LINKS.envio);
});

test("recogida apagada: «consultar», nunca botón de pago", () => {
  const e = { pais: "ES", territorio: "peninsula", papel: true, entrega: "recogida",
              casillas: { ...TODAS, personalizado: true } };
  const r = evaluar(cfg(), e);
  assert.equal(r.ok, false);
  assert.ok(r.consultar);
  assert.equal(r.destino, undefined);
  const r2 = evaluar(cfg({ recogidaPagable: true }), e);
  assert.equal(r2.ok, true);
  assert.equal(r2.destino, "https://buy.stripe.com/REC");
});

test("sin destino (link vacío) no se puede pagar", () => {
  const c = cfg();
  c.destino = () => null;
  assert.equal(evaluar(c, { pais: "ES", territorio: "peninsula", casillas: TODAS }).ok, false);
});

test("contratar.html conecta el componente a Audio a Libro (y a nada más)", () => {
  const h = readFileSync(join(RAIZ, "contratar.html"), "utf8");
  assert.match(h, /<script src="assets\/js\/pais-gate\.js"><\/script>/);
  assert.match(h, /<link rel="stylesheet" href="assets\/css\/pais-gate\.css">/);
  assert.equal((h.match(/gate: "audiolibro"/g) || []).length, 3);
  assert.match(h, /<noscript>[\s\S]*#ct-pagar[\s\S]*<\/noscript>/);
  for (const [t, ok] of [["peninsula", true], ["baleares", true], ["canarias", false], ["ceuta", false], ["melilla", false]]) {
    assert.match(h, new RegExp(`v: "${t}", t: "[^"]+", ok: ${ok}`), t);
  }
  assert.match(h, /PENDIENTE DATCON/);
  const js = readFileSync(join(RAIZ, "assets/js/pais-gate.js"), "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");   // solo código, sin comentarios
  assert.doesNotMatch(js, /localStorage|sessionStorage|document\.cookie|fetch\(|XMLHttpRequest|sendBeacon/);
});

test("rama papel: contratar.html con los 6 links de papel cargados (11/11) y recogida tras la sonda", () => {
  const h = readFileSync(join(RAIZ, "contratar.html"), "utf8");
  // 11/11: cargados por activar_audiolibro_fisico_stripe.py (envío como línea, sin shipping rate).
  assert.match(h, /^\s*papel: true,\s*\/\/ AAL_PAPEL$/m);
  assert.match(h, /^\s*recogida: true,\s*\/\/ AAL_RECOGIDA$/m);
  const LINKS = {
    EBOOK: ["14A5kDc5r6vx4SCcjmbEA0N", "00w3cv3yV6vxetcabebEA0K"],
    LIBRO: ["aFa3cv9Xj2fhacW6Z2bEA0O", "14AdR9fhD1bdbh05UYbEA0L"],
    PREMIUM: ["3cIeVd7Pb9HJgBk5UYbEA0P", "bJedR99Xj0793Oy5UYbEA0M"],
  };
  for (const [k, [env, rec]] of Object.entries(LINKS)) {
    assert.match(h, new RegExp(`link_envio: "https://buy\\.stripe\\.com/${env}",\\s*// AAL_LINK_${k}_ENVIO`), k);
    assert.match(h, new RegExp(`link_recogida: "https://buy\\.stripe\\.com/${rec}"\\s*// AAL_LINK_${k}_RECOGIDA`), k);
  }
  // la recogida solo se abre si la sonda del servidor da 200 (AUDIOLIBRO_RECOGIDA_ENABLED)
  assert.match(h, /AAL\.recogida && prod\.link_recogida && recogidaAbierta/);
  assert.match(h, /recogidaAbierta = r\.status === 200/);
  // 12/11 (flecos finales): la recogida sale a la vez que lo demás; sin «próximamente». Este texto solo
  // sale si la sonda falla (red de seguridad), nunca como botón de pago.
  assert.match(h, /Recogida en papelería: ahora mismo no se puede pagar desde aquí\. Escríbenos: /);
  assert.doesNotMatch(h, /próximamente<\/strong>/i);
  assert.match(h, /href="tel:\+34743088655"/);
  assert.match(h, /href="https:\/\/wa\.me\/34743088655"/);
  assert.doesNotMatch(h, /_fisico: \{/);                                  // diseño viejo fuera
  assert.doesNotMatch(h, /29,99 € papel|6,99 €/);
  for (const [sup, tot] of [["3,50", "98,49"], ["5,00", "169,99"], ["10,00", "324,99"]]) {
    assert.match(h, new RegExp(`papel_eur: "${sup}", total_envio: "${tot}"`));
  }
  // 12/11: «gratis» solo en la ficha que pinta la API (recogida-punto.js), no escrito en contratar.html.
  const recogidaGratis = /recogida[^.]{0,40}gratis/i;
  assert.doesNotMatch(h, recogidaGratis);
});
