// tools/test_contratar_datcon.mjs — contratar.html tras las respuestas de Datcon (02/12/2026).
//   node --test tools/test_contratar_datcon.mjs
// · casilla de aceptación con los 4 documentos (07 r.2 / 08 r.2), sin marcar y bloqueante;
// · Reforma SEO: casilla obligatoria de empresa (N4, texto literal) y sin ella no hay pago;
// · Audio a Libro: WhatsApp VOLUNTARIO (no bloquea), casilla del papel (N6), desglose con TOTAL (a10).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
const ct = readFileSync(join(RAIZ, "contratar.html"), "utf8");
await import(join(RAIZ, "assets/js/pais-gate.js"));
const PaisGate = globalThis.PaisGate;

const EMPRESA = "Declaro que contrato el servicio en calidad de empresario o profesional, en el marco de mi actividad " +
  "empresarial o profesional y no como consumidor.";

test("casilla de aceptación: Aviso Legal, Privacidad, CG y Específicas, con enlaces en pestaña nueva", () => {
  assert.match(ct, /casilla: "Acepto la totalidad de condiciones del \{aviso\}, \{privacidad\}, las \{cg\} y las \{condiciones\}\."/);
  assert.match(ct, /aviso: "\/aviso-legal\.html"/);
  assert.match(ct, /cg: "\/condiciones\.html"/);
  const src = ct.match(/function casillaAceptacion\(prod\) \{[\s\S]*?\n  \}/)[0];
  const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const CONTRATAR = { casilla: "Acepto la totalidad de condiciones del {aviso}, {privacidad}, las {cg} y las {condiciones}.",
                      aviso: "/aviso-legal.html", privacidad: "/privacidad.html", cg: "/condiciones.html" };
  const f = new Function("esc", "CONTRATAR", src + "; return casillaAceptacion;")(esc, CONTRATAR);
  const h = f({ condiciones: "/reforma-seo-condiciones.html" });
  for (const [href, t] of [["/aviso-legal.html", "Aviso Legal"], ["/privacidad.html", "Política de Privacidad"],
                           ["/condiciones.html", "Condiciones Generales de Contratación"],
                           ["/reforma-seo-condiciones.html", "Condiciones Específicas"]]) {
    assert.ok(h.includes(`<a href="${href}" target="_blank" rel="noopener">${t}</a>`), t);
  }
  // sin marcar de inicio
  assert.match(ct, /<input type="checkbox" id="ct-acepto">/);
});

test("N4: Reforma SEO lleva la casilla de empresa (texto literal) y sin ella no hay botón de pago", () => {
  assert.ok(ct.includes(`"Reforma SEO": "${EMPRESA}"`));
  assert.match(ct, /<input type="checkbox" id="ct-empresa">/);
  assert.match(ct, /function listo\(\) \{ return acepto\.checked && \(!textoEmpresa \|\| empresa\.checked\); \}/);
  assert.match(ct, /if \(listo\(\)\) \{\s*pagar\.href = conRefPresupuesto\(prod\.link, prod\.servicio\);/);
  assert.match(ct, /if \(!listo\(\)\) \{\s*e\.preventDefault\(\);/);
});

test("Audio a Libro: WhatsApp es voluntario (no bloquea el pago) y el papel lleva su casilla (N6)", () => {
  assert.match(ct, /\{ id: "whatsapp", opcional: true, html: AAL_WHATSAPP\.texto \}/);
  assert.match(ct, /Esta autorización es voluntaria\. En caso de no marcar " \+\s*"la casilla, las comunicaciones y entregas se realizarán mediante correo electrónico\."/);
  assert.match(ct, /version: "aal-wa-v1-20261202"/);
  assert.ok(ct.includes("Acepto que el libro impreso se elabora a partir de mis audios y está personalizado, por lo que no podré desistir de su compra una vez encargado."));
  const cfg = {
    paisesPermitidos: ["ES"], territorios: [{ v: "peninsula", t: "Península", ok: true }],
    casillas: [{ id: "condiciones", html: "x" }, { id: "whatsapp", opcional: true, html: "wa" }],
    destino: () => ({ pagar: "https://buy.stripe.com/x" }),
  };
  const base = { pais: "ES", territorio: "peninsula" };
  assert.equal(PaisGate.evaluar(cfg, { ...base, casillas: { condiciones: true } }).ok, true);           // sin WhatsApp: paga
  assert.equal(PaisGate.evaluar(cfg, { ...base, casillas: { condiciones: true, whatsapp: true } }).ok, true);
  assert.equal(PaisGate.evaluar(cfg, { ...base, casillas: { whatsapp: true } }).ok, false);             // la obligatoria manda
});

test("a10: desglose con TOTAL (plan + papel + envío) igual que los importes de Stripe", () => {
  const src = ct.match(/function cent\(t\)[\s\S]*?\n  function desglose\(prod, e\) \{[\s\S]*?\n  \}/)[0];
  const desglose = new Function(src + "; return desglose;")();
  const P = [["Audio a Libro · Ebook", "79,99 €", "3,50", "79,99", "83,49", "98,49"],
             ["Audio a Libro · Libro", "149,99 €", "5,00", "149,99", "154,99", "169,99"],
             ["Audio a Libro · Libro Premium", "299,99 €", "10,00", "299,99", "309,99", "324,99"]];
  for (const [nombre, precio, papel, solo, rec, env] of P) {
    const prod = { nombre, precio, papel_eur: papel };
    assert.match(desglose(prod, {}), new RegExp(`TOTAL: ${solo} €`));
    assert.match(desglose(prod, { papel: true, entrega: "recogida" }), new RegExp(`TOTAL: ${rec} €`));
    assert.match(desglose(prod, { papel: true, entrega: "envio" }), new RegExp(`envío: 15,00 € · <strong>TOTAL: ${env} €`));
  }
});

test("activar: manda la autorización de WhatsApp con la MISMA versión que contratar (sin marcar por defecto)", () => {
  const act = readFileSync(join(RAIZ, "audio-libro-activar.html"), "utf8");
  const vC = ct.match(/version: "(aal-wa-v\d+-\d{8})"/)[1];
  const vA = act.match(/var WA_VERSION = "(aal-wa-v\d+-\d{8})"/)[1];
  assert.equal(vA, vC);
  assert.match(act, /<input type="checkbox" id="aal-wa" style="margin-top:4px;">/);          // sin checked
  assert.match(act, /wa\.checked = sessionStorage\.getItem\("aal_wa"\) === "1"/);           // solo si la marcó
  assert.match(act, /whatsapp: wa\.checked, whatsapp_version: WA_VERSION/);
  assert.ok(act.includes("Esta autorización es voluntaria. En caso de no marcar la casilla, las comunicaciones y entregas se realizarán mediante correo electrónico."));
});
