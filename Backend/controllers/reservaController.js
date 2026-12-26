const crypto = require("crypto");
const pool = require("../db");
const {
    validarReserva, calcularTotal, fechaLocal, formatearNumero, parsearNumero,
    ESTADOS_RESERVA, TRANSICIONES
} = require("../validators/reservaValidator");
const { enviarConfirmacion } = require("../services/mailer");

class ErrorHttp extends Error {
    constructor(status, mensaje) { super(mensaje); this.status = status; }
}


// Ejecuta fn(conexion) dentro de una transacción. Si MySQL aborta por deadlock (dos reservas
// compitiendo), se reintenta: es el comportamiento recomendado para este tipo de error.
const conTransaccion = async (fn, intentos = 4) => {
    for (let i = 1; ; i++) {
        const conexion = await pool.getConnection();
        try {
            await conexion.beginTransaction();
            const resultado = await fn(conexion);
            await conexion.commit();
            return resultado;
        } catch (error) {
            await conexion.rollback().catch(() => {});
            if (error.code === "ER_LOCK_DEADLOCK" && i < intentos) {
                await new Promise((r) => setTimeout(r, 20 * i + Math.random() * 40));
                continue;
            }
            throw error;
        } finally {
            conexion.release();
        }
    }
};

const SELECT_RESERVA = `
    SELECT a.id_alquiler, a.estado, a.fecha_inicio, a.fecha_fin, a.total,
           c.nombre, c.correo, c.documento, c.telefono, c.direccion,
           v.id_vehiculo, v.marca, v.modelo, v.placa
    FROM alquiler a
    JOIN clientes c ON c.id_cliente = a.id_cliente
    JOIN vehiculo v ON v.id_vehiculo = a.id_vehiculo`;

// Forma pública de una reserva (no incluye datos personales)
const aReserva = (f) => ({
    numero: formatearNumero(f.id_alquiler),
    estado: f.estado,
    fecha_inicio: fechaLocal(f.fecha_inicio),
    fecha_fin: fechaLocal(f.fecha_fin),
    total: Number(f.total),
    vehiculo: { id_vehiculo: f.id_vehiculo, marca: f.marca, modelo: f.modelo, placa: f.placa }
});

const responderError = (res, error, mensajeGenerico) => {
    if (error instanceof ErrorHttp) return res.status(error.status).json({ error: error.message });
    if (error.code === "ER_DUP_ENTRY") return res.status(409).json({ error: "El documento o el correo ya están registrados con otros datos" });
    console.error(mensajeGenerico, error);
    return res.status(500).json({ error: mensajeGenerico });
};

// POST /api/reservas  ·  registra al cliente (si es nuevo) y crea una reserva por vehículo, todo o nada
const crearReserva = async (req, res) => {
    const { errores, datos } = validarReserva(req.body);
    if (errores.length) return res.status(400).json({ error: "Datos inválidos", detalles: errores });

    let reservas;
    try {
        reservas = await conTransaccion(async (conexion) => {
            // 1) Vehículos primero: se bloquean las filas para que dos reservas simultáneas no tomen el mismo carro
            const [vehiculos] = await conexion.query(
                "SELECT * FROM vehiculo WHERE id_vehiculo IN (?) ORDER BY id_vehiculo FOR UPDATE", [datos.vehiculos]);
            if (vehiculos.length !== datos.vehiculos.length) throw new ErrorHttp(404, "Alguno de los vehículos seleccionados ya no existe");
            const ocupados = vehiculos.filter((v) => v.estado !== "disponible");
            if (ocupados.length) {
                throw new ErrorHttp(409, `Ya no está disponible: ${ocupados.map((v) => `${v.marca} ${v.modelo}`).join(", ")}`);
            }

            // Un vehículo "disponible" puede tener un alquiler futuro creado desde /api/alquiler:
            // se rechaza si las fechas se cruzan con uno que siga vigente
            const [cruces] = await conexion.query(
                `SELECT DISTINCT id_vehiculo FROM alquiler
                 WHERE id_vehiculo IN (?) AND estado NOT IN ('cancelado', 'devuelto')
                 AND fecha_inicio < ? AND fecha_fin > ?`,
                [datos.vehiculos, datos.fin, datos.inicio]);
            if (cruces.length) {
                const ids = cruces.map((x) => x.id_vehiculo);
                const nombres = vehiculos.filter((v) => ids.includes(v.id_vehiculo)).map((v) => `${v.marca} ${v.modelo}`);
                throw new ErrorHttp(409, `Ya está alquilado en esas fechas: ${nombres.join(", ")}`);
            }

            // 2) Cliente: se reutiliza solo si documento y correo coinciden con un registro existente
            const c = datos.cliente;
            const [existentes] = await conexion.query("SELECT * FROM clientes WHERE documento = ? OR correo = ?", [c.documento, c.correo]);
            let idCliente;
            if (existentes.length === 0) {
                const [r] = await conexion.query(
                    "INSERT INTO clientes (nombre, documento, telefono, correo, direccion) VALUES (?, ?, ?, ?, ?)",
                    [c.nombre, c.documento, c.telefono, c.correo, c.direccion]);
                idCliente = r.insertId;
            } else if (existentes.length === 1 && existentes[0].documento === c.documento
                && String(existentes[0].correo).toLowerCase() === c.correo) {
                idCliente = existentes[0].id_cliente;
            } else {
                throw new ErrorHttp(409, "Ese documento o correo ya está registrado con otros datos. Usa los mismos datos de tu registro anterior.");
            }

            // 3) Una reserva por vehículo; el total lo calcula el servidor (nunca se confía en el cliente)
            const creadas = [];
            for (const v of vehiculos) {
                const total = calcularTotal(datos.inicio, datos.fin, v.precio_hora, v.precio_dia);
                const [r] = await conexion.query(
                    `INSERT INTO alquiler (estado, fecha_inicio, fecha_fin, total, id_empleado, id_cliente, id_vehiculo)
                     VALUES ('pendiente_verificacion', ?, ?, ?, NULL, ?, ?)`,
                    [datos.inicio, datos.fin, total, idCliente, v.id_vehiculo]);
                await conexion.query("UPDATE vehiculo SET estado = 'alquilado' WHERE id_vehiculo = ?", [v.id_vehiculo]);
                creadas.push(aReserva({
                    id_alquiler: r.insertId, estado: "pendiente_verificacion", fecha_inicio: datos.inicio,
                    fecha_fin: datos.fin, total, id_vehiculo: v.id_vehiculo, marca: v.marca, modelo: v.modelo, placa: v.placa
                }));
            }
            return creadas;
        });
    } catch (error) {
        return responderError(res, error, "Error al registrar la reserva");
    }

    // El correo se envía DESPUÉS de confirmar la reserva: si falla, la reserva sigue siendo válida
    const correo = await enviarConfirmacion({ cliente: datos.cliente, reservas });
    res.status(201).json({
        mensaje: "Reserva registrada correctamente",
        cliente: { nombre: datos.cliente.nombre, correo: datos.cliente.correo },
        reservas,
        correo
    });
};

// GET /api/reservas/:numero?correo=...  ·  el cliente consulta su reserva (número + correo)
const obtenerReserva = async (req, res) => {
    try {
        const id = parsearNumero(req.params.numero);
        const correo = String(req.query.correo || "").trim().toLowerCase();
        // Mismo mensaje si el número no existe o el correo no coincide (no se revela cuál falló)
        const noEncontrada = () => res.status(404).json({ error: "No encontramos una reserva con ese número y correo" });
        if (id === null || !correo) return noEncontrada();

        const [filas] = await pool.query(`${SELECT_RESERVA} WHERE a.id_alquiler = ? AND c.correo = ?`, [id, correo]);
        if (filas.length === 0) return noEncontrada();
        res.json({ ...aReserva(filas[0]), cliente: { nombre: filas[0].nombre } });
    } catch (error) {
        responderError(res, error, "Error al consultar la reserva");
    }
};

// --- Administración (personal) ---
const requiereAdmin = (req, res, next) => {
    const clave = process.env.ADMIN_KEY;
    if (!clave) return res.status(403).json({ error: "Administración deshabilitada: el servidor no tiene ADMIN_KEY configurada" });
    const enviada = Buffer.from(String(req.get("x-admin-key") || ""));
    const esperada = Buffer.from(clave);
    if (enviada.length !== esperada.length || !crypto.timingSafeEqual(enviada, esperada)) {
        return res.status(401).json({ error: "Clave de administración incorrecta" });
    }
    next();
};

// GET /api/reservas  ·  lista con los datos del cliente para la verificación
const listarReservas = async (req, res) => {
    try {
        const [filas] = await pool.query(`${SELECT_RESERVA} ORDER BY a.id_alquiler DESC LIMIT 200`);
        res.json(filas.map((f) => ({
            ...aReserva(f),
            cliente: { nombre: f.nombre, documento: f.documento, telefono: f.telefono, correo: f.correo, direccion: f.direccion }
        })));
    } catch (error) {
        responderError(res, error, "Error al listar las reservas");
    }
};

// PATCH /api/reservas/:numero/estado  ·  avanza el proceso: verificado → entregado → devuelto (o cancelado)
const cambiarEstado = async (req, res) => {
    const id = parsearNumero(req.params.numero);
    const nuevo = req.body && req.body.estado;
    if (id === null) return res.status(400).json({ error: "Número de reserva inválido" });
    if (!ESTADOS_RESERVA.includes(nuevo)) return res.status(400).json({ error: `estado inválido. Valores permitidos: ${ESTADOS_RESERVA.join(", ")}` });

    try {
        await conTransaccion(async (conexion) => {
            const [filas] = await conexion.query("SELECT * FROM alquiler WHERE id_alquiler = ? FOR UPDATE", [id]);
            if (filas.length === 0) throw new ErrorHttp(404, "Reserva no encontrada");
            const actual = filas[0].estado;
            if (!(TRANSICIONES[actual] || []).includes(nuevo)) {
                throw new ErrorHttp(409, `No se puede pasar de «${actual}» a «${nuevo}»`);
            }
            await conexion.query("UPDATE alquiler SET estado = ? WHERE id_alquiler = ?", [nuevo, id]);
            // Al devolver o cancelar, el vehículo vuelve a estar disponible en el catálogo
            if (nuevo === "devuelto" || nuevo === "cancelado") {
                await conexion.query("UPDATE vehiculo SET estado = 'disponible' WHERE id_vehiculo = ? AND estado = 'alquilado'", [filas[0].id_vehiculo]);
            }
        });
    } catch (error) {
        return responderError(res, error, "Error al actualizar la reserva");
    }
    res.json({ mensaje: "Estado actualizado", numero: formatearNumero(id), estado: nuevo });
};

module.exports = { crearReserva, obtenerReserva, listarReservas, cambiarEstado, requiereAdmin };
