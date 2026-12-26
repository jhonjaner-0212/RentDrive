/* =====================================================================
   RentDrive · Catálogo de vehículos (cliente)
   - Consulta el API REST del servidor (GET /api/vehiculos)
   - Filtra EN EL SERVIDOR (los filtros viajan como query string)
   - Muestra el detalle de un vehículo (GET /api/vehiculos/:id)
   - Permite seleccionar vehículos y estimar el costo
   ===================================================================== */
(() => {
  "use strict";

  /* ---------- Configuración ---------- */
  // Servido por Express => misma URL ("/api"). Abierto como archivo => apunta al puerto 3000.
  const API = location.protocol === "file:" ? "http://localhost:3000/api/vehiculos" : "/api/vehiculos";
  const CLAVE_SELECCION = "rentdrive.seleccion";
  const ESPERA_BUSQUEDA_MS = 300;

  const ETIQUETA_ESTADO = {
    disponible: "Disponible",
    alquilado: "Alquilado",
    mantenimiento: "En mantenimiento"
  };

  const moneda = new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 0 });
  const cop = (n) => moneda.format(Number(n));

  /* ---------- Utilidades DOM ---------- */
  const $ = (selector, raiz = document) => raiz.querySelector(selector);

  // Crea un elemento; el contenido SIEMPRE se inserta como texto (evita XSS con datos del servidor)
  const el = (etiqueta, clases = "", texto = "") => {
    const nodo = document.createElement(etiqueta);
    if (clases) nodo.className = clases;
    if (texto !== "") nodo.textContent = texto;
    return nodo;
  };

  const refs = {
    form: $("#form-filtros"),
    detalleFiltros: $("#detalle-filtros"),
    q: $("#f-q"),
    marca: $("#f-marca"),
    estado: $("#f-estado"),
    min: $("#f-min"),
    max: $("#f-max"),
    orden: $("#f-orden"),
    aviso: $("#aviso-filtros"),
    btnLimpiar: $("#btn-limpiar"),
    lista: $("#lista-vehiculos"),
    contador: $("#contador"),
    vacio: $("#estado-vacio"),
    tpl: $("#tpl-tarjeta"),
    dlg: $("#dlg-detalle"),
    dlgTitulo: $("#dlg-titulo"),
    dlgCuerpo: $("#dlg-cuerpo"),
    dlgCerrar: $("#dlg-cerrar"),
    sel: $("#seleccion"),
    selCantidad: $("#sel-cantidad"),
    selTotal: $("#sel-total"),
    selToggle: $("#btn-sel-toggle"),
    selDetalle: $("#sel-detalle"),
    selLista: $("#sel-lista"),
    selCant: $("#sel-cant"),
    selUnidad: $("#sel-unidad"),
    selVaciar: $("#btn-sel-vaciar")
  };

  /* ---------- Estado de la aplicación ---------- */
  const estado = {
    vehiculos: [],                  // resultado actual del servidor
    seleccion: new Map(),           // id_vehiculo -> vehículo
    peticion: null,                 // AbortController de la consulta en curso
    turnoDetalle: 0,                // identifica la última solicitud de detalle (descarta respuestas viejas)
    ultimoFoco: null                // elemento que abrió el diálogo (para devolver el foco)
  };

  /* ---------- Comunicación con el servidor ---------- */
  async function pedirJson(url, opciones = {}) {
    let respuesta;
    try {
      respuesta = await fetch(url, opciones);
    } catch (e) {
      if (e.name === "AbortError") throw e;
      const error = new Error("No se pudo conectar con el servidor. Verifica que esté encendido (npm start en /Backend).");
      error.red = true;
      throw error;
    }
    let datos = null;
    try { datos = await respuesta.json(); } catch { /* respuesta sin JSON */ }
    if (!respuesta.ok) {
      const error = new Error((datos && datos.error) || `Error ${respuesta.status} del servidor`);
      error.status = respuesta.status;
      throw error;
    }
    return datos;
  }

  /* ---------- Ilustración del vehículo (SVG generado) ---------- */
  // El color depende de la marca para distinguir visualmente los vehículos.
  function tonoDeMarca(marca) {
    let h = 0;
    for (const ch of String(marca)) h = (h * 31 + ch.charCodeAt(0)) % 360;
    return h;
  }

  function crearIlustracion(marca) {
    const tono = tonoDeMarca(marca);
    const cuerpo = `hsl(${tono} 62% 46%)`;
    const oscuro = `hsl(${tono} 62% 32%)`;
    const contenedor = el("span");
    // Solo se interpolan números calculados por nosotros; ningún dato del servidor
    contenedor.innerHTML = `
      <svg viewBox="0 0 240 110" role="img" aria-hidden="true" focusable="false">
        <ellipse cx="120" cy="98" rx="100" ry="7" fill="rgba(15,23,42,.14)"/>
        <path d="M18 78c0-9 4-15 12-17l22-5 22-24c4-4 8-6 14-6h50c6 0 11 2 15 6l24 24 24 5c8 2 13 8 13 16v9c0 3-2 5-5 5h-12a22 22 0 0 0-44 0H93a22 22 0 0 0-44 0H23c-3 0-5-2-5-5v-8Z" fill="${cuerpo}"/>
        <path d="M80 56l16-20c2-2 4-3 7-3h32c3 0 5 1 7 3l18 20H80Z" fill="#dff0ff" opacity=".92"/>
        <path d="M122 33v23" stroke="${oscuro}" stroke-width="3"/>
        <rect x="30" y="66" width="16" height="6" rx="3" fill="#ffd966"/>
        <rect x="196" y="66" width="14" height="6" rx="3" fill="#ff6b6b"/>
        <g><circle cx="71" cy="87" r="17" fill="#1b2433"/><circle cx="71" cy="87" r="8" fill="#cbd5e6"/>
           <circle cx="169" cy="87" r="17" fill="#1b2433"/><circle cx="169" cy="87" r="8" fill="#cbd5e6"/></g>
      </svg>`;
    return contenedor.firstElementChild;
  }

  /* ---------- Tarjetas del catálogo ---------- */
  function crearTarjeta(v) {
    const nodo = refs.tpl.content.firstElementChild.cloneNode(true);
    const articulo = $(".tarjeta", nodo);

    $("[data-imagen]", nodo).appendChild(crearIlustracion(v.marca));
    const etiqueta = $("[data-estado]", nodo);
    etiqueta.textContent = ETIQUETA_ESTADO[v.estado] || v.estado;
    etiqueta.classList.add(`estado--${v.estado}`);
    $("[data-marca]", nodo).textContent = v.marca;
    $("[data-modelo]", nodo).textContent = v.modelo;
    $("[data-placa]", nodo).textContent = v.placa;
    $("[data-hora]", nodo).textContent = cop(v.precio_hora);
    $("[data-dia]", nodo).textContent = cop(v.precio_dia);

    articulo.dataset.id = v.id_vehiculo;
    if (v.estado !== "disponible") articulo.classList.add("tarjeta--no-disponible");

    const btnDetalle = $('[data-accion="detalle"]', nodo);
    btnDetalle.setAttribute("aria-label", `Ver detalle de ${v.marca} ${v.modelo}`);

    const btnSel = $('[data-accion="seleccionar"]', nodo);
    btnSel.setAttribute("aria-label", `Seleccionar ${v.marca} ${v.modelo}`);
    if (v.estado !== "disponible") {
      btnSel.disabled = true;
      btnSel.textContent = "No disponible";
    }
    return nodo;
  }

  function pintarCatalogo() {
    refs.lista.replaceChildren(...estado.vehiculos.map(crearTarjeta));
    refs.lista.setAttribute("aria-busy", "false");
    actualizarBotonesSeleccion();
  }

  function mostrarCargando() {
    refs.vacio.hidden = true;
    refs.lista.setAttribute("aria-busy", "true");
    refs.lista.replaceChildren(...Array.from({ length: 6 }, () => {
      const li = el("li");
      li.appendChild(el("div", "esqueleto"));
      return li;
    }));
    refs.contador.textContent = "Consultando vehículos…";
  }

  function mostrarMensaje(titulo, texto, { error = false, accion = null } = {}) {
    refs.vacio.className = "mensaje" + (error ? " mensaje--error" : "");
    refs.vacio.replaceChildren(el("strong", "", titulo), el("span", "", texto));
    if (accion) {
      const b = el("button", "btn btn--secundario", accion.texto);
      b.type = "button";
      b.addEventListener("click", accion.fn);
      refs.vacio.appendChild(b);
    }
    refs.vacio.hidden = false;
    refs.lista.replaceChildren();
    refs.lista.setAttribute("aria-busy", "false");
  }

  /* ---------- Filtros ---------- */
  function leerFiltros() {
    const params = new URLSearchParams();
    const dato = new FormData(refs.form);
    for (const [clave, valor] of dato.entries()) {
      const limpio = String(valor).trim();
      if (limpio && !(clave === "orden" && limpio === "reciente")) params.set(clave, limpio);
    }
    return params;
  }

  function hayFiltrosActivos() {
    const p = leerFiltros();
    p.delete("orden");
    return p.size > 0;
  }

  // Validación en el cliente (el servidor vuelve a validar: nunca se confía solo en el cliente)
  function validarFiltros() {
    const min = refs.min.value === "" ? null : Number(refs.min.value);
    const max = refs.max.value === "" ? null : Number(refs.max.value);
    let mensaje = "";
    if ((min !== null && min < 0) || (max !== null && max < 0)) {
      mensaje = "Los precios no pueden ser negativos.";
    } else if (min !== null && max !== null && min > max) {
      mensaje = "El precio mínimo no puede ser mayor que el máximo.";
    }
    refs.aviso.hidden = !mensaje;
    refs.aviso.textContent = mensaje;
    return !mensaje;
  }

  async function cargarVehiculos() {
    if (!validarFiltros()) return;

    if (estado.peticion) estado.peticion.abort();      // descarta la consulta anterior (evita respuestas desordenadas)
    const control = new AbortController();
    estado.peticion = control;

    mostrarCargando();
    const consulta = leerFiltros().toString();

    try {
      const datos = await pedirJson(consulta ? `${API}?${consulta}` : API, { signal: control.signal });
      estado.vehiculos = datos;

      if (datos.length === 0) {
        refs.contador.textContent = "0 vehículos";
        mostrarMensaje(
          "No encontramos vehículos",
          hayFiltrosActivos() ? "Prueba cambiando o limpiando los filtros." : "Aún no hay vehículos registrados en el catálogo.",
          hayFiltrosActivos() ? { accion: { texto: "Limpiar filtros", fn: limpiarFiltros } } : {}
        );
        return;
      }
      refs.vacio.hidden = true;
      refs.contador.textContent = datos.length === 1 ? "1 vehículo" : `${datos.length} vehículos`;
      pintarCatalogo();
    } catch (e) {
      if (e.name === "AbortError") return;            // hay una consulta más reciente en curso
      refs.contador.textContent = "No se pudo cargar";
      mostrarMensaje("No pudimos cargar el catálogo", e.message, { error: true, accion: { texto: "Reintentar", fn: cargarVehiculos } });
    }
  }

  async function cargarMarcas() {
    try {
      const marcas = await pedirJson(`${API}/marcas`);
      const actual = refs.marca.value;
      refs.marca.replaceChildren(new Option("Todas las marcas", ""), ...marcas.map((m) => new Option(m, m)));
      refs.marca.value = actual;
    } catch { /* si falla, el filtro de marca queda solo con "Todas" */ }
  }

  function limpiarFiltros() {
    refs.form.reset();
    cargarVehiculos();
  }

  let temporizador = null;
  function consultarConEspera() {
    clearTimeout(temporizador);
    temporizador = setTimeout(cargarVehiculos, ESPERA_BUSQUEDA_MS);
  }

  /* ---------- Detalle del vehículo ---------- */
  async function abrirDetalle(id, origen = null) {
    const turno = ++estado.turnoDetalle;
    estado.ultimoFoco = origen || document.activeElement;
    refs.dlgTitulo.textContent = "Detalle del vehículo";
    refs.dlgCuerpo.replaceChildren(el("p", "", "Consultando información del vehículo…"));
    if (!refs.dlg.open) refs.dlg.showModal();

    try {
      const v = await pedirJson(`${API}/${encodeURIComponent(id)}`);   // el detalle se pide al servidor
      // Si el usuario cerró el diálogo (o pidió otro vehículo) mientras tanto, se ignora esta respuesta
      if (turno !== estado.turnoDetalle || !refs.dlg.open) return;
      pintarDetalle(v);
      history.replaceState(null, "", `#vehiculo-${v.id_vehiculo}`);
    } catch (e) {
      if (turno !== estado.turnoDetalle || !refs.dlg.open) return;
      refs.dlgTitulo.textContent = "No se pudo mostrar el vehículo";
      const msg = e.status === 404 ? "Este vehículo ya no existe en el catálogo." : e.message;
      refs.dlgCuerpo.replaceChildren(el("p", "aviso-error", msg));
    }
  }

  function filaFicha(titulo, valor) {
    const fila = el("div");
    fila.append(el("dt", "", titulo), el("dd", "", valor));
    return fila;
  }

  function pintarDetalle(v) {
    refs.dlgTitulo.textContent = `${v.marca} ${v.modelo}`;

    const imagen = el("div", "detalle__imagen");
    imagen.appendChild(crearIlustracion(v.marca));

    const etiqueta = el("p", `estado estado--${v.estado}`, ETIQUETA_ESTADO[v.estado] || v.estado);

    const ficha = el("dl", "ficha");
    ficha.append(
      filaFicha("Marca", v.marca),
      filaFicha("Modelo", v.modelo),
      filaFicha("Placa", v.placa),
      filaFicha("Precio por hora", cop(v.precio_hora)),
      filaFicha("Precio por día", cop(v.precio_dia)),
      filaFicha("Código", `#${v.id_vehiculo}`)
    );

    const disponible = v.estado === "disponible";
    const acciones = el("div", "detalle__acciones");

    // Estimador rápido de costo
    const estimador = el("div", "estimador");
    const etqCant = el("label", "", "Calcula tu costo estimado");
    etqCant.htmlFor = "est-cant";
    const fila = el("div", "duracion");
    const cant = el("input"); cant.type = "number"; cant.id = "est-cant"; cant.min = "1"; cant.max = "365"; cant.value = "1"; cant.inputMode = "numeric";
    const unidad = el("select"); unidad.setAttribute("aria-label", "Unidad de tiempo");
    unidad.append(new Option("día(s)", "dias"), new Option("hora(s)", "horas"));
    fila.append(cant, unidad);
    const total = el("p", "estimador__total");
    const calc = () => {
      const n = Math.floor(Number(cant.value));
      const maximo = unidad.value === "dias" ? 365 : 720;
      if (!(n >= 1) || n > maximo) { total.textContent = `Ingresa un valor entre 1 y ${maximo}.`; return; }
      const tarifa = unidad.value === "dias" ? v.precio_dia : v.precio_hora;
      total.replaceChildren(document.createTextNode("Total estimado: "), el("strong", "", cop(n * Number(tarifa))));
    };
    cant.addEventListener("input", calc);
    unidad.addEventListener("change", calc);
    calc();
    estimador.append(etqCant, fila, total);

    const btnSel = el("button", "btn btn--primario");
    btnSel.type = "button";
    btnSel.dataset.accion = "seleccionar-detalle";
    const pintarBoton = () => {
      if (!disponible) { btnSel.textContent = "No disponible actualmente"; btnSel.disabled = true; return; }
      if (estado.seleccion.has(v.id_vehiculo)) { btnSel.textContent = "Quitar de mi selección"; btnSel.className = "btn btn--quitar"; }
      else { btnSel.textContent = "Seleccionar este vehículo"; btnSel.className = "btn btn--primario"; }
    };
    pintarBoton();
    btnSel.addEventListener("click", () => { alternarSeleccion(v); pintarBoton(); });

    const btnCerrar = el("button", "btn btn--secundario", "Volver al catálogo");
    btnCerrar.type = "button";
    btnCerrar.addEventListener("click", () => refs.dlg.close());
    const btnReservar = el("button", "btn btn--primario", "Reservar este vehículo");
    btnReservar.type = "button";
    btnReservar.hidden = !disponible;
    btnReservar.addEventListener("click", () => { refs.dlg.close(); window.RentDriveReserva.abrir([v]); });
    acciones.append(btnReservar, btnSel, btnCerrar);

    refs.dlgCuerpo.replaceChildren(imagen, etiqueta, ficha, ...(disponible ? [estimador] : []), acciones);
  }

  function cerrarDetalle() {
    // El evento "close" es asíncrono: si ya se abrió otro detalle, no se debe tocar el nuevo
    if (refs.dlg.open) return;
    estado.turnoDetalle++;   // invalida cualquier consulta de detalle que siga en vuelo
    if (location.hash.startsWith("#vehiculo-")) history.replaceState(null, "", location.pathname + location.search);
    if (estado.ultimoFoco && document.contains(estado.ultimoFoco)) estado.ultimoFoco.focus();
  }

  /* ---------- Selección de vehículos ---------- */
  function guardarSeleccion() {
    try {
      sessionStorage.setItem(CLAVE_SELECCION, JSON.stringify({
        ids: [...estado.seleccion.keys()],
        cantidad: refs.selCant.value,
        unidad: refs.selUnidad.value
      }));
    } catch { /* almacenamiento no disponible: la selección vive solo en memoria */ }
  }

  function alternarSeleccion(v) {
    if (estado.seleccion.has(v.id_vehiculo)) estado.seleccion.delete(v.id_vehiculo);
    else if (v.estado === "disponible") estado.seleccion.set(v.id_vehiculo, v);
    pintarSeleccion();
    actualizarBotonesSeleccion();
    guardarSeleccion();
  }

  function actualizarBotonesSeleccion() {
    refs.lista.querySelectorAll(".tarjeta").forEach((tarjeta) => {
      const id = Number(tarjeta.dataset.id);
      const v = estado.vehiculos.find((x) => x.id_vehiculo === id);
      const btn = $('[data-accion="seleccionar"]', tarjeta);
      const elegido = estado.seleccion.has(id);
      tarjeta.classList.toggle("tarjeta--seleccionada", elegido);
      if (!v || v.estado !== "disponible") return;
      btn.textContent = elegido ? "✓ Seleccionado" : "Seleccionar";
      btn.className = "btn " + (elegido ? "btn--elegido" : "btn--primario");
      btn.setAttribute("aria-pressed", String(elegido));
    });
  }

  function duracionValida() {
    const n = Math.floor(Number(refs.selCant.value));
    const maximo = refs.selUnidad.value === "dias" ? 365 : 720;
    return n >= 1 && n <= maximo ? n : null;
  }

  function pintarSeleccion() {
    const total = estado.seleccion.size;
    refs.sel.hidden = total === 0;
    refs.selCantidad.textContent = String(total);

    const n = duracionValida();
    const esDias = refs.selUnidad.value === "dias";
    let suma = 0;

    refs.selLista.replaceChildren(...[...estado.seleccion.values()].map((v) => {
      const tarifa = Number(esDias ? v.precio_dia : v.precio_hora);
      const subtotal = n ? n * tarifa : 0;
      suma += subtotal;

      const li = el("li", "sel-item");
      const info = el("div", "sel-item__info");
      info.append(
        el("p", "sel-item__nombre", `${v.marca} ${v.modelo}`),
        el("p", "sel-item__sub", n ? `${n} × ${cop(tarifa)} = ${cop(subtotal)}` : `Placa ${v.placa}`)
      );
      const quitar = el("button", "btn btn--quitar", "Quitar");
      quitar.type = "button";
      quitar.setAttribute("aria-label", `Quitar ${v.marca} ${v.modelo} de la selección`);
      quitar.addEventListener("click", () => alternarSeleccion(v));
      li.append(info, quitar);
      return li;
    }));

    refs.selTotal.textContent = n ? cop(suma) : "—";
    refs.selCant.setAttribute("aria-invalid", String(!n));

    if (total === 0) alternarPanelSeleccion(false);
    ajustarEspacioInferior();
  }

  function alternarPanelSeleccion(abrir) {
    refs.selDetalle.hidden = !abrir;
    refs.selToggle.setAttribute("aria-expanded", String(abrir));
    refs.selToggle.textContent = abrir ? "Ocultar detalle" : "Ver detalle";
    ajustarEspacioInferior();
  }

  // Evita que la barra fija tape el final de la página
  function ajustarEspacioInferior() {
    const alto = refs.sel.hidden ? 0 : refs.sel.offsetHeight;
    document.documentElement.style.setProperty("--alto-barra-sel", `${alto}px`);
  }

  // Al recargar, se recupera la selección y se vuelve a consultar al servidor
  // para descartar vehículos que ya no existan o ya no estén disponibles.
  async function restaurarSeleccion() {
    let guardado = null;
    try { guardado = JSON.parse(sessionStorage.getItem(CLAVE_SELECCION) || "null"); } catch { /* ignorar */ }
    if (!guardado || !Array.isArray(guardado.ids) || guardado.ids.length === 0) return;

    if (Number(guardado.cantidad) >= 1) refs.selCant.value = guardado.cantidad;
    if (guardado.unidad === "dias" || guardado.unidad === "horas") refs.selUnidad.value = guardado.unidad;

    const resultados = await Promise.allSettled(guardado.ids.map((id) => pedirJson(`${API}/${encodeURIComponent(id)}`)));
    resultados.forEach((r) => {
      if (r.status === "fulfilled" && r.value.estado === "disponible") estado.seleccion.set(r.value.id_vehiculo, r.value);
    });
    pintarSeleccion();
    actualizarBotonesSeleccion();
    guardarSeleccion();
  }

  /* ---------- Eventos ---------- */
  function iniciarEventos() {
    refs.form.addEventListener("submit", (e) => { e.preventDefault(); cargarVehiculos(); });
    refs.q.addEventListener("input", consultarConEspera);
    refs.min.addEventListener("input", consultarConEspera);
    refs.max.addEventListener("input", consultarConEspera);
    [refs.marca, refs.estado, refs.orden].forEach((c) => c.addEventListener("change", cargarVehiculos));
    refs.btnLimpiar.addEventListener("click", limpiarFiltros);

    // Delegación de eventos: un solo listener para todos los botones de las tarjetas
    refs.lista.addEventListener("click", (e) => {
      const boton = e.target.closest("button[data-accion]");
      if (!boton) return;
      const id = Number(boton.closest(".tarjeta").dataset.id);
      const v = estado.vehiculos.find((x) => x.id_vehiculo === id);
      if (!v) return;
      if (boton.dataset.accion === "detalle") abrirDetalle(id, boton);
      if (boton.dataset.accion === "seleccionar") alternarSeleccion(v);
    });

    refs.dlg.addEventListener("close", cerrarDetalle);
    refs.dlgCerrar.addEventListener("click", () => refs.dlg.close());
    // Clic fuera del recuadro (en el fondo oscuro) cierra el diálogo
    refs.dlg.addEventListener("click", (e) => { if (e.target === refs.dlg) refs.dlg.close(); });

    refs.selToggle.addEventListener("click", () => alternarPanelSeleccion(refs.selDetalle.hidden));
    refs.selVaciar.addEventListener("click", () => { estado.seleccion.clear(); pintarSeleccion(); actualizarBotonesSeleccion(); guardarSeleccion(); });
    refs.selCant.addEventListener("input", () => { pintarSeleccion(); guardarSeleccion(); });
    refs.selUnidad.addEventListener("change", () => { pintarSeleccion(); guardarSeleccion(); });

    // Filtros abiertos en escritorio y cerrados en móvil
    const escritorio = window.matchMedia("(min-width: 960px)");
    const ajustar = () => { refs.detalleFiltros.open = escritorio.matches; };
    ajustar();
    escritorio.addEventListener("change", ajustar);

    window.addEventListener("resize", ajustarEspacioInferior);
    window.addEventListener("hashchange", abrirDesdeHash);
  }

  // Enlace directo: index.html#vehiculo-3 abre el detalle del vehículo 3
  function abrirDesdeHash() {
    const m = /^#vehiculo-(\d+)$/.exec(location.hash);
    if (m && !refs.dlg.open) abrirDetalle(Number(m[1]));
  }

  /* ---------- Interfaz para el módulo de reservas (js/reserva.js) ---------- */
  window.RentDrive = {
    seleccion: () => [...estado.seleccion.values()],
    recargar: cargarVehiculos,
    quitar(ids) {
      ids.forEach((id) => estado.seleccion.delete(id));
      pintarSeleccion(); actualizarBotonesSeleccion(); guardarSeleccion();
    },
    // Vuelve a consultar al servidor y descarta de la selección lo que ya no esté disponible
    async sincronizarSeleccion() {
      const resultados = await Promise.allSettled([...estado.seleccion.keys()].map((id) => pedirJson(`${API}/${encodeURIComponent(id)}`)));
      estado.seleccion.clear();
      resultados.forEach((r) => { if (r.status === "fulfilled" && r.value.estado === "disponible") estado.seleccion.set(r.value.id_vehiculo, r.value); });
      pintarSeleccion(); actualizarBotonesSeleccion(); guardarSeleccion();
    }
  };

  /* ---------- Arranque ---------- */
  async function iniciar() {
    $("#anio").textContent = String(new Date().getFullYear());
    iniciarEventos();
    await Promise.all([cargarMarcas(), cargarVehiculos()]);
    await restaurarSeleccion();
    abrirDesdeHash();
  }

  iniciar();
})();
