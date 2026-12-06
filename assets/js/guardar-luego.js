/* guardar-luego.js — «¿Lo dejas para luego?» (Audio a Libro, 06/12/2026).
 *
 * Quien llega del QR de una papelería (audio-libro.html?pap=PAP-XXXX) ve arriba una caja para mandarse el
 * enlace CON su ?pap= (WhatsApp, email o copiar). Al abrirlo otro día (o en otro aparato), pap-ref.js lee el
 * ?pap= de la URL y lo lleva hasta el pago (client_reference_id): la comisión se anota sola, sin que el
 * cliente escriba nada.
 * NO guarda nada en el aparato (ni cookies, ni localStorage, ni sessionStorage: Datcon, respuesta 22) y no
 * envía nada a ningún sitio: solo prepara enlaces que abre el propio cliente. Sin ?pap= válido, la caja
 * sigue oculta.
 */
(function (global) {
  "use strict";
  var RE = /^PAP-[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{4}$/;   // el mismo alfabeto que pap-ref.js
  var BASE = "https://arquitectodigital.io/audio-libro.html";
  var ASUNTO = "Audio a Libro: para contratarlo cuando quiera";

  // Solo el ?pap= de la URL de ESTA página (no el de la pestaña): sin ?pap= no hay caja.
  function codigoDeUrl(href) {
    try {
      var c = String(new URL(href).searchParams.get("pap") || "").trim().toUpperCase();
      return RE.test(c) ? c : null;
    } catch (e) { return null; }
  }

  function enlace(c) { return BASE + "?pap=" + c; }

  function hrefs(c) {
    var u = enlace(c);
    var texto = "Audio a Libro: convierte tus audios en un libro. Para contratarlo cuando quiera: " + u;
    return {
      url: u,
      whatsapp: "https://wa.me/?text=" + encodeURIComponent(texto),
      email: "mailto:?subject=" + encodeURIComponent(ASUNTO) + "&body=" + encodeURIComponent(texto)
    };
  }

  function montar(doc, loc, nav) {
    var caja = doc.getElementById("aal-guardar");
    if (!caja) return null;
    var c = codigoDeUrl(loc.href);
    if (!c) { caja.hidden = true; return null; }
    var h = hrefs(c);
    doc.getElementById("aal-guardar-wa").setAttribute("href", h.whatsapp);
    doc.getElementById("aal-guardar-mail").setAttribute("href", h.email);
    var campo = doc.getElementById("aal-guardar-url");
    campo.value = h.url;
    var boton = doc.getElementById("aal-guardar-copiar");
    var aviso = doc.getElementById("aal-guardar-ok");
    function hecho(txt) { aviso.textContent = txt; aviso.hidden = false; }
    function aMano() {
      campo.hidden = false;
      try { campo.focus(); campo.select(); if (doc.execCommand && doc.execCommand("copy")) { hecho("Enlace copiado."); return; } }
      catch (e) { /* sigue */ }
      hecho("Mantén pulsado el enlace para copiarlo.");
    }
    boton.addEventListener("click", function () {
      if (nav && nav.clipboard && nav.clipboard.writeText) {
        nav.clipboard.writeText(h.url).then(function () { hecho("Enlace copiado."); }, aMano);
      } else { aMano(); }
    });
    caja.hidden = false;
    return h;
  }

  global.AALGuardar = { codigoDeUrl: codigoDeUrl, hrefs: hrefs, montar: montar };
  if (global.document && global.location) {
    var ir = function () { montar(global.document, global.location, global.navigator); };
    if (global.document.readyState === "loading") global.document.addEventListener("DOMContentLoaded", ir);
    else ir();
  }
})(typeof window !== "undefined" ? window : globalThis);
