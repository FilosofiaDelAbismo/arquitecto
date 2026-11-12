/* Audio a Libro · PUNTO DE RECOGIDA (2026-11-11).
 * La ficha (nombre, dirección, Google Maps y web de la papelería) sale de la API
 * (GET /audioalibro/cliente/recogida/punto, datos de la papelería con recogida=1), nunca
 * escrita a mano aquí. Si la API no responde (404 o caída) NO se toca nada: se queda el texto
 * normal que lleva el HTML (12/11: «Recogida en papelería (gratis)…», sin «próximamente»).
 *
 * Uso:
 *   <span data-aal-recogida>Recogida en papelería (gratis): …</span>   (se sustituye solo)
 *   AALRecogida.cargar(function (puntos) { … AALRecogida.html(puntos) … })  (contratar.html)
 */
(function () {
  var API = "https://api.arquitectodigital.io";
  var pedido = null;

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function url(u) { return /^https:\/\//.test(u || "") ? esc(u) : ""; }

  function ficha(p) {
    var donde = [p.direccion, p.localidad].filter(Boolean).join(", ") + (p.provincia ? " (" + p.provincia + ")" : "");
    var enlaces = [];
    if (url(p.maps_url)) enlaces.push('<a href="' + url(p.maps_url) + '" target="_blank" rel="noopener">Ver en Google Maps</a>');
    if (url(p.web_url)) enlaces.push('<a href="' + url(p.web_url) + '" target="_blank" rel="noopener">Web de la papelería</a>');
    return "<strong>" + esc(p.nombre) + "</strong>" + (donde ? " · " + esc(donde) : "") +
           (enlaces.length ? " · " + enlaces.join(" · ") : "");
  }

  function html(puntos) {
    return "Recogida en papelería (gratis): " + puntos.map(ficha).join("; ") + ".";
  }

  function cargar(cb) {
    if (!pedido) {
      pedido = fetch(API + "/audioalibro/cliente/recogida/punto", { credentials: "omit", cache: "no-store" })
        .then(function (r) { return r.status === 200 ? r.json() : null; })
        .then(function (d) { return d && d.ok && d.puntos && d.puntos.length ? d.puntos : null; })
        .catch(function () { return null; });
    }
    pedido.then(cb);
  }

  window.AALRecogida = { cargar: cargar, html: html, ficha: ficha };
  function montar() {
    var els = document.querySelectorAll("[data-aal-recogida]");
    if (!els.length) return;
    cargar(function (puntos) {
      if (!puntos) return;
      for (var i = 0; i < els.length; i++) els[i].innerHTML = html(puntos);
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", montar);
  else montar();
})();
