// Validación y reglas de negocio de las reservas (sin dependencias externas).

const MAX_VEHICULOS = 5;
const MIN_HORAS = 1;
const MAX_DIAS = 365;
const TOLERANCIA_INICIO_MS = 5 * 60 * 1000; // se permite iniciar "ahora" aunque el formulario tarde unos minutos

// Etapas del proceso. El número de reserva solo existe después de crearla.
const FLUJO = ["pendiente_verificacion", "verificado", "entregado", "devuelto"];
const ESTADOS_RESERVA = [...FLUJO, "cancelado"];
// Transiciones permitidas (quién las ejecuta: el personal, desde el panel de administración)
const TRANSICIONES = {
    pendiente_verificacion: ["verificado", "cancelado"],
    verificado: ["entregado", "cancelado"],
    entregado: ["devuelto"],
    activo: ["devuelto"] // alquileres creados antes con el módulo "alquiler" genérico
};

const REGEX_NOMBRE = /^\p{L}[\p{L} .'’-]{2,99}$/u;
const REGEX_CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const REGEX_FECHA = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::\d{2})?$/;

// Número de reserva visible para el cliente: RD-000123
const formatearNumero = (id) => `RD-${String(id).padStart(6, "0")}`;
const parsearNumero = (texto) => {
    const m = /^RD-(\d{1,9})$/i.exec(String(texto || "").trim());
    return m ? Number(m[1]) : null;
};

const dos = (n) => String(n).padStart(2, "0");
// Fecha local "YYYY-MM-DD HH:mm" (sin zona horaria, igual que se guarda en la BD)
const fechaLocal = (d) => {
    const f = d instanceof Date ? d : new Date(d);
    return `${f.getFullYear()}-${dos(f.getMonth() + 1)}-${dos(f.getDate())} ${dos(f.getHours())}:${dos(f.getMinutes())}`;
};

// Convierte "2026-12-25T10:00" a Date local; null si no existe (p. ej. 31 de febrero)
const parsearFecha = (valor) => {
    if (typeof valor !== "string") return null;
    const m = REGEX_FECHA.exec(valor.trim());
    if (!m) return null;
    const [a, mes, d, h, mi] = m.slice(1).map(Number);
    const fecha = new Date(a, mes - 1, d, h, mi);
    const igual = fecha.getFullYear() === a && fecha.getMonth() === mes - 1 && fecha.getDate() === d
        && fecha.getHours() === h && fecha.getMinutes() === mi;
    return igual ? fecha : null;
};

// Total = días completos a tarifa diaria + horas sobrantes (nunca más que un día completo).
// Las horas se cobran por hora iniciada.
const calcularTotal = (inicio, fin, precioHora, precioDia) => {
    const horas = Math.ceil((fin.getTime() - inicio.getTime()) / 3600000);
    const dias = Math.floor(horas / 24);
    const resto = horas % 24;
    const total = dias * Number(precioDia) + Math.min(resto * Number(precioHora), Number(precioDia));
    return Math.round(total * 100) / 100;
};

const texto = (v) => (typeof v === "string" ? v.trim() : "");

// Valida el cuerpo de POST /api/reservas. Retorna { errores, datos }.
const validarReserva = (body, ahora = new Date()) => {
    const errores = [];
    const b = body && typeof body === "object" ? body : {};
    const c = b.cliente && typeof b.cliente === "object" ? b.cliente : {};
    const cliente = {};

    const nombre = texto(c.nombre).replace(/\s+/g, " ");
    if (!REGEX_NOMBRE.test(nombre)) errores.push("nombre: escribe tu nombre completo (3 a 100 letras)");
    else cliente.nombre = nombre;

    // Los documentos suelen escribirse con puntos o espacios (1.234.567.890): se normalizan
    const documento = texto(c.documento).replace(/[.\s-]/g, "");
    if (!/^[A-Za-z0-9]{5,20}$/.test(documento)) errores.push("documento: debe tener entre 5 y 20 letras o números");
    else cliente.documento = documento.toUpperCase();

    const telefono = texto(c.telefono);
    const digitos = telefono.replace(/\D/g, "");
    if (!/^\+?[\d\s-]{7,20}$/.test(telefono) || digitos.length < 7 || digitos.length > 15) {
        errores.push("telefono: escribe un número válido (7 a 15 dígitos)");
    } else cliente.telefono = telefono;

    const correo = texto(c.correo).toLowerCase();
    if (!REGEX_CORREO.test(correo) || correo.length > 100) errores.push("correo: escribe un correo electrónico válido");
    else cliente.correo = correo;

    const direccion = texto(c.direccion).replace(/\s+/g, " ");
    if (direccion.length < 5 || direccion.length > 100) errores.push("direccion: debe tener entre 5 y 100 caracteres");
    else cliente.direccion = direccion;

    // vehículos
    let vehiculos = [];
    if (!Array.isArray(b.vehiculos) || b.vehiculos.length === 0) {
        errores.push("vehiculos: selecciona al menos un vehículo");
    } else if (b.vehiculos.length > MAX_VEHICULOS) {
        errores.push(`vehiculos: máximo ${MAX_VEHICULOS} vehículos por reserva`);
    } else {
        const ids = b.vehiculos.map((v) => (Number.isInteger(v) ? v : /^\d+$/.test(String(v)) ? Number(v) : NaN));
        if (ids.some((n) => !Number.isSafeInteger(n) || n <= 0)) errores.push("vehiculos: identificadores inválidos");
        else if (new Set(ids).size !== ids.length) errores.push("vehiculos: hay vehículos repetidos");
        else vehiculos = ids;
    }

    // fechas
    const inicio = parsearFecha(b.fecha_inicio);
    const fin = parsearFecha(b.fecha_fin);
    if (!inicio) errores.push("fecha_inicio: fecha y hora inválidas");
    if (!fin) errores.push("fecha_fin: fecha y hora inválidas");
    if (inicio && fin) {
        if (inicio.getTime() < ahora.getTime() - TOLERANCIA_INICIO_MS) errores.push("fecha_inicio: no puede estar en el pasado");
        else if (fin.getTime() - inicio.getTime() < MIN_HORAS * 3600000) errores.push(`fecha_fin: el alquiler debe durar al menos ${MIN_HORAS} hora`);
        else if (fin.getTime() - inicio.getTime() > MAX_DIAS * 86400000) errores.push(`fecha_fin: el alquiler no puede superar ${MAX_DIAS} días`);
        else if (inicio.getTime() - ahora.getTime() > MAX_DIAS * 86400000) errores.push("fecha_inicio: solo se puede reservar con hasta un año de anticipación");
    }

    return { errores, datos: { cliente, vehiculos, inicio, fin } };
};

module.exports = {
    validarReserva, calcularTotal, parsearFecha, fechaLocal,
    formatearNumero, parsearNumero,
    FLUJO, ESTADOS_RESERVA, TRANSICIONES, MAX_VEHICULOS
};
