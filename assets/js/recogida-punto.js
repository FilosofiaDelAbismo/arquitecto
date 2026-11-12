/* Audio a Libro · PUNTOS DE RECOGIDA (2026-11-11; varios puntos el 2026-11-12, E1).
 * La lista (id público REC-XXXX, nombre, ciudad, dirección, Google Maps y web de cada papelería) sale de la
 * API (GET /audioalibro/cliente/recogida/punto: papelerías activas con recogida=1), nunca escrita a mano.
 * Hay una papelería de recogida en cada ciudad: El Puerto de Santa María, Jerez de la Frontera y Cádiz.
 * Si la API no responde (404 o caída) NO se pinta nada: se queda el texto normal del HTML.
 *
 * Uso:
 *   <section data-aal-puntos hidden>…</section>   sección «Puntos de recogida»: se rellena y se enseña
 *                                                  solo si hay puntos (si no, sigue oculta)
 *   AALRecogida.cargar(function (d) { … d.puntos, d.preseleccion … }, "PAP-XXXX")   (contratar.html)
 *   AALRecogida.select(d.puntos, d.preseleccion)    <option>s agrupadas por ciudad para el selector
 * La elección del cliente viaja al pago como client_reference_id «REC-XXXX» (o «PAP-XXXX_REC-XXXX» con el QR).
 */
(function () {
  var API = "https://api.arquitectodigital.io";
  var CIUDADES = ["El Puerto de Santa María", "Jerez de la Frontera", "Cádiz"];
  var RE_REC = /^REC-[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{4}$/;
  var pedidos = {};

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function url(u) { return /^https:\/\//.test(u || "") ? esc(u) : ""; }

  // [[ciudad, [puntos…]], …] en el orden de CIUDADES (otras, al final).
  function porCiudad(puntos) {
    var grupos = {}, orden = [];
    (puntos || []).forEach(function (p) {
      var c = p.ciudad || "Otras";
      if (!grupos[c]) { grupos[c] = []; orden.push(c); }
      grupos[c].push(p);
    });
    orden.sort(function (a, b) {
      var ia = CIUDADES.indexOf(a), ib = CIUDADES.indexOf(b);
      return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
    });
    return orden.map(function (c) { return [c, grupos[c]]; });
  }

  // Ficha de un punto. Los enlaces a la web de la papelería son normales (sin nofollow): enlaces recíprocos.
  function ficha(p) {
    var donde = [p.direccion, p.ciudad].filter(Boolean).join(", ");
    var enlaces = [];
    if (url(p.maps_url)) enlaces.push('<a href="' + url(p.maps_url) + '" target="_blank" rel="noopener">Ver en Google Maps</a>');
    if (url(p.web_url)) enlaces.push('<a href="' + url(p.web_url) + '">Web de ' + esc(p.nombre) + '</a>');
    return "<strong>" + esc(p.nombre) + "</strong>" + (donde ? " · " + esc(donde) : "") +
           (enlaces.length ? " · " + enlaces.join(" · ") : "");
  }

  // Sección «Puntos de recogida»: por ciudad.
  function seccion(puntos) {
    return porCiudad(puntos).map(function (g) {
      return '<h3 class="aal-punto-ciudad">' + esc(g[0]) + "</h3><ul>" +
        g[1].map(function (p) { return "<li>" + ficha(p) + "</li>"; }).join("") + "</ul>";
    }).join("");
  }

  // <option>s del selector (agrupadas por ciudad). Solo ids REC válidos.
  function select(puntos, pre) {
    return '<option value="">Elige la papelería…</option>' + porCiudad(puntos).map(function (g) {
      return '<optgroup label="' + esc(g[0]) + '">' + g[1].filter(function (p) { return RE_REC.test(p.id || ""); })
        .map(function (p) {
          return '<option value="' + esc(p.id) + '"' + (p.id === pre ? " selected" : "") + ">" +
                 esc(p.nombre) + (p.direccion ? " · " + esc(p.direccion) : "") + "</option>";
        }).join("") + "</optgroup>";
    }).join("");
  }

  // → cb({puntos, preseleccion}) o cb(null) si la recogida está apagada, no hay puntos o la API falla.
  function cargar(cb, pap) {
    var q = pap ? "?pap=" + encodeURIComponent(pap) : "";
    if (!pedidos[q]) {
      pedidos[q] = fetch(API + "/audioalibro/cliente/recogida/punto" + q, { credentials: "omit", cache: "no-store" })
        .then(function (r) { return r.status === 200 ? r.json() : null; })
        .then(function (d) {
          return d && d.ok && d.puntos && d.puntos.length
            ? { puntos: d.puntos, preseleccion: RE_REC.test(d.preseleccion || "") ? d.preseleccion : null } : null;
        })
        .catch(function () { return null; });
    }
    pedidos[q].then(cb);
  }

  window.AALRecogida = { cargar: cargar, ficha: ficha, seccion: seccion, select: select, porCiudad: porCiudad,
                         CIUDADES: CIUDADES, RE_REC: RE_REC };
  function montar() {
    var els = document.querySelectorAll("[data-aal-puntos]");
    if (!els.length) return;
    cargar(function (d) {
      if (!d) return;                       // sin papelerías dadas de alta: la sección no se pinta
      for (var i = 0; i < els.length; i++) {
        var dest = els[i].querySelector("[data-aal-puntos-lista]") || els[i];
        dest.innerHTML = seccion(d.puntos);
        els[i].hidden = false;
      }
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", montar);
  else montar();
})();
