/* =====================================================================
   RentDrive · Reserva de vehículos (cliente)
   1) Formulario de reserva  →  POST /api/reservas
   2) Pantalla de confirmación: correo con el número de reserva y los pasos
      Verificación de datos → Entrega → Devolución final
   3) "Mi reserva": consulta por número + correo  →  GET /api/reservas/:numero
   ===================================================================== */
(() => {
  "use strict";

  const API = (location.protocol === "file:" ? "http://localhost:3000/api" : "/api") + "/reservas";
  const moneda = new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 0 });
  const cop = (n) => moneda.format(Number(n));

  const $ = (s, r = document) => r.querySelector(s);
  const el = (etiqueta, clases = "", texto = "") => {
    const n = document.createElement(etiqueta);
    if (clases) n.className = clases;
    if (texto !== "") n.textContent = texto;   // siempre como texto: evita XSS
    return n;
  };

  const refs = {
    dlg: $("#dlg-reserva"), form: $("#form-reserva"), vehiculos: $("#res-vehiculos"),
    inicio: $("#r-inicio"), fin: $("#r-fin"), total: $("#res-total"), errores: $("#res-errores"),
    enviar: $("#res-enviar"), cancelar: $("#res-cancelar"), cerrar: $("#res-cerrar"),
    catalogo: $("#catalogo"), vista: $("#vista-reserva"), contenido: $("#res-contenido"),
    navCatalogo: $("#nav-catalogo"), navReserva: $("#nav-reserva"), btnSelReservar: $("#btn-sel-reservar")
  };

  let enFormulario = [];            // vehículos que se están reservando
  let contexto = null;              // { correo, reservas, notificacion } de la pantalla mostrada

  /* ---------- Utilidades ---------- */
  const dos = (n) => String(n).padStart(2, "0");
  const paraInput = (d) => `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}T${dos(d.getHours())}:${dos(d.getMinutes())}`;
  // "2026-12-26 10:00" (hora local del servidor) → texto legible
  const legible = (texto) => {
    const m = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})$/.exec(texto);
    if (!m) return texto;
    const f = new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
    return new Intl.DateTimeFormat("es-CO", { weekday: "short", day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" }).format(f);
  };

  // Misma regla que el servidor (solo para mostrar un estimado antes de enviar)
  function estimar(ini, fin, precioHora, precioDia) {
    const horas = Math.ceil((fin - ini) / 3600000);
    const dias = Math.floor(horas / 24);
    return dias * Number(precioDia) + Math.min((horas % 24) * Number(precioHora), Number(precioDia));
  }

  async function pedir(url, opciones) {
    let r;
    try { r = await fetch(url, opciones); }
    catch { throw new Error("No se pudo conectar con el servidor. Verifica que esté encendido e inténtalo de nuevo."); }
    let datos = null;
    try { datos = await r.json(); } catch { /* sin JSON */ }
    return { status: r.status, ok: r.ok, datos: datos || {} };
  }

  /* ---------- Navegación entre catálogo y pantalla de reserva ---------- */
  function mostrarVista() {
    refs.catalogo.hidden = true;
    refs.vista.hidden = false;
    document.body.classList.add("en-reserva");
    refs.navCatalogo.removeAttribute("aria-current");
    refs.navReserva.setAttribute("aria-current", "page");
    window.scrollTo(0, 0);
    const titulo = $("h1", refs.vista);
    if (titulo) { titulo.tabIndex = -1; titulo.focus(); }
  }

  function mostrarCatalogo() {
    refs.vista.hidden = true;
    refs.catalogo.hidden = false;
    document.body.classList.remove("en-reserva");
    refs.navReserva.removeAttribute("aria-current");
    refs.navCatalogo.setAttribute("aria-current", "page");
    if (location.hash === "#mi-reserva") history.replaceState(null, "", location.pathname + location.search);
    window.scrollTo(0, 0);
  }

  /* ---------- 1) Formulario ---------- */
  function abrir(vehiculos) {
    enFormulario = vehiculos.filter((v) => v.estado === "disponible");
    if (enFormulario.length === 0) return;

    refs.vehiculos.replaceChildren(...enFormulario.map((v) => {
      const li = el("li", "res-vehiculo");
      li.append(el("span", "res-vehiculo__nombre", `${v.marca} ${v.modelo}`), el("span", "res-vehiculo__precio", `${cop(v.precio_dia)} / día`));
      return li;
    }));

    // Valores por defecto: recogida en la próxima hora en punto, devolución un día después
    const ahora = new Date();
    const sugerida = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate(), ahora.getHours() + 1);
    refs.inicio.min = paraInput(ahora);
    if (!refs.inicio.value) refs.inicio.value = paraInput(sugerida);
    if (!refs.fin.value) refs.fin.value = paraInput(new Date(sugerida.getTime() + 86400000));

    refs.errores.hidden = true;
    pintarTotal();
    if (!refs.dlg.open) refs.dlg.showModal();
    $("#r-nombre").focus();
  }

  function pintarTotal() {
    const ini = new Date(refs.inicio.value), fin = new Date(refs.fin.value);
    if (!refs.inicio.value || !refs.fin.value || isNaN(ini) || isNaN(fin) || fin - ini < 3600000) {
      refs.total.textContent = "Elige las fechas (mínimo 1 hora de alquiler) para ver el total estimado.";
      return;
    }
    const total = enFormulario.reduce((s, v) => s + estimar(ini, fin, v.precio_hora, v.precio_dia), 0);
    refs.total.replaceChildren(document.createTextNode("Total estimado: "), el("strong", "", cop(total)));
  }

  function mostrarErrores(mensajes) {
    refs.errores.replaceChildren(...mensajes.map((m) => el("p", "", m)));
    refs.errores.hidden = false;
    refs.errores.scrollIntoView({ block: "nearest" });
  }

  async function enviar(e) {
    e.preventDefault();
    if (!refs.form.checkValidity()) { refs.form.reportValidity(); return; }
    refs.errores.hidden = true;

    const campo = (id) => $(id).value.trim();
    const cuerpo = {
      cliente: { nombre: campo("#r-nombre"), documento: campo("#r-documento"), telefono: campo("#r-telefono"), correo: campo("#r-correo"), direccion: campo("#r-direccion") },
      vehiculos: enFormulario.map((v) => v.id_vehiculo),
      fecha_inicio: refs.inicio.value,
      fecha_fin: refs.fin.value
    };

    refs.enviar.disabled = true;
    refs.enviar.textContent = "Enviando…";
    try {
      const r = await pedir(API, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(cuerpo) });
      if (r.status === 201) {
        refs.dlg.close();
        window.RentDrive.quitar(cuerpo.vehiculos);
        window.RentDrive.recargar();                       // el catálogo ya muestra el carro como alquilado
        contexto = { correo: r.datos.cliente.correo, reservas: r.datos.reservas, notificacion: r.datos.correo, nombre: r.datos.cliente.nombre };
        pintarVista("confirmacion");
        mostrarVista();
        refs.form.reset();
        return;
      }
      if (r.status === 400 && Array.isArray(r.datos.detalles)) return mostrarErrores(r.datos.detalles);
      mostrarErrores([r.datos.error || "No se pudo registrar la reserva"]);
      if (r.status === 404 || r.status === 409) {           // alguien más pudo reservar antes
        window.RentDrive.recargar();
        window.RentDrive.sincronizarSeleccion();
      }
    } catch (error) {
      mostrarErrores([error.message]);
    } finally {
      refs.enviar.disabled = false;
      refs.enviar.textContent = "Confirmar reserva";
    }
  }

  /* ---------- 2) Pantalla de confirmación / seguimiento ---------- */
  const PASOS = [
    { titulo: "Reserva registrada", texto: "Tu reserva quedó guardada con su número." },
    { titulo: "Verificación de datos", texto: "Nuestro equipo valida tu documento y tus datos de contacto." },
    { titulo: "Entrega del vehículo", texto: "Recoges el vehículo presentando tu documento y tu número de reserva." },
    { titulo: "Devolución final", texto: "Devuelves el vehículo en la fecha acordada y se cierra la reserva." }
  ];
  // Índice del paso en curso según el estado (4 = todo completado)
  const PASO_ACTUAL = { pendiente_verificacion: 1, verificado: 2, entregado: 3, activo: 3, devuelto: 4 };
  const ETIQUETA_ESTADO = {
    pendiente_verificacion: "Pendiente de verificación", verificado: "Datos verificados", entregado: "Vehículo entregado",
    activo: "Vehículo entregado", devuelto: "Reserva finalizada", cancelado: "Reserva cancelada"
  };

  function crearPasos(estado) {
    const cancelada = estado === "cancelado";
    const actual = PASO_ACTUAL[estado] ?? 1;
    const lista = el("ol", "pasos" + (cancelada ? " pasos--cancelada" : ""));
    PASOS.forEach((p, i) => {
      const hecho = !cancelada && i < actual;
      const enCurso = !cancelada && i === actual;
      const li = el("li", `paso ${hecho ? "paso--hecho" : enCurso ? "paso--actual" : "paso--pendiente"}`);
      if (enCurso) li.setAttribute("aria-current", "step");
      li.append(
        el("span", "paso__marca", hecho ? "✓" : String(i + 1)),
        (() => {
          const d = el("div", "paso__texto");
          d.append(el("strong", "", p.titulo), el("span", "", p.texto),
            el("em", "paso__estado", hecho ? "Completado" : enCurso ? "En curso" : cancelada ? "Cancelada" : "Pendiente"));
          return d;
        })()
      );
      lista.appendChild(li);
    });
    return lista;
  }

  function crearTarjetaReserva(r) {
    const t = el("article", "reserva");
    t.setAttribute("aria-label", `Reserva ${r.numero}`);

    const cab = el("header", "reserva__cabecera");
    const bloque = el("div");
    bloque.append(el("p", "reserva__etiqueta", "Número de reserva"), el("strong", "reserva__numero", r.numero));
    const copiar = el("button", "btn btn--secundario", "Copiar número");
    copiar.type = "button";
    copiar.addEventListener("click", async () => {
      try { await navigator.clipboard.writeText(r.numero); copiar.textContent = "¡Copiado!"; }
      catch { copiar.textContent = "Selecciónalo y cópialo"; }
      setTimeout(() => { copiar.textContent = "Copiar número"; }, 2000);
    });
    cab.append(bloque, copiar);

    const datos = el("dl", "ficha");
    const fila = (a, b) => { const d = el("div"); d.append(el("dt", "", a), el("dd", "", b)); return d; };
    datos.append(
      fila("Vehículo", `${r.vehiculo.marca} ${r.vehiculo.modelo}`), fila("Placa", r.vehiculo.placa),
      fila("Recogida", legible(r.fecha_inicio)), fila("Devolución", legible(r.fecha_fin)),
      fila("Total estimado", cop(r.total)), fila("Estado", ETIQUETA_ESTADO[r.estado] || r.estado)
    );

    t.append(cab, datos);
    if (r.estado === "cancelado") t.appendChild(el("p", "aviso-error", "Esta reserva fue cancelada y el vehículo quedó liberado."));
    t.appendChild(crearPasos(r.estado));
    return t;
  }

  // modo: "confirmacion" (recién creada) | "consulta" (desde «Mi reserva»)
  function pintarVista(modo) {
    const { reservas, correo, notificacion } = contexto;
    const nodos = [];

    const h1 = el("h1", "", modo === "confirmacion" ? "¡Reserva registrada!" : "Estado de tu reserva");
    nodos.push(h1);

    if (modo === "confirmacion") {
      if (notificacion && notificacion.enviado) {
        const aviso = el("p", "aviso aviso--ok");
        aviso.setAttribute("role", "status");
        aviso.append(el("span", "aviso__icono", "✉"), document.createTextNode(" Te enviamos un correo de confirmación a "),
          el("strong", "", correo), document.createTextNode(" con tu número de reserva."));
        nodos.push(aviso);
      } else {
        const aviso = el("div", "aviso aviso--alerta");
        aviso.setAttribute("role", "alert");
        aviso.append(el("strong", "", "No pudimos enviar el correo de confirmación."),
          el("p", "", `${(notificacion && notificacion.motivo) || "Ocurrió un problema con el envío"}. Tu reserva sí quedó registrada: guarda tu número de reserva y consúltala en «Mi reserva» con el correo ${correo}.`));
        nodos.push(aviso);
      }
    }

    reservas.forEach((r) => nodos.push(crearTarjetaReserva(r)));

    const acciones = el("div", "res-acciones");
    const actualizar = el("button", "btn btn--secundario", "Actualizar estado");
    actualizar.type = "button";
    actualizar.addEventListener("click", () => refrescar(actualizar));
    const volver = el("button", "btn btn--primario", "Volver al catálogo");
    volver.type = "button";
    volver.addEventListener("click", mostrarCatalogo);
    acciones.append(actualizar, volver);
    nodos.push(acciones);

    refs.contenido.replaceChildren(...nodos);
  }

  async function refrescar(boton) {
    boton.disabled = true; boton.textContent = "Actualizando…";
    try {
      const nuevas = await Promise.all(contexto.reservas.map(async (r) => {
        const x = await pedir(`${API}/${encodeURIComponent(r.numero)}?correo=${encodeURIComponent(contexto.correo)}`);
        return x.ok ? { ...r, ...x.datos } : r;
      }));
      contexto.reservas = nuevas;
      pintarVista(contexto.modo || (contexto.notificacion ? "confirmacion" : "consulta"));
    } finally { /* el botón se vuelve a crear al repintar */ }
  }

  /* ---------- 3) Mi reserva (consulta) ---------- */
  function pintarConsulta(mensajeError = "") {
    contexto = null;
    const h1 = el("h1", "", "Consulta tu reserva");
    const intro = el("p", "res-intro", "Escribe el número de reserva que recibiste por correo y el correo con el que reservaste.");

    const form = el("form", "res-consulta");
    form.noValidate = false;
    const c1 = el("div", "campo"), c2 = el("div", "campo");
    const l1 = el("label", "", "Número de reserva"); l1.htmlFor = "q-numero";
    const i1 = el("input"); i1.id = "q-numero"; i1.required = true; i1.placeholder = "RD-000123"; i1.pattern = "[Rr][Dd]-\\d{1,9}"; i1.autocomplete = "off"; i1.title = "Formato RD-000123";
    const l2 = el("label", "", "Correo electrónico"); l2.htmlFor = "q-correo";
    const i2 = el("input"); i2.id = "q-correo"; i2.type = "email"; i2.required = true; i2.autocomplete = "email";
    c1.append(l1, i1); c2.append(l2, i2);
    const error = el("p", "aviso-error", mensajeError); error.setAttribute("role", "alert"); error.hidden = !mensajeError;
    const enviarBtn = el("button", "btn btn--primario", "Consultar"); enviarBtn.type = "submit";
    const volver = el("button", "btn btn--secundario", "Volver al catálogo"); volver.type = "button";
    volver.addEventListener("click", mostrarCatalogo);
    const acciones = el("div", "res-acciones"); acciones.append(enviarBtn, volver);
    form.append(c1, c2, error, acciones);

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!form.checkValidity()) { form.reportValidity(); return; }
      enviarBtn.disabled = true; enviarBtn.textContent = "Consultando…"; error.hidden = true;
      try {
        const correo = i2.value.trim();
        const r = await pedir(`${API}/${encodeURIComponent(i1.value.trim())}?correo=${encodeURIComponent(correo)}`);
        if (!r.ok) { error.textContent = r.datos.error || "No se pudo consultar la reserva"; error.hidden = false; return; }
        contexto = { correo, reservas: [r.datos], notificacion: null, modo: "consulta" };
        pintarVista("consulta");
        $("h1", refs.contenido).focus();
      } catch (err) {
        error.textContent = err.message; error.hidden = false;
      } finally { enviarBtn.disabled = false; enviarBtn.textContent = "Consultar"; }
    });

    refs.contenido.replaceChildren(h1, intro, form);
  }

  function abrirConsulta() { pintarConsulta(); mostrarVista(); }

  /* ---------- Eventos ---------- */
  refs.form.addEventListener("submit", enviar);
  refs.inicio.addEventListener("input", () => {
    // Mantiene la devolución al menos 1 hora después de la recogida
    if (refs.inicio.value && refs.fin.value && new Date(refs.fin.value) - new Date(refs.inicio.value) < 3600000) {
      refs.fin.value = paraInput(new Date(new Date(refs.inicio.value).getTime() + 86400000));
    }
    pintarTotal();
  });
  refs.fin.addEventListener("input", pintarTotal);
  const cerrarForm = () => refs.dlg.close();
  refs.cancelar.addEventListener("click", cerrarForm);
  refs.cerrar.addEventListener("click", cerrarForm);
  refs.dlg.addEventListener("click", (e) => { if (e.target === refs.dlg) cerrarForm(); });

  refs.btnSelReservar.addEventListener("click", () => abrir(window.RentDrive.seleccion()));
  refs.navReserva.addEventListener("click", (e) => { e.preventDefault(); history.replaceState(null, "", "#mi-reserva"); abrirConsulta(); });
  refs.navCatalogo.addEventListener("click", (e) => { e.preventDefault(); mostrarCatalogo(); });
  if (location.hash === "#mi-reserva") abrirConsulta();

  window.RentDriveReserva = { abrir };
})();
