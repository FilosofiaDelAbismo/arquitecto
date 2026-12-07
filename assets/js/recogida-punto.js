/* Audio a Libro · PUNTOS DE RECOGIDA (2026-11-11; varios puntos el 2026-11-12, E1).
 * La lista (id público REC-XXXX, nombre, ciudad, dirección, Google Maps y web de cada papelería) sale de la
 * API (GET /audioalibro/cliente/recogida/punto: papelerías activas con recogida=1), nunca escrita a mano.
 * 2026-11-13: los textos fijos llevan <span data-aal-recogida-donde> con el texto genérico («papelerías
 * colaboradoras de la provincia de Cádiz») y se cambia por las ciudades de los puntos DADOS DE ALTA.
 * Si la API no responde (404 o caída) NO se pinta nada: se queda el texto normal del HTML.
 * 2026-12-03: los textos que OFRECEN la recogida llevan <… data-aal-recogida hidden>: ocultos por defecto
 * (también sin JS) y se enseñan solo si la API da puntos (recogida abierta en el servidor).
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

  // 2026-12-07: «Calle Aitana (en la esquina), 11500 El Puerto de Santa María»: si la dirección acaba en el código
  // postal, la ciudad va detrás sin coma (igual que los emails: clientes/recogida.direccion_completa).
  function direccionCompleta(p) {
    var d = String(p.direccion || "").trim(), c = String(p.ciudad || "").trim();
    if (!d) return c;
    if (!c) return d;
    return d + (/\b\d{5}$/.test(d) ? " " : ", ") + c;
  }

  // Ficha de un punto. Los enlaces a la web de la papelería son normales (sin nofollow): enlaces recíprocos.
  // 2026-12-07: el mapa va SIEMPRE junto a la dirección; detrás, el horario (si la API lo trae).
  function ficha(p) {
    var donde = direccionCompleta(p);
    var enlaces = [];
    if (url(p.maps_url)) enlaces.push('<a href="' + url(p.maps_url) + '" target="_blank" rel="noopener">Ver en Google Maps</a>');
    if (url(p.web_url)) enlaces.push('<a href="' + url(p.web_url) + '">Web de ' + esc(p.nombre) + '</a>');
    return "<strong>" + esc(p.nombre) + "</strong>" + (donde ? " · " + esc(donde) : "") +
           (enlaces.length ? " · " + enlaces.join(" · ") : "") +
           (p.horario ? " · Horario: " + esc(p.horario) : "");
  }

  // Sección «Puntos de recogida»: por ciudad.
  function seccion(puntos) {
    return porCiudad(puntos).map(function (g) {
      return '<h3 class="aal-punto-ciudad">' + esc(g[0]) + "</h3><ul>" +
        g[1].map(function (p) { return "<li>" + ficha(p) + "</li>"; }).join("") + "</ul>";
    }).join("");
  }

  // 2026-11-13: texto de los textos FIJOS («Recogida en …») con SOLO los puntos dados de alta (de la API).
  // Un punto → «la papelería colaboradora de <ciudad>»; varios → «papelerías colaboradoras de A, B o C».
  function donde(puntos) {
    var ciudades = porCiudad(puntos).map(function (g) { return g[0]; });
    if (!ciudades.length) return "";
    var lista = ciudades.length === 1 ? ciudades[0]
      : ciudades.slice(0, -1).join(", ") + " o " + ciudades[ciudades.length - 1];
    return ((puntos || []).length === 1 ? "la papelería colaboradora de " : "papelerías colaboradoras de ") + lista;
  }

  function validos(puntos) { return (puntos || []).filter(function (p) { return RE_REC.test(p.id || ""); }); }

  // <option>s del selector (agrupadas por ciudad). Solo ids REC válidos.
  // 2026-11-13: con UN solo punto no se pide elegir: sale ese punto preseleccionado (sin «Elige…»).
  function select(puntos, pre) {
    var v = validos(puntos);
    if (v.length === 1) {
      return '<option value="' + esc(v[0].id) + '" selected>' + esc(v[0].nombre) +
             (v[0].direccion ? " · " + esc(v[0].direccion) : "") + "</option>";
    }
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
                         direccionCompleta: direccionCompleta,
                         donde: donde, validos: validos, CIUDADES: CIUDADES, RE_REC: RE_REC };
  function montar() {
    var els = document.querySelectorAll("[data-aal-puntos]");
    var dondes = document.querySelectorAll("[data-aal-recogida-donde]");
    var textos = document.querySelectorAll("[data-aal-recogida]");
    if (!els.length && !dondes.length && !textos.length) return;
    cargar(function (d) {
      if (!d) return;                       // sin API, recogida apagada o sin puntos: textos de recogida OCULTOS
      // 2026-12-03: los textos de la recogida (<… data-aal-recogida hidden>) solo se enseñan si el servidor
      // tiene la recogida abierta (AUDIOLIBRO_FISICO_ENABLED + AUDIOLIBRO_RECOGIDA_ENABLED) y algún punto.
      for (var k = 0; k < textos.length; k++) textos[k].hidden = false;
      var txt = donde(d.puntos);
      for (var j = 0; j < dondes.length; j++) if (txt) dondes[j].textContent = txt;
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
