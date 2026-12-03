// tools/test_compartir_cancion.mjs — Crea tu canción · «Comparte con tus amigos» (03/12/2026).
//   node --test tools/test_compartir_cancion.mjs
// Se comparte SOLO la invitación: la URL limpia de crea-tu-cancion.html (nunca location.href, que lleva el
// ?codigo= de un solo uso de la tarjeta y el ?email=). WhatsApp (wa.me) y Telegram (t.me/share) como enlaces
// absolutos que funcionan sin JS; Web Share API solo si existe; og:image propia de 1200×630.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
const html = readFileSync(join(RAIZ, "crea-tu-cancion.html"), "utf8");
const LIMPIA = "https://arquitectodigital.io/crea-tu-cancion.html";
const bloque = html.match(/<section[^>]*id="comparte"[\s\S]*?<\/section>/)[0];
const href = (id) => bloque.match(new RegExp(`id="${id}" href="([^"]+)"`))[1].replace(/&amp;/g, "&");
// 03/12 (3.er cambio): texto que se comparte por WhatsApp, Telegram y el botón del móvil, con 🎶 (U+1F3B6).
const TEXTO = "Mira esto: puedes regalar una canción con su nombre y su historia \u{1F3B6}";
// WhatsApp, con ♫ (U+266B): wa.me convierte 🎶 y los demás emoji a color en «�» (probado 03/12).
const TEXTO_WA = TEXTO.replace("\u{1F3B6}", "\u266B");

test("el bloque está, con su título y la nota de qué se comparte", () => {
  assert.match(bloque, /Comparte con tus <span class="accent">amigos<\/span>/);
  assert.match(bloque, /Solo se comparte el enlace a esta página: ni tu código ni tu canción\./);
  // 03/12 (2.º cambio): texto de invitación nuevo; el «Gracias por pasarte…» ya no está.
  const texto = bloque.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
  assert.ok(texto.includes("¿Te ha gustado tu canción? Regálale una a alguien especial: con su nombre y su historia. "
    + "Pásale esta página, es un toque."), texto);
  assert.ok(!/Gracias por pasarte|Si conoces a alguien/.test(bloque));
  assert.ok(html.indexOf('id="ya-he-pagado"') < html.indexOf('id="comparte"'), "va después del formulario");
});

test("WhatsApp: wa.me sin número, con el texto y la URL limpia", () => {
  const u = new URL(href("comparte-wa"));
  assert.equal(u.origin + u.pathname, "https://wa.me/");
  const t = u.searchParams.get("text");
  assert.ok(t.endsWith(LIMPIA), t);
  assert.equal(t, `${TEXTO_WA} ${LIMPIA}`);                       // ♫ y acentos bien codificados
  assert.ok(href("comparte-wa").includes("canci%C3%B3n") && href("comparte-wa").includes("%E2%99%AB"));
  assert.ok(!/%F0|%EF%BF%BD/i.test(href("comparte-wa")), "nada de 4 bytes en wa.me");
  assert.ok(!/codigo|email/i.test(t));
});

test("Telegram: t.me/share/url con la URL limpia y el texto", () => {
  const u = new URL(href("comparte-tg"));
  assert.equal(u.origin + u.pathname, "https://t.me/share/url");
  assert.equal(u.searchParams.get("url"), LIMPIA);
  assert.equal(u.searchParams.get("text"), TEXTO);
  assert.ok(href("comparte-tg").includes("canci%C3%B3n") && href("comparte-tg").includes("%F0%9F%8E%B6"));
});

test("el botón del móvil (Web Share) comparte el mismo texto; el anterior ya no está en lo compartido", () => {
  const js = html.match(/\/\/ ── 2026-12-03 · «Comparte con tus amigos»[\s\S]*?<\/script>/)[0];
  assert.ok(js.includes(`var TEXTO = "${TEXTO}";`), "TEXTO del JS");
  assert.match(js, /navigator\.share\(\{title: "Crea tu canción", text: TEXTO, url: URL_COMPARTIR\}\)/);
  assert.ok(!js.includes("para regalar") && !bloque.includes("para%20regalar"));
});

test("el script comparte la URL fija, nunca location.href; Web Share solo si existe", () => {
  const js = html.match(/\/\/ ── 2026-12-03 · «Comparte con tus amigos»[\s\S]*?<\/script>/)[0];
  assert.match(js, new RegExp(`var URL_COMPARTIR = "${LIMPIA.replace(/\./g, "\\.")}";`));
  const codigo = js.replace(/\/\/.*$/gm, "");                       // sin los comentarios
  assert.ok(!/location\.href|location\.search/.test(codigo), "no usa la URL actual");
  assert.match(js, /if \(navigator\.share\) \{\s*mas\.hidden = false;/);
  assert.match(bloque, /id="comparte-mas" type="button" hidden/);
});

test("vista previa: og:image propia 1200×630 y absoluta; twitter:image igual", () => {
  const og = html.match(/<meta property="og:image" content="([^"]+)">/)[1];
  assert.equal(og, "https://arquitectodigital.io/assets/og-crea-tu-cancion.jpg");
  assert.match(html, /<meta property="og:image:width" content="1200">/);
  assert.match(html, /<meta property="og:image:height" content="630">/);
  assert.match(html, /<meta name="twitter:image" content="https:\/\/arquitectodigital\.io\/assets\/og-crea-tu-cancion\.jpg">/);
  const jpg = readFileSync(join(RAIZ, "assets/og-crea-tu-cancion.jpg"));
  // SOF0/SOF2 del JPEG: alto y ancho
  let i = 2, w = 0, h = 0;
  while (i < jpg.length) {
    const m = jpg[i + 1], len = jpg.readUInt16BE(i + 2);
    if (m === 0xc0 || m === 0xc2) { h = jpg.readUInt16BE(i + 5); w = jpg.readUInt16BE(i + 7); break; }
    i += 2 + len;
  }
  assert.deepEqual([w, h], [1200, 630]);
  assert.ok(statSync(join(RAIZ, "assets/og-crea-tu-cancion.jpg")).size < 300 * 1024, "WhatsApp: < 300 KB");
});
