/* pap-ref.js — código de la PAPELERÍA que trae el QR (2026-11-11, Audio a Libro).
 *
 * El QR de cada papelería lleva a audio-libro.html?pap=PAP-XXXX. Este script:
 *  1. valida el código (solo PAP- + 4 caracteres del alfabeto sin 0/O/1/I/L); uno inválido se ignora;
 *  2. lo guarda mientras el cliente navega (sessionStorage; si no se puede, localStorage; todo con
 *     try/catch). Si no hay almacenamiento, lo mantiene en los enlaces internos (?pap=…);
 *  3. AALPap.conRef(url) añade client_reference_id=PAP-XXXX a un Payment Link de Stripe
 *     (buy.stripe.com). Stripe lo devuelve en la sesión: el servidor atribuye la comisión.
 * No envía nada a ningún sitio ni pone cookies. Sin código, todo queda igual que antes.
 */
(function (global) {
  "use strict";
  var RE = /^PAP-[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{4}$/;
  var CLAVE = "aal_pap";
  var enMemoria = null, sinAlmacen = false;

  function valido(c) { c = String(c == null ? "" : c).trim().toUpperCase(); return RE.test(c) ? c : null; }

  function guardar(c) {
    enMemoria = c;
    try { global.sessionStorage.setItem(CLAVE, c); return; } catch (e) { /* sigue */ }
    try { global.localStorage.setItem(CLAVE, c); return; } catch (e) { /* sigue */ }
    sinAlmacen = true;
  }

  function leer() {
    if (enMemoria) return enMemoria;
    var c = null;
    try { c = valido(global.sessionStorage.getItem(CLAVE)); } catch (e) { c = null; }
    if (!c) { try { c = valido(global.localStorage.getItem(CLAVE)); } catch (e) { c = null; } }
    return c;
  }

  function desdeUrl(href) {
    try { return valido(new URL(href).searchParams.get("pap")); } catch (e) { return null; }
  }

  function codigo() { return leer(); }

  function conRef(url) {
    var c = leer();
    if (!c || typeof url !== "string" || url.indexOf("https://buy.stripe.com/") !== 0) return url;
    try {
      var u = new URL(url);
      u.searchParams.set("client_reference_id", c);
      return u.toString();
    } catch (e) {
      return url + (url.indexOf("?") < 0 ? "?" : "&") + "client_reference_id=" + encodeURIComponent(c);
    }
  }

  // Sin almacenamiento: el código viaja en los enlaces internos de la web (mismo origen, .html).
  function marcarEnlaces() {
    var c = leer();
    if (!c || !sinAlmacen || !global.document) return;
    Array.prototype.forEach.call(global.document.querySelectorAll("a[href]"), function (a) {
      var h = a.getAttribute("href") || "";
      if (h.charAt(0) === "#") return;                 // ancla de la misma página: no se toca
      try {
        var u = new URL(h, global.location.href);
        if (u.origin !== global.location.origin || !/\.html$|\/$/.test(u.pathname)) return;
        u.searchParams.set("pap", c);
        a.setAttribute("href", u.pathname + u.search + u.hash);
      } catch (e) { /* enlace raro: se deja */ }
    });
  }

  var deUrl = global.location ? desdeUrl(global.location.href) : null;
  if (deUrl) guardar(deUrl);
  if (global.document) {
    if (global.document.readyState === "loading") global.document.addEventListener("DOMContentLoaded", marcarEnlaces);
    else marcarEnlaces();
  }
  global.AALPap = { codigo: codigo, conRef: conRef, valido: valido, RE: RE };
})(typeof window !== "undefined" ? window : globalThis);
