// Test de assets/js/recogida-punto.js (2026-11-11). Sin dependencias:
//   node --test tools/test_recogida_punto.mjs
// La ficha del punto de recogida sale de la API (papelería con recogida=1), nunca del HTML;
// con la recogida apagada (404) se queda «próximamente, consultar 743 08 86 55».
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
let respuesta = { status: 404, json: async () => ({}) };
const pedidas = [];
globalThis.window = globalThis;
globalThis.fetch = async (url) => { pedidas.push(url); return respuesta; };
const spans = [];
globalThis.document = { readyState: "complete", querySelectorAll: () => spans };
await import(join(RAIZ, "assets/js/recogida-punto.js"));
const R = globalThis.AALRecogida;

const PUNTO = { nombre: "Papelería Sol", direccion: "C/ Larga 1", localidad: "El Puerto de Santa María",
                provincia: "Cádiz", maps_url: "https://maps.app.goo.gl/abc", web_url: "https://papeleriasol.es" };

test("ficha: nombre, dirección, Google Maps y web", () => {
  const h = R.html([PUNTO]);
  assert.match(h, /^Recogida en papelería \(gratis\): <strong>Papelería Sol<\/strong>/);
  assert.match(h, /C\/ Larga 1, El Puerto de Santa María \(Cádiz\)/);
  assert.match(h, /href="https:\/\/maps\.app\.goo\.gl\/abc"[^>]*>Ver en Google Maps<\/a>/);
  assert.match(h, /href="https:\/\/papeleriasol\.es"[^>]*>Web de la papelería<\/a>/);
});

test("sin web: no sale el enlace; enlaces que no son https se ignoran; se escapa el HTML", () => {
  const h = R.html([{ ...PUNTO, web_url: null, maps_url: "javascript:alert(1)", nombre: "<b>X</b>" }]);
  assert.doesNotMatch(h, /Web de la papelería|Google Maps|javascript/);
  assert.match(h, /&lt;b&gt;X&lt;\/b&gt;/);
});

test("recogida apagada (404) → null y no se toca el texto «próximamente»", async () => {
  const got = await new Promise((ok) => R.cargar(ok));
  assert.equal(got, null);
  assert.equal(pedidas[0], "https://api.arquitectodigital.io/audioalibro/cliente/recogida/punto");
});

test("audio-libro.html y contratar.html: recogida en MODO NORMAL (12/11) + script", () => {
  const al = readFileSync(join(RAIZ, "audio-libro.html"), "utf8");
  const spansHtml = al.match(/<span data-aal-recogida>[\s\S]*?<\/span>/g) || [];
  assert.equal(spansHtml.length, 3);
  // 12/11 (flecos finales): la recogida sale a la vez que todo lo demás: gratis, sin «próximamente»;
  // la ficha del punto (nombre, dirección, Maps, web) la pone la API encima de este texto.
  assert.ok(spansHtml.every((s) => /gratis/.test(s) && !/próximamente|743 08 86 55/.test(s)));
  assert.match(spansHtml[0], /El Puerto de Santa María/);
  assert.doesNotMatch(al, /próximamente/i);
  assert.match(al, /<script defer src="assets\/js\/recogida-punto\.js"><\/script>/);
  assert.doesNotMatch(al, /maps\.app\.goo\.gl|google\.com\/maps/);       // nada escrito a mano
  const ct = readFileSync(join(RAIZ, "contratar.html"), "utf8");
  assert.match(ct, /<script src="assets\/js\/recogida-punto\.js"><\/script>/);
  assert.match(ct, /recogidaAbierta && window\.AALRecogida/);
});
