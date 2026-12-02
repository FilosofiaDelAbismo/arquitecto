// tools/test_contratar_ref.mjs — Reforma SEO, opción 1 (02/12/2026): la REF del presupuesto viaja al pago.
//   node --test tools/test_contratar_ref.mjs
// contratar.html?p=reforma&ref=RS-… → el enlace de Stripe lleva client_reference_id=RS-… («.» → «_»);
// sin REF, con una REF mala o en otro producto, el enlace no cambia.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
const ct = readFileSync(join(RAIZ, "contratar.html"), "utf8");
const src = ct.match(/function refPresupuesto\(\) \{[\s\S]*?\n  \}\n  function conRefPresupuesto\(link, servicio\) \{[\s\S]*?\n  \}/)[0];
const LINK = "https://buy.stripe.com/fZubJ1glH8DFfxg3MQbEA0I";

function con(search) {
  const location = { search };
  return new Function("location", src + "; return conRefPresupuesto;")(location);
}

test("Reforma con REF: client_reference_id con los «.» como «_»", () => {
  const u = new URL(con("?p=reforma&ref=RS-20261202-tallerjose.com")(LINK, "Reforma SEO"));
  assert.equal(u.searchParams.get("client_reference_id"), "RS-20261202-tallerjose_com");
  assert.equal(u.origin + u.pathname, LINK);
});

test("REF con sufijo y guiones en el dominio", () => {
  const u = new URL(con("?p=reforma_chatbot&ref=RS-20261202-mi-taller.es-2")(LINK, "Reforma SEO"));
  assert.equal(u.searchParams.get("client_reference_id"), "RS-20261202-mi-taller_es-2");
});

test("sin REF, REF mala o inyección: el enlace no cambia", () => {
  for (const q of ["?p=reforma", "?p=reforma&ref=", "?p=reforma&ref=PAP-ABCD", "?p=reforma&ref=RS-2026-x.com",
                   "?p=reforma&ref=RS-20261202-a.com%26x%3D1", "?p=reforma&ref=RS-20261202-A.COM",
                   "?p=reforma&ref=RS-20261202-a b.com"]) {
    assert.equal(con(q)(LINK, "Reforma SEO"), LINK, q);
  }
});

test("otros productos no llevan la REF", () => {
  assert.equal(con("?p=autoblog_essential&ref=RS-20261202-a.com")(LINK, "Autoblog SEO"), LINK);
});

test("el botón de pago usa conRefPresupuesto", () => {
  assert.match(ct, /pagar\.href = conRefPresupuesto\(prod\.link, prod\.servicio\);/);
});
