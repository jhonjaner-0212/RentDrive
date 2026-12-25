
/**
 * Controlador de Alquileres - RentDrive API
 * -----------------------------------------------------------------------------
 * Gestiona el CRUD de contratos/reservas sobre la tabla `alquiler` en MySQL.
 *
 * Reglas de negocio y consistencia aplicadas:
 * - `id_empleado` acepta NULL para reservas autogestionadas (web/app).
 * - `total` debe ser estrictamente mayor a 0 (> 0). Cero, negativos o valores
 * no numéricos se rechazan con `400 Bad Request`.
 * - El servidor es la fuente de verdad para el cálculo (`dias * precio_dia`)
 * tanto en `POST` como en `PUT`.
 * - `fecha_fin` debe ser estrictamente posterior a `fecha_inicio`
 * (alineado con `CONSTRAINT chk_fechas_alquiler CHECK (fecha_fin > fecha_inicio)`).
 * - `POST /alquileres` devuelve `id_alquiler` en la raíz del JSON (201).
 * - Solapamientos de fechas y borrado con pagos responden `409 Conflict`.
 */

const pool = require("../db");

// Milisegundos en un día calendario para normalizar duraciones de alquiler
const MS_POR_DIA = 1000 * 60 * 60 * 24;

/**
 * Parsea y valida `fecha_inicio` y `fecha_fin`.
 * Retorna `null` si alguna fecha no es válida.
 */
const parsearFechas = (fechaInicio, fechaFin) => {
    const inicio = new Date(fechaInicio);
    const fin = new Date(fechaFin);
    if (Number.isNaN(inicio.getTime()) || Number.isNaN(fin.getTime())) {
        return null;
    }
    return { inicio, fin };
};

/**
 * Valida que un monto opcional (si viene informado) sea numérico y > 0.
 * Retorna `{ valido: true, valor }` o `{ valido: false, motivo }`.
 */
const validarTotalOpcional = (total) => {
    if (total === undefined || total === null || total === "") {
        return { valido: true, valor: null };
    }
    const numerico = Number(total);
    if (!Number.isFinite(numerico) || numerico <= 0) {
        return {
            valido: false,
            motivo: "El total del alquiler debe ser un número mayor a 0."
        };
    }
    return { valido: true, valor: Number(numerico.toFixed(2)) };
};

/**
 * Calcula el total en servidor a partir del rango de fechas y `precio_dia`.
 * Retorna `{ ok: true, dias, total }` o `{ ok: false, motivo }`.
 */
const calcularTotalServidor = (fechas, precioDiaRaw) => {
    const precioDia = Number(precioDiaRaw);
    if (!Number.isFinite(precioDia) || precioDia <= 0) {
        return {
            ok: false,
            motivo: "El vehículo no tiene una tarifa diaria válida configurada."
        };
    }
    const dias = Math.max(1, Math.ceil((fechas.fin - fechas.inicio) / MS_POR_DIA));
    const total = Number((dias * precioDia).toFixed(2));
    if (!Number.isFinite(total) || total <= 0) {
        return {
            ok: false,
            motivo: "El total calculado del alquiler debe ser mayor a 0."
        };
    }
    return { ok: true, dias, total };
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
 * Crea un alquiler dentro de una transacción atómica:
 * 1. Valida obligatorios, rango de fechas y `total` opcional (400).
 * 2. Verifica existencia de cliente, vehículo y (si aplica) empleado (400).
 * 3. Bloquea cruces de fechas con alquileres no cancelados del mismo vehículo (409).
 * 4. Calcula el total en servidor (`dias * precio_dia`) y responde 201.
 */
const crearAlquiler = async (req, res) => {
    let conn;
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

        // 3. Rechazar explícitamente totales <= 0 o no numéricos antes de abrir transacción
        const validacionTotal = validarTotalOpcional(total);
        if (!validacionTotal.valido) {
            return res.status(400).json({ error: validacionTotal.motivo });
        }

        conn = await pool.getConnection();
        await conn.beginTransaction();

        // 4. Verificar existencia del cliente
        const [[cliente]] = await conn.query(
            "SELECT id_cliente FROM clientes WHERE id_cliente = ? LIMIT 1",
            [id_cliente]
        );
        if (!cliente) {
            await conn.rollback();
            return res.status(400).json({ error: "El cliente especificado no existe." });
        }

        // 5. Verificar existencia del vehículo y obtener su tarifa diaria base
        const [[vehiculo]] = await conn.query(
            "SELECT id_vehiculo, precio_dia, precio_hora FROM vehiculo WHERE id_vehiculo = ? LIMIT 1",
            [id_vehiculo]
        );
        if (!vehiculo) {
            await conn.rollback();
            return res.status(400).json({ error: "El vehículo especificado no existe." });
        }

        // 6. Validar empleado opcional (NULL para reservas autogestionadas)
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

        // 7. Detectar solapamiento con otros alquileres no cancelados del mismo vehículo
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

        // 8. Calcular total en servidor (fuente de verdad)
        const calculo = calcularTotalServidor(fechas, vehiculo.precio_dia);
        if (!calculo.ok) {
            await conn.rollback();
            return res.status(400).json({ error: calculo.motivo });
        }

        const totalCalculado = calculo.total;
        const estadoFinal = estado || "activo";

        // 9. Insertar alquiler usando el total calculado en servidor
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
        if (conn) {
            await conn.rollback();
        }
        console.error("Error al registrar alquiler:", error);

        if (esErrorReferencia(error)) {
            return res.status(400).json({ error: "Referencia inválida en cliente, vehículo o empleado." });
        }
        if (esErrorCheck(error)) {
            return res.status(400).json({ error: "Violación de restricción de fechas o montos en el alquiler." });
        }
        return res.status(500).json({ error: "Error al registrar alquiler" });
    } finally {
        if (conn) {
            conn.release();
        }
    }
};

/**
 * PUT /alquileres/:id
 * Actualiza un alquiler existente validando fechas, entidades, montos (> 0)
 * y solapamientos frente a otros registros (excluyendo el propio `id_alquiler`).
 */
const actualizarAlquiler = async (req, res) => {
    let conn;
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

        // 1. Validar presencia de campos obligatorios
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

        // 2. Validar formato y orden de fechas
        const fechas = parsearFechas(fecha_inicio, fecha_fin);
        if (!fechas || fechas.fin <= fechas.inicio) {
            return res.status(400).json({
                error: "Rango de fechas inválido: fecha_fin debe ser posterior a fecha_inicio."
            });
        }

        // 3. Validar que `total` sea numérico y estrictamente > 0
        const validacionTotal = validarTotalOpcional(total);
        if (!validacionTotal.valido || validacionTotal.valor === null) {
            return res.status(400).json({
                error: validacionTotal.motivo || "El total del alquiler debe ser un número mayor a 0."
            });
        }

        conn = await pool.getConnection();
        await conn.beginTransaction();

        // 4. Confirmar existencia del alquiler objetivo
        const [[actual]] = await conn.query(
            "SELECT id_alquiler FROM alquiler WHERE id_alquiler = ? LIMIT 1",
            [id]
        );
        if (!actual) {
            await conn.rollback();
            return res.status(404).json({ error: "Alquiler no encontrado" });
        }

        // 5. Validar cliente y obtener `precio_dia` del vehículo para recálculo en servidor
        const [[cliente]] = await conn.query(
            "SELECT id_cliente FROM clientes WHERE id_cliente = ? LIMIT 1",
            [id_cliente]
        );
        const [[vehiculo]] = await conn.query(
            "SELECT id_vehiculo, precio_dia FROM vehiculo WHERE id_vehiculo = ? LIMIT 1",
            [id_vehiculo]
        );
        if (!cliente || !vehiculo) {
            await conn.rollback();
            return res.status(400).json({ error: "Cliente o vehículo no existe." });
        }

        // 6. Validar empleado opcional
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

        // 7. Verificar solapamiento excluyendo el alquiler actual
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

        // 8. Recalcular total en servidor como fuente de verdad
        const calculo = calcularTotalServidor(fechas, vehiculo.precio_dia);
        if (!calculo.ok) {
            await conn.rollback();
            return res.status(400).json({ error: calculo.motivo });
        }

        const totalFinal = calculo.total;

        // 9. Ejecutar actualización manteniendo el orden exacto de parámetros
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
            [
                estado,
                fecha_inicio,
                fecha_fin,
                totalFinal,
                empleadoFinal,
                id_cliente,
                id_vehiculo,
                id
            ]
        );

        await conn.commit();

        if (resultado.affectedRows === 0) {
            return res.status(404).json({ error: "Alquiler no encontrado" });
        }

        return res.json({
            mensaje: "Alquiler actualizado correctamente",
            id_alquiler: Number(id),
            estado,
            fecha_inicio,
            fecha_fin,
            total: totalFinal,
            id_empleado: empleadoFinal,
            id_cliente,
            id_vehiculo
        });
    } catch (error) {
        if (conn) {
            await conn.rollback();
        }
        console.error("Error al actualizar alquiler:", error);

        if (esErrorReferencia(error)) {
            return res.status(400).json({ error: "Referencia inválida en el alquiler." });
        }
        if (esErrorCheck(error)) {
            return res.status(400).json({ error: "Violación de restricción de fechas o montos." });
        }
        return res.status(500).json({ error: "Error al actualizar alquiler" });
    } finally {
        if (conn) {
            conn.release();
        }
    }
};

/**
 * DELETE /alquileres/:id
 * Elimina un alquiler solo si no tiene pagos registrados en `pago`.
 * Si existen pagos, responde `409 Conflict` para preservar trazabilidad.
 */
const eliminarAlquiler = async (req, res) => {
    let conn;
    try {
        const { id } = req.params;

        conn = await pool.getConnection();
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
        if (conn) {
            await conn.rollback();
        }
        console.error("Error al eliminar alquiler:", error);

        // Respaldo por si la BD bloquea el borrado vía FK `fk_pago_alquiler`
        if (esErrorFkBorrado(error)) {
            return res.status(409).json({
                error: "No se puede eliminar el alquiler porque tiene pagos asociados."
            });
        }
        return res.status(500).json({ error: "Error al eliminar alquiler" });
    } finally {
        if (conn) {
            conn.release();
        }
    }
};

module.exports = {
    listarAlquileres,
    obtenerAlquilerPorId,
    crearAlquiler,
    actualizarAlquiler,
    eliminarAlquiler
};