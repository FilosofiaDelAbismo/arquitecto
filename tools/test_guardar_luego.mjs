// Test de assets/js/guardar-luego.js («¿Lo dejas para luego?», Audio a Libro, 06/12/2026). Sin dependencias:
//   node --test tools/test_guardar_luego.mjs
// La caja sale SOLO con ?pap= válido; sus 3 botones llevan el enlace con su ?pap=; y ese enlace, abierto OTRO
// DÍA en un navegador sin nada guardado, lleva el código hasta el client_reference_id del pago de Stripe
// (pap-ref.js en audio-libro → «Lo quiero» → contratar.html → conRefPap). No guarda nada en el aparato.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import vm from "node:vm";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
const SRC = readFileSync(join(RAIZ, "assets/js/guardar-luego.js"), "utf8");
const PAP = readFileSync(join(RAIZ, "assets/js/pap-ref.js"), "utf8");
const FICHA = readFileSync(join(RAIZ, "audio-libro.html"), "utf8");
const CONTRATAR = readFileSync(join(RAIZ, "contratar.html"), "utf8");
const WEB = "https://arquitectodigital.io";
const LINKS = ["https://buy.stripe.com/5kQ4gzfhDcTV0Cm4QUbEA0F", "https://buy.stripe.com/fZu8wP4CZ4np1Gq3MQbEA0G",
               "https://buy.stripe.com/14A5kDc5r6vx4SCcjmbEA0N"];

// almacenamiento que FALLA si alguien lo toca (para demostrar que la caja no guarda nada)
function vigilado() {
  const usos = [];
  const f = (n) => (...a) => { usos.push([n, ...a]); throw new Error("no se debe usar: " + n); };
  return { usos, getItem: f("getItem"), setItem: f("setItem"), removeItem: f("removeItem") };
}

function elemento(id) {
  const oyentes = {};
  return { id, hidden: id === "aal-guardar" || id === "aal-guardar-url" || id === "aal-guardar-ok",
           attrs: {}, value: "", textContent: "",
           setAttribute(k, v) { this.attrs[k] = v; }, getAttribute(k) { return this.attrs[k]; },
           addEventListener(t, f) { oyentes[t] = f; }, fire(t) { return oyentes[t] && oyentes[t]({}); },
           focus() {}, select() {} };
}

function pagina(href, { conCaja = true, clipboard } = {}) {
  const ids = ["aal-guardar", "aal-guardar-wa", "aal-guardar-mail", "aal-guardar-copiar", "aal-guardar-url",
               "aal-guardar-ok"];
  const els = Object.fromEntries(ids.map((i) => [i, elemento(i)]));
  const ses = vigilado(), loc = vigilado();
  let cookieTocada = false;
  const doc = { readyState: "complete", addEventListener() {},
                getElementById: (i) => (conCaja ? els[i] || null : null), execCommand: () => false,
                get cookie() { cookieTocada = true; return ""; }, set cookie(v) { cookieTocada = true; } };
  const ctx = { URL, encodeURIComponent, String, document: doc, location: { href },
                navigator: clipboard ? { clipboard } : {}, sessionStorage: ses, localStorage: loc };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(SRC, ctx);
  return { ctx, els, usos: () => [...ses.usos, ...loc.usos], cookie: () => cookieTocada };
}

// «Navegador» limpio para pap-ref.js (como en test_pap_ref.mjs), con almacenamiento roto: nada recordado.
function navegadorPap(href, enlaces = []) {
  const roto = { getItem() { throw new Error("SecurityError"); }, setItem() { throw new Error("SecurityError"); } };
  const as = enlaces.map((h) => ({ h, getAttribute() { return this.h; }, setAttribute(_, v) { this.h = v; },
                                    closest() { return this; } }));
  const u = new URL(href);
  const ctx = { URL, JSON, Date, sessionStorage: roto, localStorage: roto,
                document: { readyState: "complete", addEventListener() {}, querySelectorAll: () => as },
                location: { href, origin: u.origin } };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(PAP, ctx);
  return { AALPap: ctx.AALPap, enlaces: as };
}

// conRefPap de contratar.html, tal cual (lo que pone el client_reference_id en el botón de pago)
function conRefPapDeContratar(AALPap) {
  const src = CONTRATAR.match(/function conRefPap\(cfg\) \{[\s\S]*?\n  \}\n/)[0];
  const window = { AALPap };
  return new Function("window", "AALPap", "punto", "conPunto", src + "; return conRefPap;")(
    window, AALPap, { sel: null }, (u) => u);
}

function urlDe(texto) { return texto.match(/https:\/\/\S+/)[0]; }

test("con ?pap= válido: la caja sale y los 3 botones llevan el enlace CON su ?pap=", () => {
  const p = pagina(WEB + "/audio-libro.html?pap=PAP-26E8");
  const { els } = p;
  const url = WEB + "/audio-libro.html?pap=PAP-26E8";
  assert.equal(els["aal-guardar"].hidden, false);
  const wa = new URL(els["aal-guardar-wa"].attrs.href);
  assert.equal(wa.origin + wa.pathname, "https://wa.me/");
  assert.equal(urlDe(wa.searchParams.get("text")), url);
  const mail = els["aal-guardar-mail"].attrs.href;
  assert.match(mail, /^mailto:\?subject=/);
  assert.equal(urlDe(decodeURIComponent(mail.split("&body=")[1])), url);
  assert.equal(els["aal-guardar-url"].value, url);
});

test("sin ?pap= (o con uno inválido) NO sale la caja", () => {
  for (const q of ["", "?p=libro", "?pap=", "?pap=PAP-0O1I", "?pap=PAP-26E", "?pap=%3Cscript%3E", "?pap=XAP-26E8"]) {
    const { els } = pagina(WEB + "/audio-libro.html" + q);
    assert.equal(els["aal-guardar"].hidden, true, q);
    assert.equal(els["aal-guardar-wa"].attrs.href, undefined, q);
  }
  // y si la página no tiene la caja, no rompe
  assert.doesNotThrow(() => pagina(WEB + "/audio-libro.html?pap=PAP-26E8", { conCaja: false }));
});

test("minúsculas o espacios del QR: el enlace guardado lleva el código bien escrito", () => {
  const { els } = pagina(WEB + "/audio-libro.html?pap=%20pap-26e8%20");
  assert.equal(els["aal-guardar-url"].value, WEB + "/audio-libro.html?pap=PAP-26E8");
});

test("no guarda NADA en el aparato (ni sessionStorage, ni localStorage, ni cookies) — Datcon, respuesta 22", async () => {
  let copiado = null;
  const p = pagina(WEB + "/audio-libro.html?pap=PAP-26E8",
    { clipboard: { writeText: (t) => { copiado = t; return Promise.resolve(); } } });
  await p.els["aal-guardar-copiar"].fire("click");
  await new Promise((r) => setImmediate(r));
  assert.deepEqual(p.usos(), []);
  assert.equal(p.cookie(), false);
  assert.doesNotMatch(SRC.replace(/\/\*[\s\S]*?\*\//g, ""), /localStorage|sessionStorage|document\.cookie|indexedDB/);
  assert.equal(copiado, WEB + "/audio-libro.html?pap=PAP-26E8");
  assert.equal(p.els["aal-guardar-ok"].textContent, "Enlace copiado.");
});

test("copiar sin portapapeles: enseña el enlace para copiarlo a mano", () => {
  const p = pagina(WEB + "/audio-libro.html?pap=PAP-26E8");
  p.els["aal-guardar-copiar"].fire("click");
  assert.equal(p.els["aal-guardar-url"].hidden, false);
  assert.equal(p.els["aal-guardar-ok"].hidden, false);
});

test("EL ENLACE GUARDADO, abierto otro día sin nada guardado, llega con el código al client_reference_id de Stripe",
  () => {
    const { els } = pagina(WEB + "/audio-libro.html?pap=PAP-26E8");
    const guardados = {
      whatsapp: urlDe(new URL(els["aal-guardar-wa"].attrs.href).searchParams.get("text")),
      email: urlDe(decodeURIComponent(els["aal-guardar-mail"].attrs.href.split("&body=")[1])),
      copiar: els["aal-guardar-url"].value,
    };
    for (const [via, url] of Object.entries(guardados)) {
      // 1. Otro día: abre el enlace guardado en la ficha. Navegador limpio (sin sessionStorage ni nada).
      const ficha = navegadorPap(url, ["/contratar.html?p=ebook", "/contratar.html?p=libro", "/contratar.html?p=premium"]);
      assert.equal(ficha.AALPap.codigo(), "PAP-26E8", via);
      // 2. «Lo quiero →» lleva el código en la URL…
      for (const a of ficha.enlaces) assert.match(a.h, /[?&]pap=PAP-26E8(&|$)/, via);
      // 3. …contratar.html lo lee de su URL (sin almacenamiento) y el botón de pago lo pone en Stripe.
      for (const a of ficha.enlaces) {
        const ct = navegadorPap(WEB + a.h);
        const cfg = conRefPapDeContratar(ct.AALPap)({ destino: () => ({ pagar: LINKS[0] }) });
        for (const link of LINKS) {
          const d = cfg.destino.call(null, { papel: false });
          assert.equal(new URL(ct.AALPap.conRef(link)).searchParams.get("client_reference_id"), "PAP-26E8", via);
          assert.equal(new URL(d.pagar).searchParams.get("client_reference_id"), "PAP-26E8", via + " " + a.h);
        }
      }
    }
  });

test("audio-libro.html: la caja está arriba, oculta por defecto, con los textos y el script después de pap-ref.js", () => {
  const caja = FICHA.match(/<div class="aal-guardar" id="aal-guardar"[^>]*>/)[0];
  assert.match(caja, /\shidden>$/);
  assert.ok(FICHA.indexOf('id="aal-guardar"') < FICHA.indexOf("<h1>"), "la caja va antes del título");
  for (const t of ["<strong>¿Lo dejas para luego?</strong> Guárdatelo y contrata cuando quieras",
                   ">Enviármelo por WhatsApp<", ">Enviármelo por email<", ">Copiar enlace<"]) {
    assert.ok(FICHA.includes(t), t);
  }
  const iPap = FICHA.indexOf('<script defer src="assets/js/pap-ref.js"></script>');
  const iGuardar = FICHA.indexOf('<script defer src="assets/js/guardar-luego.js"></script>');
  assert.ok(iPap > 0 && iGuardar > iPap);
  // los «Lo quiero» siguen yendo a contratar (y pap-ref.js les pone el ?pap=)
  for (const p of ["ebook", "libro", "premium"]) assert.ok(FICHA.includes(`href="/contratar.html?p=${p}"`), p);
  // contratar.html sigue cargando pap-ref.js y usando conRefPap
  assert.ok(CONTRATAR.includes('<script src="assets/js/pap-ref.js"></script>'));
  assert.match(CONTRATAR, /AALPap\.conRef\(d\.pagar\)/);
});
