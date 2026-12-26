/* Panel del personal: lista reservas y avanza su estado (PATCH /api/reservas/:numero/estado). */
(() => {
  "use strict";
  const API = (location.protocol === "file:" ? "http://localhost:3000/api" : "/api") + "/reservas";
  const $ = (s) => document.querySelector(s);
  const el = (t, c = "", x = "") => { const n = document.createElement(t); if (c) n.className = c; if (x !== "") n.textContent = x; return n; };
  const cop = (n) => new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 0 }).format(Number(n));
  const SIGUIENTE = {
    pendiente_verificacion: { estado: "verificado", texto: "Marcar datos verificados" },
    verificado: { estado: "entregado", texto: "Registrar entrega" },
    entregado: { estado: "devuelto", texto: "Registrar devolución" },
    activo: { estado: "devuelto", texto: "Registrar devolución" }
  };
  const PUEDE_CANCELAR = ["pendiente_verificacion", "verificado"];
  let clave = "";

  const aviso = (id, texto) => { const n = $(id); n.textContent = texto || ""; n.hidden = !texto; };
  const headers = () => ({ "Content-Type": "application/json", "x-admin-key": clave });

  async function cargar() {
    aviso("#msg", ""); 
    let r, datos;
    try { r = await fetch(API, { headers: headers() }); datos = await r.json(); }
    catch { return aviso("#msg", "No se pudo conectar con el servidor."); }
    if (!r.ok) { $("#btn-recargar").disabled = true; return aviso("#msg", datos.error || "Error al cargar las reservas"); }
    $("#btn-recargar").disabled = false;
    pintar(datos);
  }

  async function cambiar(numero, estado) {
    aviso("#msg", ""); aviso("#ok", "");
    try {
      const r = await fetch(`${API}/${encodeURIComponent(numero)}/estado`, { method: "PATCH", headers: headers(), body: JSON.stringify({ estado }) });
      const d = await r.json();
      if (!r.ok) return aviso("#msg", d.error || "No se pudo actualizar");
      aviso("#ok", `${numero}: estado actualizado a «${estado}»`);
      cargar();
    } catch { aviso("#msg", "No se pudo conectar con el servidor."); }
  }

  function pintar(lista) {
    const cuerpo = $("#filas");
    if (lista.length === 0) {
      const tr = el("tr"), td = el("td", "", "Aún no hay reservas.");
      td.colSpan = 7; tr.appendChild(td); cuerpo.replaceChildren(tr); return;
    }
    cuerpo.replaceChildren(...lista.map((r) => {
      const tr = el("tr");
      const celda = (...hijos) => { const td = el("td"); td.append(...hijos); return td; };
      const c = r.cliente;
      const cli = el("div"); cli.append(el("strong", "", c.nombre), el("br"), document.createTextNode(`Doc. ${c.documento}`), el("br"),
        document.createTextNode(`Tel. ${c.telefono}`), el("br"), document.createTextNode(c.correo), el("br"), document.createTextNode(c.direccion));
      const acc = el("div", "acciones-celda");
      const sig = SIGUIENTE[r.estado];
      if (sig) { const b = el("button", "btn btn--primario", sig.texto); b.type = "button"; b.addEventListener("click", () => cambiar(r.numero, sig.estado)); acc.appendChild(b); }
      if (PUEDE_CANCELAR.includes(r.estado)) { const b = el("button", "btn btn--quitar", "Cancelar reserva"); b.type = "button"; b.addEventListener("click", () => { if (confirm(`¿Cancelar la reserva ${r.numero}?`)) cambiar(r.numero, "cancelado"); }); acc.appendChild(b); }
      if (!acc.children.length) acc.textContent = "—";
      tr.append(
        celda(el("strong", "", r.numero)), celda(cli),
        celda(document.createTextNode(`${r.vehiculo.marca} ${r.vehiculo.modelo}`), el("br"), document.createTextNode(r.vehiculo.placa)),
        celda(document.createTextNode(r.fecha_inicio), el("br"), document.createTextNode(`→ ${r.fecha_fin}`)),
        celda(document.createTextNode(cop(r.total))), celda(el("strong", "", r.estado)), celda(acc));
      return tr;
    }));
  }

  $("#form-admin").addEventListener("submit", (e) => { e.preventDefault(); clave = $("#clave").value; cargar(); });
  $("#btn-recargar").addEventListener("click", cargar);
})();
