// Test de assets/js/recogida-punto.js (2026-11-11; varios puntos de recogida el 2026-11-12, E1). Sin dependencias:
//   node --test tools/test_recogida_punto.mjs
// La lista de puntos (El Puerto, Jerez, Cádiz) sale de la API (papelerías con recogida=1), nunca del HTML;
// sin puntos (404) la sección «Puntos de recogida» no se pinta. El punto elegido viaja al pago en el
// client_reference_id (REC-XXXX), sin pisar el PAP del QR.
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
const seccion = { hidden: true, innerHTML: "", querySelector: () => null };
globalThis.document = { readyState: "complete", querySelectorAll: () => [seccion] };
await import(join(RAIZ, "assets/js/recogida-punto.js"));
const R = globalThis.AALRecogida;

const P = (id, nombre, ciudad, extra = {}) => ({ id, nombre, ciudad, direccion: "C/ Larga 1", provincia: "Cádiz",
  maps_url: "https://maps.app.goo.gl/abc", web_url: "https://papeleria.es", ...extra });
const PUNTOS = [P("REC-CCCC", "Papelería C", "Cádiz"), P("REC-JJJJ", "Papelería J", "Jerez de la Frontera"),
                P("REC-PPPP", "Papelería P", "El Puerto de Santa María")];

test("sin puntos (404) → null y la sección sigue oculta", async () => {
  const got = await new Promise((ok) => R.cargar(ok));
  assert.equal(got, null);
  assert.equal(pedidas[0], "https://api.arquitectodigital.io/audioalibro/cliente/recogida/punto");
  assert.equal(seccion.hidden, true);
});

test("por ciudad, en el orden El Puerto · Jerez · Cádiz", () => {
  assert.deepEqual(R.porCiudad(PUNTOS).map((g) => g[0]),
                   ["El Puerto de Santa María", "Jerez de la Frontera", "Cádiz"]);
});

test("sección: ciudad, nombre, dirección, Maps y web de la papelería con enlace NORMAL (sin nofollow)", () => {
  const h = R.seccion(PUNTOS);
  assert.match(h, /<h3 class="aal-punto-ciudad">El Puerto de Santa María<\/h3>/);
  assert.match(h, /<strong>Papelería J<\/strong> · C\/ Larga 1, Jerez de la Frontera/);
  assert.match(h, /href="https:\/\/maps\.app\.goo\.gl\/abc"[^>]*>Ver en Google Maps<\/a>/);
  assert.match(h, /<a href="https:\/\/papeleria\.es">Web de Papelería C<\/a>/);
  assert.doesNotMatch(h, /nofollow|PAP-/);
});

test("enlaces que no son https se ignoran; se escapa el HTML", () => {
  const h = R.seccion([P("REC-XXXX", "<b>X</b>", "Cádiz", { web_url: null, maps_url: "javascript:alert(1)" })]);
  assert.doesNotMatch(h, /Web de|Google Maps|javascript/);
  assert.match(h, /&lt;b&gt;X&lt;\/b&gt;/);
});

test("selector: optgroup por ciudad, preselección del QR y solo ids REC válidos", () => {
  const h = R.select([...PUNTOS, P("PAP-ABCD", "Mala", "Cádiz")], "REC-JJJJ");
  assert.match(h, /^<option value="">Elige la papelería…<\/option>/);
  assert.match(h, /<optgroup label="Jerez de la Frontera"><option value="REC-JJJJ" selected>/);
  assert.equal((h.match(/selected/g) || []).length, 1);
  assert.doesNotMatch(h, /PAP-ABCD|Mala/);
});

test("con puntos: cargar pasa el ?pap= del QR y devuelve la preselección; la sección se pinta", async () => {
  respuesta = { status: 200, json: async () => ({ ok: true, puntos: PUNTOS, preseleccion: "REC-PPPP" }) };
  const d = await new Promise((ok) => R.cargar(ok, "PAP-ABCD"));
  assert.equal(pedidas.at(-1), "https://api.arquitectodigital.io/audioalibro/cliente/recogida/punto?pap=PAP-ABCD");
  assert.equal(d.preseleccion, "REC-PPPP");
  assert.equal(d.puntos.length, 3);
});

test("13/11: un solo punto → preseleccionado y sin «Elige…»", () => {
  const h = R.select([PUNTOS[0]], null);
  assert.equal(h, '<option value="REC-CCCC" selected>Papelería C · C/ Larga 1</option>');
  assert.doesNotMatch(h, /Elige/);
});

test("13/11: texto fijo «Recogida en …» solo con los puntos dados de alta", () => {
  assert.equal(R.donde(PUNTOS), "papelerías colaboradoras de El Puerto de Santa María, Jerez de la Frontera o Cádiz");
  assert.equal(R.donde([PUNTOS[1]]), "la papelería colaboradora de Jerez de la Frontera");
  assert.equal(R.donde([PUNTOS[0], P("REC-DDDD", "D", "Cádiz")]), "papelerías colaboradoras de Cádiz");
  assert.equal(R.donde([]), "");
});

test("13/11: recogida con código; fuera el nombre para la papelería; 02/12: plazo de 30 días (Datcon 05 §4.2)", () => {
  for (const f of ["audio-libro.html", "audio-libro-condiciones.html", "llms-full.txt",
                   "blog/audio-a-libro-lo-que-el-servicio-no-20260828.html"]) {
    const t = readFileSync(join(RAIZ, f), "utf8");
    assert.doesNotMatch(t, /El Puerto, Jerez o Cádiz|Jerez de la Frontera o Cádiz/, f);
    assert.doesNotMatch(t, /persona que figura en el pago|recibe tu nombre/, f);
    assert.match(t, /c[óo]digo de recogida/, f);
  }
  for (const f of ["audio-libro.html", "audio-libro-condiciones.html", "llms-full.txt"]) {
    const t = readFileSync(join(RAIZ, f), "utf8");
    assert.doesNotMatch(t, /\[PENDIENTE DATCON/, f);
    assert.match(t, /30 días/, f);
  }
  // 02/12 (D3, Datcon 08 r.2): el código de recogida va por email; WhatsApp solo si el cliente lo autoriza.
  for (const f of ["audio-libro.html", "llms-full.txt", "blog/audio-a-libro-lo-que-el-servicio-no-20260828.html"]) {
    assert.doesNotMatch(readFileSync(join(RAIZ, f), "utf8"), /mandamos por WhatsApp|por WhatsApp \(o por email/, f);
  }
});

test("audio-libro.html: texto genérico pintable con la API; sección «Puntos de recogida» oculta hasta tener puntos", () => {
  const al = readFileSync(join(RAIZ, "audio-libro.html"), "utf8");
  assert.match(al, /Recogida en <span data-aal-recogida-donde>papelerías colaboradoras de la provincia de Cádiz<\/span>/);
  assert.match(al, /<div id="puntos-recogida" data-aal-puntos hidden>[\s\S]*?Puntos de recogida[\s\S]*?data-aal-puntos-lista/);
  assert.doesNotMatch(al, /la papelería colaboradora de El Puerto|próximamente/i);
  assert.match(al, /<script defer src="assets\/js\/recogida-punto\.js"><\/script>/);
  assert.doesNotMatch(al, /maps\.app\.goo\.gl|google\.com\/maps/);       // nada escrito a mano
  const cond = readFileSync(join(RAIZ, "audio-libro-condiciones.html"), "utf8");
  // 02/12: texto de Datcon (05 §4.2): genérico, sin ciudades.
  assert.match(cond, /Recogida gratuita en cualquiera de los establecimientos colaboradores habilitados como puntos de recogida/);
  assert.doesNotMatch(cond, /papelería colaboradora indicada en la web \(El Puerto/);
});

test("contratar.html: selector del punto y REC en el client_reference_id sin pisar el PAP", () => {
  const ct = readFileSync(join(RAIZ, "contratar.html"), "utf8");
  assert.match(ct, /<script src="assets\/js\/recogida-punto\.js"><\/script>/);
  assert.match(ct, /recogidaAbierta && window\.AALRecogida/);
  assert.match(ct, /AALRecogida\.select\(d\.puntos, d\.preseleccion\)/);
  // la función conPunto, ejecutada de verdad
  const src = ct.match(/function conPunto\(link, rec\) \{[\s\S]*?\n  \}/)[0];
  const conPunto = new Function(src + "; return conPunto;")();
  const L = "https://buy.stripe.com/abc";
  assert.equal(conPunto(L, "REC-JJJJ"), L + "?client_reference_id=REC-JJJJ");
  assert.equal(conPunto(L + "?client_reference_id=PAP-ABCD", "REC-JJJJ"), L + "?client_reference_id=PAP-ABCD_REC-JJJJ");
  assert.equal(conPunto(L + "?client_reference_id=PAP-ABCD_REC-CCCC", "REC-JJJJ"),
               L + "?client_reference_id=PAP-ABCD_REC-JJJJ");
  assert.equal(conPunto(L, "PAP-ABCD"), L);
});
