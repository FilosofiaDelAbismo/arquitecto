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

// ── 2026-12-03 · recogida OCULTA mientras el servidor no la abra (AUDIOLIBRO_RECOGIDA_ENABLED apagado) ──
// Quitar los bloques ocultos (<x data-aal-recogida hidden>…</x>) de un HTML: lo que queda es lo que se ve sin API.
function visibleSinApi(html) {
  let t = html.replace(/<!--[\s\S]*?-->/g, "").replace(/<script\b[^>]*\bsrc=[^>]*><\/script>/g, "")
    .replace(/<div id="puntos-recogida" data-aal-puntos hidden>[\s\S]*?data-aal-puntos-lista[^>]*><\/div>\s*<\/div>/, "");
  let antes;
  do {
    antes = t;
    t = t.replace(/<(span|li)\b[^>]*data-aal-recogida hidden[^>]*>(?:(?!<\1\b)[\s\S])*?<\/\1>/g, "");
    t = t.replace(/<span[^>]*data-aal-recogida hidden[^>]*>[\s\S]*?<\/span><\/span>|<li[^>]*data-aal-recogida hidden[^>]*>[\s\S]*?<\/li>/g, "");
  } while (t !== antes);
  return t;
}

test("03/12 audio-libro.html: todo lo que ofrece la recogida en la PÁGINA va oculto (hidden) sin API", () => {
  // 2026-12-07 (Hiperoffice El Puerto): el JSON-LD vuelve a decir la recogida (se deshace esa parte del merge
  // ocultar-recogida-20261203); los textos VISIBLES siguen ocultos hasta que la API dé puntos.
  const al = readFileSync(join(RAIZ, "audio-libro.html"), "utf8");
  const marcados = al.match(/<[a-z]+\b[^>]*data-aal-recogida(?!-)[^>]*>/g) || [];
  assert.ok(marcados.length >= 6, "faltan bloques marcados");
  for (const m of marcados) assert.match(m, /\bhidden\b/, m);
  const vis = visibleSinApi(al).replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/g, "");
  assert.doesNotMatch(vis, /recogida|recoges|recogerlo|Recogida/);     // sin API no se ofrece en la página
  assert.match(vis, /te lo enviamos a casa: hasta 15 días/);
  assert.match(vis, /Te lo enviamos a casa \(15 €, Península y Baleares\), en un plazo/);
  assert.match(vis, /Envío a domicilio del libro en papel: 15 € \(Península y Baleares\)\./);
  const ld = al.match(/<script type="application\/ld\+json">[\s\S]*?<\/script>/g).join("\n");
  assert.match(ld, /recogida gratis en papelería/);
  for (const s of al.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
    JSON.parse(s.replace(/^<script[^>]*>|<\/script>$/g, ""));       // sigue siendo JSON válido
  }
});

test("03/12 recogida-punto.js: los textos de recogida se enseñan SOLO si la API da puntos", async () => {
  // El .js es un script clásico (CommonJS para node: import() lo cachea); se ejecuta de nuevo en cada caso.
  const src = readFileSync(join(RAIZ, "assets/js/recogida-punto.js"), "utf8");
  const mk = () => ({ hidden: true, textContent: "", innerHTML: "", querySelector: () => null });
  for (const [status, puntos, esperado] of [[404, null, true], [200, [], true], [200, PUNTOS, false]]) {
    const textos = [mk(), mk()];
    const fetchF = async () => ({ status, json: async () => ({ ok: true, puntos }) });
    const doc = { readyState: "complete", querySelectorAll: (sel) => (sel === "[data-aal-recogida]" ? textos : []) };
    new Function("window", "document", "fetch", src)({}, doc, fetchF);
    await new Promise((ok) => setTimeout(ok, 10));
    assert.deepEqual(textos.map((x) => x.hidden), [esperado, esperado], `status ${status} · ${puntos ? puntos.length : "-"} puntos`);
  }
});

test("03/12 contratar.html: la opción «Recogida en papelería» sale oculta y solo se enseña con la sonda en 200", () => {
  const ct = readFileSync(join(RAIZ, "contratar.html"), "utf8");
  assert.match(ct, /input\[name="pg-op-entrega"\]\[value="recogida"\]'\);\n\s*var opcionRecogida = radioRecogida && radioRecogida\.closest\('label'\);\n\s*if \(opcionRecogida\) opcionRecogida\.hidden = true;/);
  assert.match(ct, /recogidaAbierta = r\.status === 200;\n\s*if \(recogidaAbierta && opcionRecogida\) opcionRecogida\.hidden = false;/);
  assert.equal((ct.match(/opcionRecogida\.hidden = false/g) || []).length, 1);
  // la ocultación va ANTES de la sonda (y fuera de su if): con la API caída también queda oculta
  assert.ok(ct.indexOf("opcionRecogida.hidden = true") < ct.indexOf("fetch(AAL.sondaRecogida"));
});

// 2026-12-07 (Hiperoffice El Puerto, PAP-26E8): dirección con código postal y horario en la ficha.
const HIPER = { id: "REC-H1PE", nombre: "Hiperoffice El Puerto", ciudad: "El Puerto de Santa María",
  direccion: "Calle Aitana (en la esquina), 11500", provincia: "Cádiz",
  maps_url: "https://www.google.com/maps/place//data=!4m2!3m1!1s0xd0dd100feef0947:0xe3c2b9b83e34cc89",
  web_url: null, horario: "lunes a viernes 8:00–14:00 y 16:00–19:00 · sábado 10:00–14:00 · domingo cerrado (festivos: consultar)" };

test("ficha de Hiperoffice: dirección con CP sin coma antes de la ciudad, mapa junto a la dirección y horario", () => {
  const h = R.ficha(HIPER);
  assert.match(h, /^<strong>Hiperoffice El Puerto<\/strong> · Calle Aitana \(en la esquina\), 11500 El Puerto de Santa María · <a href="https:\/\/www\.google\.com\/maps\/place\/\/data=!4m2!3m1!1s0xd0dd100feef0947:0xe3c2b9b83e34cc89" target="_blank" rel="noopener">Ver en Google Maps<\/a> · Horario: lunes a viernes 8:00–14:00 y 16:00–19:00 · sábado 10:00–14:00 · domingo cerrado \(festivos: consultar\)$/);
  assert.doesNotMatch(h, /Web de|PAP-|680/);                  // sin web, sin PAP y sin teléfono en la web
});

test("sin horario (API antigua) la ficha sale como antes", () => {
  assert.doesNotMatch(R.ficha(P("REC-PPPP", "Papelería P", "El Puerto de Santa María")), /Horario/);
  assert.equal(R.direccionCompleta({ direccion: "C/ Larga 1", ciudad: "Cádiz" }), "C/ Larga 1, Cádiz");
});

test("JSON-LD de audio-libro.html: vuelve la recogida gratis (deshecho el merge que la quitó)", () => {
  const html = readFileSync(join(RAIZ, "audio-libro.html"), "utf8");
  const ld = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));
  const txt = JSON.stringify(ld);
  assert.match(txt, /envío 15 € o recogida gratis en papelería; hasta 15 días/);
  assert.match(txt, /También puedes recogerlo gratis en una papelería colaboradora de la provincia de Cádiz/);
  // los textos VISIBLES siguen ocultos hasta que la API dé puntos (sin JS no se ofrece)
  assert.match(html, /<li data-aal-recogida hidden>Recogida en <span data-aal-recogida-donde>/);
});
