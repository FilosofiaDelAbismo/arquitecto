/* pais-gate.js — cortafuegos de país + casillas obligatorias ANTES del pago (2026-11-10).
 *
 * Componente reutilizable y parametrizable por producto (Audio a Libro ahora; más
 * adelante Crea tu Canción y GiroBot). Solo es un FILTRO EN EL NAVEGADOR: no guarda
 * nada (ni cookies ni localStorage) y no envía nada a ningún sitio. El control de
 * verdad está en el servidor (activar_pago: país ≠ ES o CP de Canarias/Ceuta/Melilla
 * → pago en revisión, sin código).
 *
 * Uso:
 *   PaisGate.montar(contenedor, {
 *     producto: "Audio a Libro",
 *     boton: <a> de pago (empieza oculto; sin JS no aparece),
 *     paisesPermitidos: ["ES"],
 *     territorios: [{v, t, ok}],          // solo si el país es ES; ok=false → bloqueo
 *     msgPais, msgTerritorio,             // textos del bloqueo
 *     opciones: [{id, tipo: "casilla"|"radio", texto, si?(estado), valores?: [{v, t, nota?}]}],
 *     casillas: [{id, html, si?(estado), opcional?}],// obligatorias (las visibles), salvo opcional: true
 *                                         // (2026-12-02: p. ej. la autorización voluntaria de WhatsApp)
 *     destino(estado) → {pagar: url} | {consultar: {html}} | null,
 *   })
 *
 * PaisGate.evaluar(cfg, estado) es PURA (sin DOM): la usa montar() y los tests
 * (tools/test_pais_gate.mjs). estado = {pais, territorio, <id opción>: valor,
 * casillas: {<id>: bool}}.
 */
(function (global) {
  "use strict";

  // ISO 3166-1 alfa-2 (249 códigos). El nombre en español sale de Intl.DisplayNames.
  var ISO = ("AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO " +
    "BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO " +
    "DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW " +
    "GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ " +
    "LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX " +
    "MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO " +
    "RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL " +
    "TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW").split(" ");

  function paises() {
    var dn = null;
    try { dn = new Intl.DisplayNames(["es"], { type: "region" }); } catch (e) { dn = null; }
    var lista = ISO.map(function (c) {
      var n = c;
      try { n = (dn && dn.of(c)) || c; } catch (e) { n = c; }
      return { v: c, t: n };
    });
    lista.sort(function (a, b) {
      if (a.v === "ES") return -1;
      if (b.v === "ES") return 1;
      return a.t.localeCompare(b.t, "es");
    });
    return lista;
  }

  function visible(item, estado) { return !item.si || !!item.si(estado); }

  // PURA. → {ok, motivo, bloqueo?, pendiente?, destino?}
  function evaluar(cfg, estado) {
    estado = estado || {};
    var permitidos = cfg.paisesPermitidos || ["ES"];
    if (!estado.pais) return { ok: false, motivo: "Elige tu país de residencia.", pendiente: true };
    if (permitidos.indexOf(estado.pais) < 0) return { ok: false, motivo: cfg.msgPais, bloqueo: "pais" };
    var ters = cfg.territorios || [];
    if (ters.length && estado.pais === "ES") {
      if (!estado.territorio) return { ok: false, motivo: "Elige tu territorio.", pendiente: true };
      var t = ters.filter(function (x) { return x.v === estado.territorio; })[0];
      if (!t || !t.ok) return { ok: false, motivo: cfg.msgTerritorio, bloqueo: "territorio" };
    }
    var ops = cfg.opciones || [];
    for (var i = 0; i < ops.length; i++) {
      var o = ops[i];
      if (o.tipo === "radio" && visible(o, estado) && !estado[o.id]) {
        return { ok: false, motivo: "Elige: " + o.texto.toLowerCase() + ".", pendiente: true };
      }
    }
    var cas = estado.casillas || {};
    var faltan = (cfg.casillas || []).filter(function (c) { return !c.opcional && visible(c, estado) && !cas[c.id]; });
    if (faltan.length) {
      return { ok: false, pendiente: true,
               motivo: "Marca las " + faltan.length + " casilla" + (faltan.length > 1 ? "s" : "") +
                       " obligatoria" + (faltan.length > 1 ? "s" : "") + " para poder ir al pago." };
    }
    var d = cfg.destino ? cfg.destino(estado) : null;
    if (!d) return { ok: false, motivo: "Esta opción no se puede pagar en línea todavía.", bloqueo: "destino" };
    if (d.consultar) return { ok: false, consultar: d.consultar, motivo: "" };
    return { ok: true, destino: d.pagar, motivo: "Todo correcto: ya puedes ir al pago." };
  }

  function el(tag, attrs, html) {
    var e = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) { e.setAttribute(k, attrs[k]); });
    if (html != null) e.innerHTML = html;
    return e;
  }
  function esc(s) { var d = document.createElement("div"); d.textContent = s == null ? "" : String(s); return d.innerHTML; }

  function montar(root, cfg) {
    var estado = { casillas: {} };
    var boton = cfg.boton;
    root.classList.add("pg");
    root.innerHTML = "";

    // 1. País
    var selPais = el("select", { id: "pg-pais", "aria-describedby": "pg-msg" });
    selPais.appendChild(el("option", { value: "" }, "— Elige tu país de residencia —"));
    paises().forEach(function (p) { var o = el("option", { value: p.v }); o.textContent = p.t; selPais.appendChild(o); });
    var fPais = el("div", { "class": "pg-campo" });
    fPais.appendChild(el("label", { "for": "pg-pais" }, "País de residencia <span class=\"req-mark\" aria-hidden=\"true\">*</span>"));
    fPais.appendChild(selPais);
    root.appendChild(fPais);

    // 2. Territorio (solo España)
    var fTer = null, selTer = null;
    if ((cfg.territorios || []).length) {
      selTer = el("select", { id: "pg-territorio" });
      selTer.appendChild(el("option", { value: "" }, "— Elige tu territorio —"));
      cfg.territorios.forEach(function (t) { var o = el("option", { value: t.v }); o.textContent = t.t; selTer.appendChild(o); });
      fTer = el("div", { "class": "pg-campo", hidden: "" });
      fTer.appendChild(el("label", { "for": "pg-territorio" }, "Territorio <span class=\"req-mark\" aria-hidden=\"true\">*</span>"));
      fTer.appendChild(selTer);
      root.appendChild(fTer);
    }
    var bloqueo = el("p", { "class": "pg-bloqueo", role: "alert", hidden: "" });
    root.appendChild(bloqueo);

    // 3. Opciones del producto + casillas (solo con país y territorio permitidos)
    var cuerpo = el("div", { "class": "pg-cuerpo", hidden: "" });
    root.appendChild(cuerpo);
    var nodosOp = [];
    (cfg.opciones || []).forEach(function (o) {
      var caja = el("div", { "class": "pg-opcion" });
      if (o.tipo === "casilla") {
        var lab = el("label", { "class": "consent-item" });
        var inp = el("input", { type: "checkbox", id: "pg-op-" + o.id });
        inp.addEventListener("change", function () { estado[o.id] = inp.checked; if (!inp.checked) limpiarDependientes(); sync(); });
        lab.appendChild(inp);
        lab.appendChild(el("span", null, esc(o.texto)));
        caja.appendChild(lab);
      } else {
        var fs = el("fieldset", { "class": "pg-radio" });
        fs.appendChild(el("legend", null, esc(o.texto) + " <span class=\"req-mark\" aria-hidden=\"true\">*</span>"));
        (o.valores || []).forEach(function (v) {
          var l = el("label", { "class": "consent-item" });
          var r = el("input", { type: "radio", name: "pg-op-" + o.id, value: v.v });
          r.addEventListener("change", function () { estado[o.id] = v.v; sync(); });
          l.appendChild(r);
          l.appendChild(el("span", null, esc(v.t) + (v.nota ? " <small class=\"pg-nota\">" + esc(v.nota) + "</small>" : "")));
          fs.appendChild(l);
        });
        caja.appendChild(fs);
      }
      cuerpo.appendChild(caja);
      nodosOp.push({ o: o, nodo: caja });
    });
    function limpiarDependientes() {
      nodosOp.forEach(function (x) {
        if (x.o.si && !x.o.si(estado)) {
          delete estado[x.o.id];
          Array.prototype.forEach.call(x.nodo.querySelectorAll("input"), function (i) { i.checked = false; });
        }
      });
    }
    var grupo = el("div", { "class": "consent-group pg-casillas" });
    var nodosCas = [];
    (cfg.casillas || []).forEach(function (c) {
      var lab = el("label", { "class": "consent-item" });
      var inp = el("input", { type: "checkbox", id: "pg-c-" + c.id });
      inp.addEventListener("change", function () { estado.casillas[c.id] = inp.checked; sync(); });
      lab.appendChild(inp);
      lab.appendChild(el("span", null, c.html + (c.opcional ? " <small class=\"pg-nota\">(opcional)</small>" : "<span class=\"req-mark\" aria-hidden=\"true\">*</span>")));
      grupo.appendChild(lab);
      nodosCas.push({ c: c, nodo: lab, inp: inp });
    });
    cuerpo.appendChild(grupo);
    var consultar = el("div", { "class": "pg-consultar", hidden: "" });
    root.appendChild(consultar);
    var msg = el("p", { "class": "consent-note", id: "pg-msg", role: "status", "aria-live": "polite" });
    root.appendChild(msg);

    selPais.addEventListener("change", function () {
      estado.pais = selPais.value;
      if (selTer && estado.pais !== "ES") { selTer.value = ""; estado.territorio = ""; }
      sync();
    });
    if (selTer) selTer.addEventListener("change", function () { estado.territorio = selTer.value; sync(); });

    function sync() {
      if (fTer) fTer.hidden = estado.pais !== "ES";
      var r = evaluar(cfg, estado);
      var fuera = r.bloqueo === "pais" || r.bloqueo === "territorio";
      var antesDeCuerpo = !estado.pais || fuera || (fTer && estado.pais === "ES" && !estado.territorio);
      bloqueo.hidden = !fuera;
      bloqueo.textContent = fuera ? r.motivo : "";
      cuerpo.hidden = !!antesDeCuerpo;
      nodosOp.forEach(function (x) { x.nodo.hidden = !visible(x.o, estado); });
      nodosCas.forEach(function (x) {
        var v = visible(x.c, estado);
        x.nodo.hidden = !v;
        if (!v && x.inp.checked) { x.inp.checked = false; estado.casillas[x.c.id] = false; }
      });
      consultar.hidden = !r.consultar;
      consultar.innerHTML = r.consultar ? r.consultar.html : "";
      if (boton) {
        boton.hidden = !!r.consultar;
        if (r.ok) {
          boton.href = r.destino; boton.classList.remove("cta-disabled"); boton.removeAttribute("aria-disabled");
        } else {
          boton.href = "#"; boton.classList.add("cta-disabled"); boton.setAttribute("aria-disabled", "true");
        }
      }
      msg.hidden = fuera || !!r.consultar;
      msg.style.color = "";
      msg.textContent = r.motivo || "";
      return r;
    }
    if (boton) {
      boton.addEventListener("click", function (e) {
        var r = evaluar(cfg, estado);
        if (!r.ok) { e.preventDefault(); msg.hidden = false; msg.style.color = "#c0392b"; msg.textContent = r.motivo || "Completa los pasos para continuar."; }
      });
    }
    sync();
    return { estado: estado, sync: sync };
  }

  global.PaisGate = { montar: montar, evaluar: evaluar, paises: paises, ISO: ISO };
})(typeof window !== "undefined" ? window : globalThis);
