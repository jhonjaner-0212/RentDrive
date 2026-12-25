// Validación de datos del catálogo de vehículos (sin dependencias externas).

const ESTADOS = ["disponible", "alquilado", "mantenimiento"];

// Placa colombiana: 3 letras + 3 dígitos (carro, ABC123) o 3 letras + 2 dígitos + 1 letra/dígito (moto, ABC12D).
// Se acepta con o sin guion y se guarda normalizada: MAYÚSCULAS y sin guion.
const REGEX_PLACA = /^[A-Z]{3}\d{2}[A-Z0-9]$/;

const PRECIO_MAXIMO = 99999999.99; // límite de DECIMAL(10,2)

const esTexto = (v) => typeof v === "string";

// Devuelve el id como entero positivo, o null si no es válido
const validarId = (valor) => {
    if (!/^\d+$/.test(String(valor))) return null;
    const n = Number(valor);
    return Number.isSafeInteger(n) && n > 0 ? n : null;
};

// Convierte a número solo si es un número real (acepta "15000" o 15000; rechaza "", "abc", null, NaN)
const aNumero = (v) => {
    if (typeof v === "number") return Number.isFinite(v) ? v : NaN;
    if (esTexto(v) && v.trim() !== "") return Number(v);
    return NaN;
};

// Valida y normaliza el cuerpo de un vehículo.
// Retorna { errores: string[], datos: objeto normalizado }
const validarVehiculo = (body) => {
    const errores = [];
    const datos = {};
    const b = body && typeof body === "object" ? body : {};

    // marca
    if (!esTexto(b.marca) || !b.marca.trim()) {
        errores.push("marca es obligatoria");
    } else if (b.marca.trim().length < 2 || b.marca.trim().length > 50) {
        errores.push("marca debe tener entre 2 y 50 caracteres");
    } else {
        datos.marca = b.marca.trim();
    }

    // modelo
    if (!esTexto(b.modelo) || !b.modelo.trim()) {
        errores.push("modelo es obligatorio");
    } else if (b.modelo.trim().length > 100) {
        errores.push("modelo no puede superar 100 caracteres");
    } else {
        datos.modelo = b.modelo.trim();
    }

    // placa
    if (!esTexto(b.placa) || !b.placa.trim()) {
        errores.push("placa es obligatoria");
    } else {
        const placa = b.placa.trim().toUpperCase().replace(/-/g, "");
        if (!REGEX_PLACA.test(placa)) {
            errores.push("placa inválida (formato esperado: ABC123 o ABC12D)");
        } else {
            datos.placa = placa;
        }
    }

    // precios
    const precioHora = aNumero(b.precio_hora);
    const precioDia = aNumero(b.precio_dia);

    if (Number.isNaN(precioHora) || precioHora <= 0) {
        errores.push("precio_hora debe ser un número mayor a 0");
    } else if (precioHora > PRECIO_MAXIMO) {
        errores.push("precio_hora excede el valor máximo permitido");
    } else {
        datos.precio_hora = precioHora;
    }

    if (Number.isNaN(precioDia) || precioDia <= 0) {
        errores.push("precio_dia debe ser un número mayor a 0");
    } else if (precioDia > PRECIO_MAXIMO) {
        errores.push("precio_dia excede el valor máximo permitido");
    } else {
        datos.precio_dia = precioDia;
    }

    // Regla de coherencia: el día no puede costar menos que una sola hora
    if (datos.precio_hora !== undefined && datos.precio_dia !== undefined && datos.precio_dia < datos.precio_hora) {
        errores.push("precio_dia no puede ser menor que precio_hora");
    }

    // estado (opcional al crear: por defecto 'disponible')
    if (b.estado === undefined || b.estado === null || b.estado === "") {
        datos.estado = "disponible";
    } else if (!ESTADOS.includes(b.estado)) {
        errores.push(`estado inválido. Valores permitidos: ${ESTADOS.join(", ")}`);
    } else {
        datos.estado = b.estado;
    }

    return { errores, datos };
};

module.exports = { validarVehiculo, validarId, ESTADOS, REGEX_PLACA };
