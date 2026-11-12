// Test de assets/js/pap-ref.js (2026-11-11, QR de la papelería). Sin dependencias:
//   node --test tools/test_pap_ref.mjs
// Cada caso carga el script en un «navegador» falso (vm) con su URL y su almacenamiento.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import vm from "node:vm";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
const SRC = readFileSync(join(RAIZ, "assets/js/pap-ref.js"), "utf8");
const LINK = "https://buy.stripe.com/14AdR9fhD1bdbh05UYbEA0L";

function almacen(roto = false) {
  const m = new Map();
  return {
    m,
    getItem: (k) => { if (roto) throw new Error("SecurityError"); return m.has(k) ? m.get(k) : null; },
    setItem: (k, v) => { if (roto) throw new Error("SecurityError"); m.set(k, String(v)); },
  };
}

function navegador(href, { sesion = almacen(), local = almacen(), enlaces = [] } = {}) {
  const as = enlaces.map((h) => ({ h, getAttribute: () => as_h(h), setAttribute(_, v) { this.h = v; } }));
  function as_h(h) { return h; }
  for (const a of as) a.getAttribute = function () { return this.h; };
  const doc = { readyState: "complete", addEventListener() {}, querySelectorAll: () => as };
  const loc = new URL(href);
  const ctx = { URL, sessionStorage: sesion, localStorage: local, document: doc,
                location: { href, origin: loc.origin } };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(SRC, ctx);
  return { AALPap: ctx.AALPap, sesion, local, enlaces: as };
}

test("un ?pap= válido se guarda y va al pago como client_reference_id", () => {
  const n = navegador("https://arquitectodigital.io/audio-libro.html?pap=PAP-G9KQ");
  assert.equal(n.AALPap.codigo(), "PAP-G9KQ");
  assert.equal(n.sesion.m.get("aal_pap"), "PAP-G9KQ");
  assert.equal(n.AALPap.conRef(LINK), LINK + "?client_reference_id=PAP-G9KQ");
});

test("se mantiene al navegar a contratar.html (misma sesión, sin ?pap)", () => {
  const s = almacen();
  navegador("https://arquitectodigital.io/audio-libro.html?pap=PAP-G9KQ", { sesion: s });
  const n2 = navegador("https://arquitectodigital.io/contratar.html?p=libro", { sesion: s });
  assert.equal(n2.AALPap.conRef(LINK), LINK + "?client_reference_id=PAP-G9KQ");
});

test("un código con formato inválido se ignora (y no pisa uno válido)", () => {
  for (const malo of ["PAP-0O1I", "PAP-G9K", "XAP-G9KQ", "PAP-G9KQ1", "<script>", "PAP-G9KQ%3Cx"]) {
    const n = navegador("https://arquitectodigital.io/audio-libro.html?pap=" + malo);
    assert.equal(n.AALPap.codigo(), null, malo);
    assert.equal(n.AALPap.conRef(LINK), LINK, malo);
  }
  const s = almacen();
  navegador("https://arquitectodigital.io/audio-libro.html?pap=PAP-G9KQ", { sesion: s });
  const n = navegador("https://arquitectodigital.io/audio-libro.html?pap=PAP-0000", { sesion: s });
  assert.equal(n.AALPap.codigo(), "PAP-G9KQ");
});

test("minúsculas o espacios del QR se normalizan", () => {
  const n = navegador("https://arquitectodigital.io/audio-libro.html?pap=%20pap-g9kq%20");
  assert.equal(n.AALPap.codigo(), "PAP-G9KQ");
});

test("sin código, los enlaces de pago no cambian; solo se toca buy.stripe.com", () => {
  const n = navegador("https://arquitectodigital.io/contratar.html?p=libro");
  assert.equal(n.AALPap.conRef(LINK), LINK);
  const m = navegador("https://arquitectodigital.io/audio-libro.html?pap=PAP-G9KQ");
  assert.equal(m.AALPap.conRef("https://evil.example/pay"), "https://evil.example/pay");
  assert.equal(m.AALPap.conRef("#"), "#");
});

test("sin sessionStorage usa localStorage", () => {
  const n = navegador("https://arquitectodigital.io/audio-libro.html?pap=PAP-G9KQ", { sesion: almacen(true) });
  assert.equal(n.local.m.get("aal_pap"), "PAP-G9KQ");
  assert.equal(n.AALPap.conRef(LINK), LINK + "?client_reference_id=PAP-G9KQ");
});

test("sin ningún almacenamiento, el código viaja en los enlaces internos", () => {
  const n = navegador("https://arquitectodigital.io/audio-libro.html?pap=PAP-G9KQ", {
    sesion: almacen(true), local: almacen(true),
    enlaces: ["/contratar.html?p=libro", "/audio-libro-condiciones.html", "https://wa.me/34743088655", "#precios"] });
  assert.deepEqual(n.enlaces.map((a) => a.h), [
    "/contratar.html?p=libro&pap=PAP-G9KQ", "/audio-libro-condiciones.html?pap=PAP-G9KQ",
    "https://wa.me/34743088655", "#precios"]);
  assert.equal(n.AALPap.conRef(LINK), LINK + "?client_reference_id=PAP-G9KQ");
});

test("contratar.html, audio-libro.html y las condiciones cargan pap-ref.js; el pago pasa por conRef", () => {
  const c = readFileSync(join(RAIZ, "contratar.html"), "utf8");
  assert.match(c, /<script src="assets\/js\/pap-ref\.js"><\/script>/);
  assert.match(c, /PaisGate\.montar\(caja, conRefPap\(g\.cfg\(prod, pagar\)\)\)/);
  assert.match(c, /AALPap\.conRef\(d\.pagar\)/);
  for (const f of ["audio-libro.html", "audio-libro-condiciones.html"]) {
    assert.match(readFileSync(join(RAIZ, f), "utf8"), /<script defer src="assets\/js\/pap-ref\.js"><\/script>/, f);
  }
});
