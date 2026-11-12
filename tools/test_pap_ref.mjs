// Test de assets/js/pap-ref.js (QR de la papelería; 11/11, rehecho el 12/11). Sin dependencias:
//   node --test tools/test_pap_ref.mjs
// Cada caso carga el script en un «navegador» falso (vm) con su URL, su almacenamiento y sus enlaces.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import vm from "node:vm";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
const SRC = readFileSync(join(RAIZ, "assets/js/pap-ref.js"), "utf8");
const LINK = "https://buy.stripe.com/14AdR9fhD1bdbh05UYbEA0L";
const WEB = "https://arquitectodigital.io";

function almacen(roto = false) {
  const m = new Map();
  return {
    m,
    getItem: (k) => { if (roto) throw new Error("SecurityError"); return m.has(k) ? m.get(k) : null; },
    setItem: (k, v) => { if (roto) throw new Error("SecurityError"); m.set(k, String(v)); },
  };
}

function enlace(h) {
  return { h, getAttribute() { return this.h; }, setAttribute(_, v) { this.h = v; },
           closest() { return this; } };
}

function navegador(href, { sesion = almacen(), local = almacen(), enlaces = [], src = SRC, ahora } = {}) {
  const as = enlaces.map(enlace);
  const oyentes = {};
  const doc = { readyState: "complete", addEventListener(t, f) { oyentes[t] = f; },
                querySelectorAll: () => as };
  const loc = new URL(href);
  const ctx = { URL, JSON, sessionStorage: sesion, localStorage: local, document: doc,
                location: { href, origin: loc.origin } };
  if (ahora !== undefined) ctx.Date = { now: () => ahora };
  else ctx.Date = Date;
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(src, ctx);
  const clic = (h) => { const a = enlace(h); oyentes.click({ target: a }); return a.h; };
  return { AALPap: ctx.AALPap, sesion, local, enlaces: as, clic };
}

// Todos los enlaces internos que hay en las páginas de Audio a Libro (ficha, contratar,
// condiciones, activar, FAQ y menú) + los que NO se tocan (externos, tel, mailto, anclas, ficheros).
const ENLACES = [
  "/contratar.html?p=libro", "contratar.html?p=premium", "/audio-libro-condiciones.html",
  "audio-libro-activar.html", "/audio-libro.html#faq", "/#contacto", "/", "/cenit/", "/chatbot.html",
  "https://arquitectodigital.io/privacidad.html",
  "https://wa.me/34743088655", "tel:+34743088655", "mailto:daniel@arquitectodigital.io", "#precios",
  "/sitemap.xml", "/assets/folleto.pdf", "https://api.arquitectodigital.io/audioalibro", LINK];
const ESPERADOS = [
  "/contratar.html?p=libro&pap=PAP-G9KQ", "/contratar.html?p=premium&pap=PAP-G9KQ",
  "/audio-libro-condiciones.html?pap=PAP-G9KQ", "/audio-libro-activar.html?pap=PAP-G9KQ",
  "/audio-libro.html?pap=PAP-G9KQ#faq", "/?pap=PAP-G9KQ#contacto", "/?pap=PAP-G9KQ", "/cenit/?pap=PAP-G9KQ",
  "/chatbot.html?pap=PAP-G9KQ", "/privacidad.html?pap=PAP-G9KQ",
  "https://wa.me/34743088655", "tel:+34743088655", "mailto:daniel@arquitectodigital.io", "#precios",
  "/sitemap.xml", "/assets/folleto.pdf", "https://api.arquitectodigital.io/audioalibro", LINK];

test("un ?pap= válido se guarda en sessionStorage y va al pago como client_reference_id", () => {
  const n = navegador(WEB + "/audio-libro.html?pap=PAP-G9KQ");
  assert.equal(n.AALPap.codigo(), "PAP-G9KQ");
  assert.equal(n.sesion.m.get("aal_pap"), "PAP-G9KQ");
  assert.equal(n.AALPap.conRef(LINK), LINK + "?client_reference_id=PAP-G9KQ");
});

test("propagación por URL: TODOS los enlaces internos llevan ?pap= (con almacenamiento también)", () => {
  const n = navegador(WEB + "/audio-libro.html?pap=PAP-G9KQ", { enlaces: ENLACES });
  assert.deepEqual(n.enlaces.map((a) => a.h), ESPERADOS);
});

test("sin ningún almacenamiento: el código sigue en los enlaces y en el pago", () => {
  const n = navegador(WEB + "/audio-libro.html?pap=PAP-G9KQ",
    { sesion: almacen(true), local: almacen(true), enlaces: ENLACES });
  assert.deepEqual(n.enlaces.map((a) => a.h), ESPERADOS);
  assert.equal(n.AALPap.conRef(LINK), LINK + "?client_reference_id=PAP-G9KQ");
  // y en la página siguiente llega por la URL (sin almacenamiento)
  const n2 = navegador(WEB + n.enlaces[0].h, { sesion: almacen(true), local: almacen(true) });
  assert.equal(n2.AALPap.conRef(LINK), LINK + "?client_reference_id=PAP-G9KQ");
});

test("navegación de varias páginas: ficha → condiciones → ficha → contratar → pago", () => {
  let n = navegador(WEB + "/audio-libro.html?pap=PAP-G9KQ", { sesion: almacen(true), enlaces: ENLACES });
  for (const destino of ["/audio-libro-condiciones.html", "/audio-libro.html", "/contratar.html?p=libro"]) {
    const h = n.enlaces.find((a) => a.h.startsWith(destino.split("?")[0] + "?") || a.h === destino);
    const sig = ENLACES.map((e) => e);           // la página siguiente tiene los mismos enlaces
    n = navegador(WEB + n.AALPap.conPap(destino), { sesion: almacen(true), enlaces: sig });
    assert.ok(h, destino);
    assert.equal(n.AALPap.codigo(), "PAP-G9KQ", destino);
  }
  assert.equal(n.AALPap.conRef(LINK), LINK + "?client_reference_id=PAP-G9KQ");
});

test("se mantiene en la misma pestaña sin ?pap (sessionStorage): p. ej. al volver de Stripe a activar", () => {
  const s = almacen();
  navegador(WEB + "/audio-libro.html?pap=PAP-G9KQ", { sesion: s });
  const n2 = navegador(WEB + "/audio-libro-activar.html?session_id=cs_test_x", { sesion: s });
  assert.equal(n2.AALPap.codigo(), "PAP-G9KQ");
});

test("un código con formato inválido se ignora: ni se guarda, ni se propaga, ni pisa uno válido", () => {
  for (const malo of ["PAP-0O1I", "PAP-G9K", "XAP-G9KQ", "PAP-G9KQ1", "<script>", "PAP-G9KQ%3Cx", ""]) {
    const n = navegador(WEB + "/audio-libro.html?pap=" + malo, { enlaces: ["/contratar.html?p=libro"] });
    assert.equal(n.AALPap.codigo(), null, malo);
    assert.equal(n.AALPap.conRef(LINK), LINK, malo);
    assert.deepEqual(n.enlaces.map((a) => a.h), ["/contratar.html?p=libro"], malo);
    assert.equal(n.sesion.m.size, 0, malo);
  }
  const s = almacen();
  navegador(WEB + "/audio-libro.html?pap=PAP-G9KQ", { sesion: s });
  const n = navegador(WEB + "/audio-libro.html?pap=PAP-0000", { sesion: s, enlaces: ["/contratar.html"] });
  assert.equal(n.AALPap.codigo(), "PAP-G9KQ");
  assert.deepEqual(n.enlaces.map((a) => a.h), ["/contratar.html?pap=PAP-G9KQ"]);
});

test("minúsculas o espacios del QR se normalizan", () => {
  const n = navegador(WEB + "/audio-libro.html?pap=%20pap-g9kq%20");
  assert.equal(n.AALPap.codigo(), "PAP-G9KQ");
});

test("sin código, ni los enlaces ni el pago cambian; solo se toca buy.stripe.com", () => {
  const n = navegador(WEB + "/contratar.html?p=libro", { enlaces: ["/audio-libro.html", "/"] });
  assert.equal(n.AALPap.conRef(LINK), LINK);
  assert.deepEqual(n.enlaces.map((a) => a.h), ["/audio-libro.html", "/"]);
  const m = navegador(WEB + "/audio-libro.html?pap=PAP-G9KQ");
  assert.equal(m.AALPap.conRef("https://evil.example/pay"), "https://evil.example/pay");
  assert.equal(m.AALPap.conRef("#"), "#");
});

test("enlaces que se pintan después: se marcan al hacer clic", () => {
  const n = navegador(WEB + "/contratar.html?p=libro&pap=PAP-G9KQ");
  assert.equal(n.clic("/audio-libro-condiciones.html"), "/audio-libro-condiciones.html?pap=PAP-G9KQ");
  assert.equal(n.clic("https://wa.me/34743088655"), "https://wa.me/34743088655");
  // un ?pap= distinto en el enlace se corrige al del cliente
  assert.equal(n.clic("/audio-libro.html?pap=PAP-ZZZZ"), "/audio-libro.html?pap=PAP-G9KQ");
});

test("localStorage (más de una sesión) APAGADO: no se guarda nada aunque falle sessionStorage", () => {
  const local = almacen();
  const n = navegador(WEB + "/audio-libro.html?pap=PAP-G9KQ", { sesion: almacen(true), local });
  assert.equal(n.AALPap.PERSISTIR_DIAS, 0);
  assert.equal(local.m.size, 0);
  // una visita otro día (pestaña nueva, sin ?pap) no recupera el código
  local.m.set("aal_pap", JSON.stringify({ c: "PAP-G9KQ", hasta: Date.now() + 1e9 }));
  const n2 = navegador(WEB + "/audio-libro.html", { local });
  assert.equal(n2.AALPap.codigo(), null);
});

test("localStorage PREPARADO: con PERSISTIR_DIAS=30 dura 30 días y luego caduca", () => {
  const src30 = SRC.replace("var PERSISTIR_DIAS = 0;", "var PERSISTIR_DIAS = 30;");
  assert.notEqual(src30, SRC);
  const local = almacen();
  const t0 = 1_800_000_000_000;
  navegador(WEB + "/audio-libro.html?pap=PAP-G9KQ", { local, src: src30, ahora: t0 });
  const guardado = JSON.parse(local.m.get("aal_pap"));
  assert.equal(guardado.c, "PAP-G9KQ");
  assert.equal(guardado.hasta, t0 + 30 * 864e5);
  const otroDia = navegador(WEB + "/audio-libro.html", { local, src: src30, ahora: t0 + 29 * 864e5 });
  assert.equal(otroDia.AALPap.codigo(), "PAP-G9KQ");
  const caducado = navegador(WEB + "/audio-libro.html", { local, src: src30, ahora: t0 + 31 * 864e5 });
  assert.equal(caducado.AALPap.codigo(), null);
  local.m.set("aal_pap", JSON.stringify({ c: "PAP-0O1I", hasta: t0 + 1e12 }));
  assert.equal(navegador(WEB + "/audio-libro.html", { local, src: src30, ahora: t0 }).AALPap.codigo(), null);
});

test("ficha, contratar, condiciones y activar cargan pap-ref.js; el pago pasa por conRef", () => {
  const c = readFileSync(join(RAIZ, "contratar.html"), "utf8");
  assert.match(c, /<script src="assets\/js\/pap-ref\.js"><\/script>/);
  assert.match(c, /PaisGate\.montar\(caja, conRefPap\(g\.cfg\(prod, pagar\)\)\)/);
  assert.match(c, /AALPap\.conRef\(d\.pagar\)/);
  for (const f of ["audio-libro.html", "audio-libro-condiciones.html", "audio-libro-activar.html"]) {
    assert.match(readFileSync(join(RAIZ, f), "utf8"), /<script defer src="assets\/js\/pap-ref\.js"><\/script>/, f);
  }
});

test("activar: pregunta el código solo si el servidor lo pide, relleno con el del QR", () => {
  const h = readFileSync(join(RAIZ, "audio-libro-activar.html"), "utf8");
  assert.match(h, /¿Te lo recomendó una papelería\? Escribe su código \(opcional\)/);
  assert.match(h, /id="aal-pap" style="display:none;"/);
  assert.match(h, /preguntar: true/);
  assert.match(h, /preguntado \? \{codigo_papeleria: papCod\.value\.trim\(\)\} : \{\}/);
  assert.match(h, /d\.pregunta_codigo/);
  assert.match(h, /AALPap\.codigo\(\)/);
});

test("textos: la papelería no sube audios", () => {
  for (const f of ["audio-libro.html", "audio-libro-condiciones.html"]) {
    const t = readFileSync(join(RAIZ, f), "utf8");
    assert.doesNotMatch(t, /papeler[ií]a puede subir|sube tus audios por ti|encargados a través de una papelería/i, f);
  }
  assert.match(readFileSync(join(RAIZ, "audio-libro.html"), "utf8"), /Tus audios los\s+subes tú, desde tu portal/);
});
