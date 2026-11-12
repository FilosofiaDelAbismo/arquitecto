/* pap-ref.js — código de la PAPELERÍA que trae el QR (Audio a Libro; 11/11, rehecho el 12/11).
 *
 * El QR de cada papelería lleva a audio-libro.html?pap=PAP-XXXX. Capas, de más a menos automática:
 *  1. Valida el código (PAP- + 4 caracteres del alfabeto sin 0/O/1/I/L). Uno inválido se ignora
 *     (ni se guarda ni se propaga, y no pisa uno válido).
 *  2. PROPAGACIÓN POR URL: mientras el cliente navega, TODOS los enlaces internos (mismo origen: la
 *     ficha, contratar, condiciones, activar, FAQ, menú…) llevan ?pap=PAP-XXXX. Así no depende del
 *     almacenamiento del navegador. Se marcan al cargar y, además, en el clic (enlaces que se pintan
 *     después).
 *  3. Apoyo: sessionStorage (dura la pestaña; con try/catch). Lo usa audio-libro-activar.html, adonde
 *     Stripe devuelve sin ?pap=.
 *  4. AALPap.conRef(url) añade client_reference_id=PAP-XXXX a un Payment Link (buy.stripe.com).
 *  5. PERSISTIR_DIAS: código guardado en localStorage durante N días (más de una sesión). PREPARADO
 *     pero APAGADO (0): pendiente de Datcon (¿requiere consentimiento? normativa de cookies / LSSI).
 * No envía nada a ningún sitio ni pone cookies. Sin código, todo queda igual que antes.
 */
(function (global) {
  "use strict";
  var RE = /^PAP-[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{4}$/;
  var CLAVE = "aal_pap";
  var PERSISTIR_DIAS = 0;            // 0 = APAGADO (pendiente de Datcon). p. ej. 30 para encenderlo.
  var enMemoria = null;

  function valido(c) { c = String(c == null ? "" : c).trim().toUpperCase(); return RE.test(c) ? c : null; }

  function guardar(c) {
    enMemoria = c;
    try { global.sessionStorage.setItem(CLAVE, c); } catch (e) { /* sin sessionStorage: va por la URL */ }
    if (PERSISTIR_DIAS > 0) {
      try {
        global.localStorage.setItem(CLAVE, JSON.stringify({ c: c, hasta: Date.now() + PERSISTIR_DIAS * 864e5 }));
      } catch (e) { /* sigue */ }
    }
  }

  function deLocal() {
    if (!(PERSISTIR_DIAS > 0)) return null;
    try {
      var o = JSON.parse(global.localStorage.getItem(CLAVE) || "null");
      return o && typeof o.hasta === "number" && o.hasta > Date.now() ? valido(o.c) : null;
    } catch (e) { return null; }
  }

  function leer() {
    if (enMemoria) return enMemoria;
    var c = null;
    try { c = valido(global.sessionStorage.getItem(CLAVE)); } catch (e) { c = null; }
    return c || deLocal();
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

  // Enlace interno (mismo origen, página de la web) → con ?pap=PAP-XXXX. Las anclas de la misma
  // página (#…), los enlaces externos, tel:, mailto: y los ficheros (pdf, xml, imágenes…) no se tocan.
  function conPap(h) {
    var c = leer();
    if (!c || !h || h.charAt(0) === "#") return h;
    try {
      var u = new URL(h, global.location.href);
      if (u.origin !== global.location.origin) return h;
      if (!/(\.html|\/)$/.test(u.pathname) && /\.[a-z0-9]{1,5}$/i.test(u.pathname)) return h;
      u.searchParams.set("pap", c);
      return u.pathname + u.search + u.hash;
    } catch (e) { return h; }
  }

  function marcar(a) {
    var h = a.getAttribute("href") || "";
    var n = conPap(h);
    if (n !== h) a.setAttribute("href", n);
  }

  function marcarEnlaces() {
    if (!leer() || !global.document) return;
    Array.prototype.forEach.call(global.document.querySelectorAll("a[href]"), marcar);
  }

  var deUrl = global.location ? desdeUrl(global.location.href) : null;
  if (deUrl) guardar(deUrl);
  if (global.document) {
    if (global.document.readyState === "loading") global.document.addEventListener("DOMContentLoaded", marcarEnlaces);
    else marcarEnlaces();
    // Enlaces que se pintan después (menú, botones de contratar…): se marcan al hacer clic.
    global.document.addEventListener("click", function (ev) {
      var a = ev && ev.target && ev.target.closest ? ev.target.closest("a[href]") : null;
      if (a) marcar(a);
    }, true);
  }
  global.AALPap = { codigo: codigo, conRef: conRef, conPap: conPap, valido: valido, RE: RE,
                    PERSISTIR_DIAS: PERSISTIR_DIAS };
})(typeof window !== "undefined" ? window : globalThis);
