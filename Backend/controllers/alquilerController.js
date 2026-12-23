
/**
 * Controlador de Alquileres - RentDrive API
 * -----------------------------------------------------------------------------
 * Gestiona el CRUD de contratos/reservas sobre la tabla `alquiler` en MySQL.
 *
 * Reglas de negocio y base de datos aplicadas:
 *   - `id_empleado` acepta NULL para reservas autogestionadas (web/app).
 *   - `total` admite 0 para cortesías/descuentos del 100%; en POST se calcula
 *     en el servidor salvo cortesía explícita (`total === 0`).
 *   - `fecha_fin` debe ser estrictamente posterior a `fecha_inicio`
 *     (alineado con `CONSTRAINT chk_fechas_alquiler CHECK (fecha_fin > fecha_inicio)`).
 *   - `POST /alquileres` devuelve `id_alquiler` en la raíz del JSON (201) para
 *     que el frontend pueda registrar pagos de inmediato.
 *   - Solapamientos de fechas y borrado con pagos responden `409 Conflict`.
 */

const pool = require("../db");

// Milisegundos en un día para convertir diferencias de fechas a días
const MS_POR_DIA = 1000 * 60 * 60 * 24;

/**
 * Convierte `fecha_inicio` y `fecha_fin` a objetos Date y valida que sean fechas reales.
 * Retorna `null` si alguna no es parseable.
 */
const parsearFechas = (fechaInicio, fechaFin) => {
    const inicio = new Date(fechaInicio);
    const fin = new Date(fechaFin);
    if (Number.isNaN(inicio.getTime()) || Number.isNaN(fin.getTime())) {
        return null;
    }
    return { inicio, fin };
};

// Detecta violación de clave foránea al insertar/actualizar (MySQL 1452)
const esErrorReferencia = (error) =>
    error?.errno === 1452 || error?.code === "ER_NO_REFERENCED_ROW_2";

// Detecta violación de restricción CHECK en MySQL 8+ (MySQL 3819)
const esErrorCheck = (error) =>
    error?.errno === 3819 || error?.code === "ER_CHECK_CONSTRAINT_VIOLATED";

// Detecta bloqueo de borrado por clave foránea referenciada (MySQL 1451)
const esErrorFkBorrado = (error) =>
    error?.errno === 1451 || error?.code === "ER_ROW_IS_REFERENCED_2";

/**
 * GET /alquileres
 * Devuelve todos los alquileres ordenados del más reciente al más antiguo.
 */
const listarAlquileres = async (req, res) => {
    try {
        const [filas] = await pool.query("SELECT * FROM alquiler ORDER BY id_alquiler DESC");
        return res.json(filas);
    } catch (error) {
        console.error("Error al listar alquileres:", error);
        return res.status(500).json({ error: "Error al listar alquileres" });
    }
};

/**
 * GET /alquileres/:id
 * Busca un alquiler por su clave primaria `id_alquiler`.
 */
const obtenerAlquilerPorId = async (req, res) => {
    try {
        const { id } = req.params;
        const [filas] = await pool.query(
            "SELECT * FROM alquiler WHERE id_alquiler = ?",
            [id]
        );

        if (filas.length === 0) {
            return res.status(404).json({ error: "Alquiler no encontrado" });
        }

        return res.json(filas[0]);
    } catch (error) {
        console.error("Error al buscar alquiler:", error);
        return res.status(500).json({ error: "Error al buscar alquiler" });
    }
};

/**
 * POST /alquileres
 * Crea un alquiler dentro de una transacción:
 *  1. Valida obligatorios y rango de fechas (400).
 *  2. Verifica existencia de cliente, vehículo y (si aplica) empleado (400).
 *  3. Bloquea cruces de fechas con alquileres no cancelados del mismo vehículo (409).
 *  4. Calcula el total en servidor y responde 201 con `id_alquiler`.
 */
const crearAlquiler = async (req, res) => {
    const conn = await pool.getConnection();
    try {
        const {
            estado,
            fecha_inicio,
            fecha_fin,
            total,
            id_empleado,
            id_cliente,
            id_vehiculo
        } = req.body;

        // 1. Validación de campos mínimos obligatorios
        if (!fecha_inicio || !fecha_fin || !id_cliente || !id_vehiculo) {
            return res.status(400).json({
                error: "Faltan datos obligatorios (fecha_inicio, fecha_fin, id_cliente, id_vehiculo)."
            });
        }

        // 2. Validación de formato y orden de fechas (fecha_fin > fecha_inicio)
        const fechas = parsearFechas(fecha_inicio, fecha_fin);
        if (!fechas || fechas.fin <= fechas.inicio) {
            return res.status(400).json({
                error: "Rango de fechas inválido: fecha_fin debe ser posterior a fecha_inicio."
            });
        }

        // Iniciamos transacción para que las lecturas de validación e INSERT sean atómicas
        await conn.beginTransaction();

        // 3. Verificar que exista el cliente (tabla en plural: `clientes`)
        const [[cliente]] = await conn.query(
            "SELECT id_cliente FROM clientes WHERE id_cliente = ? LIMIT 1",
            [id_cliente]
        );
        if (!cliente) {
            await conn.rollback();
            return res.status(400).json({ error: "El cliente especificado no existe." });
        }

        // 4. Verificar que exista el vehículo y obtener su tarifa base (`precio_dia`)
        const [[vehiculo]] = await conn.query(
            "SELECT id_vehiculo, precio_dia, precio_hora FROM vehiculo WHERE id_vehiculo = ? LIMIT 1",
            [id_vehiculo]
        );
        if (!vehiculo) {
            await conn.rollback();
            return res.status(400).json({ error: "El vehículo especificado no existe." });
        }

        // 5. Si se envía `id_empleado`, validar que exista; si no, queda NULL (reserva web/app)
        let empleadoFinal = null;
        if (id_empleado !== undefined && id_empleado !== null) {
            const [[empleado]] = await conn.query(
                "SELECT id_empleado FROM empleados WHERE id_empleado = ? LIMIT 1",
                [id_empleado]
            );
            if (!empleado) {
                await conn.rollback();
                return res.status(400).json({ error: "El empleado especificado no existe." });
            }
            empleadoFinal = id_empleado;
        }

        // 6. Detectar solapamiento con otros alquileres activos del mismo vehículo
        const [solapes] = await conn.query(
            `SELECT id_alquiler
            FROM alquiler
            WHERE id_vehiculo = ?
            AND estado <> 'cancelado'
            AND fecha_inicio < ?
            AND fecha_fin > ?
            LIMIT 1`,
            [id_vehiculo, fecha_fin, fecha_inicio]
        );

        if (solapes.length > 0) {
            await conn.rollback();
            return res.status(409).json({
                error: "El vehículo ya tiene un alquiler activo que se cruza con las fechas solicitadas."
            });
        }

        // 7. Calcular días (mínimo 1) y total en servidor (respetando cortesía `total === 0`)
        const dias = Math.max(1, Math.ceil((fechas.fin - fechas.inicio) / MS_POR_DIA));
        const totalCalculado =
            total === 0 ? 0 : Number((dias * Number(vehiculo.precio_dia)).toFixed(2));

        const estadoFinal = estado || "activo";

        // 8. Insertar el alquiler
        const [resultado] = await conn.query(
            `INSERT INTO alquiler
            (estado, fecha_inicio, fecha_fin, total, id_empleado, id_cliente, id_vehiculo)
            VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [
                estadoFinal,
                fecha_inicio,
                fecha_fin,
                totalCalculado,
                empleadoFinal,
                id_cliente,
                id_vehiculo
            ]
        );

        await conn.commit();

        // 9. Responder 201 exponiendo `id_alquiler` en el nivel superior para el frontend/QA
        return res.status(201).json({
            mensaje: "Alquiler registrado correctamente",
            id_alquiler: resultado.insertId,
            estado: estadoFinal,
            fecha_inicio,
            fecha_fin,
            total: totalCalculado,
            id_empleado: empleadoFinal,
            id_cliente,
            id_vehiculo
        });
    } catch (error) {
        // Revertir cualquier cambio parcial si ocurre un error inesperado
        await conn.rollback();
        console.error("Error al registrar alquiler:", error);

        if (esErrorReferencia(error)) {
            return res.status(400).json({ error: "Referencia inválida en cliente, vehículo o empleado." });
        }
        if (esErrorCheck(error)) {
            return res.status(400).json({ error: "Violación de restricción de fechas o montos en el alquiler." });
        }
        return res.status(500).json({ error: "Error al registrar alquiler" });
    } finally {
        // Liberar siempre la conexión al pool
        conn.release();
    }
};

/**
 * PUT /alquileres/:id
 * Actualiza un alquiler existente validando fechas, entidades y solapamientos
 * frente a otros registros (excluyendo el propio `id_alquiler`).
 */
const actualizarAlquiler = async (req, res) => {
    const conn = await pool.getConnection();
    try {
        const { id } = req.params;
        const {
            estado,
            fecha_inicio,
            fecha_fin,
            total,
            id_empleado,
            id_cliente,
            id_vehiculo
        } = req.body;

        // Validar presencia de campos requeridos (permitiendo `total === 0`)
        if (
            !estado ||
            !fecha_inicio ||
            !fecha_fin ||
            total === undefined ||
            total === null ||
            !id_cliente ||
            !id_vehiculo
        ) {
            return res.status(400).json({
                error: "Faltan datos obligatorios (estado, fecha_inicio, fecha_fin, total, id_cliente, id_vehiculo)."
            });
        }

        // Validar orden de fechas
        const fechas = parsearFechas(fecha_inicio, fecha_fin);
        if (!fechas || fechas.fin <= fechas.inicio) {
            return res.status(400).json({
                error: "Rango de fechas inválido: fecha_fin debe ser posterior a fecha_inicio."
            });
        }

        await conn.beginTransaction();

        // Confirmar que el alquiler a actualizar exista
        const [[actual]] = await conn.query(
            "SELECT id_alquiler FROM alquiler WHERE id_alquiler = ? LIMIT 1",
            [id]
        );
        if (!actual) {
            await conn.rollback();
            return res.status(404).json({ error: "Alquiler no encontrado" });
        }

        // Validar existencia de cliente y vehículo
        const [[cliente]] = await conn.query(
            "SELECT id_cliente FROM clientes WHERE id_cliente = ? LIMIT 1",
            [id_cliente]
        );
        const [[vehiculo]] = await conn.query(
            "SELECT id_vehiculo FROM vehiculo WHERE id_vehiculo = ? LIMIT 1",
            [id_vehiculo]
        );
        if (!cliente || !vehiculo) {
            await conn.rollback();
            return res.status(400).json({ error: "Cliente o vehículo no existe." });
        }

        // Validar empleado opcional
        let empleadoFinal = null;
        if (id_empleado !== undefined && id_empleado !== null) {
            const [[empleado]] = await conn.query(
                "SELECT id_empleado FROM empleados WHERE id_empleado = ? LIMIT 1",
                [id_empleado]
            );
            if (!empleado) {
                await conn.rollback();
                return res.status(400).json({ error: "Empleado no existe." });
            }
            empleadoFinal = id_empleado;
        }

        // Verificar solapamiento excluyendo el alquiler actual
        const [solapes] = await conn.query(
            `SELECT id_alquiler
            FROM alquiler
            WHERE id_vehiculo = ?
            AND id_alquiler <> ?
            AND estado <> 'cancelado'
            AND fecha_inicio < ?
            AND fecha_fin > ?
            LIMIT 1`,
            [id_vehiculo, id, fecha_fin, fecha_inicio]
        );

        if (solapes.length > 0) {
            await conn.rollback();
            return res.status(409).json({
                error: "El vehículo ya tiene otro alquiler activo en el rango de fechas solicitado."
            });
        }

        // Ejecutar actualización
        const [resultado] = await conn.query(
            `UPDATE alquiler SET
            estado = ?,
            fecha_inicio = ?,
            fecha_fin = ?,
            total = ?,
            id_empleado = ?,
            id_cliente = ?,
            id_vehiculo = ?
            WHERE id_alquiler = ?`,
            [estado, fecha_inicio, fecha_fin, total, empleadoFinal, id_cliente, id_vehiculo, id]
        );

        await conn.commit();

        if (resultado.affectedRows === 0) {
            return res.status(404).json({ error: "Alquiler no encontrado" });
        }

        return res.json({
            mensaje: "Alquiler actualizado correctamente",
            id_alquiler: Number(id)
        });
    } catch (error) {
        await conn.rollback();
        console.error("Error al actualizar alquiler:", error);

        if (esErrorReferencia(error)) {
            return res.status(400).json({ error: "Referencia inválida en el alquiler." });
        }
        if (esErrorCheck(error)) {
            return res.status(400).json({ error: "Violación de restricción de fechas o montos." });
        }
        return res.status(500).json({ error: "Error al actualizar alquiler" });
    } finally {
        conn.release();
    }
};

/**
 * DELETE /alquileres/:id
 * Elimina un alquiler solo si no tiene pagos registrados en `pago`.
 * Si existen pagos, responde `409 Conflict` para preservar trazabilidad.
 */
const eliminarAlquiler = async (req, res) => {
    const conn = await pool.getConnection();
    try {
        const { id } = req.params;

        await conn.beginTransaction();

        // Revisar pagos asociados antes de intentar borrar
        const [[conteo]] = await conn.query(
            "SELECT COUNT(*) AS total_pagos FROM pago WHERE id_alquiler = ?",
            [id]
        );

        if (conteo.total_pagos > 0) {
            await conn.rollback();
            return res.status(409).json({
                error: "No se puede eliminar el alquiler porque tiene pagos asociados."
            });
        }

        const [resultado] = await conn.query(
            "DELETE FROM alquiler WHERE id_alquiler = ?",
            [id]
        );

        await conn.commit();

        if (resultado.affectedRows === 0) {
            return res.status(404).json({ error: "Alquiler no encontrado" });
        }

        return res.json({
            mensaje: "Alquiler eliminado correctamente",
            id_alquiler: Number(id)
        });
    } catch (error) {
        await conn.rollback();
        console.error("Error al eliminar alquiler:", error);

        // Respaldo por si la BD bloquea el borrado vía FK `fk_pago_alquiler`
        if (esErrorFkBorrado(error)) {
            return res.status(409).json({
                error: "No se puede eliminar el alquiler porque tiene pagos asociados."
            });
        }
        return res.status(500).json({ error: "Error al eliminar alquiler" });
    } finally {
        conn.release();
    }
};

module.exports = {
    listarAlquileres,
    obtenerAlquilerPorId,
    crearAlquiler,
    actualizarAlquiler,
    eliminarAlquiler
};