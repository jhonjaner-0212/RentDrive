
/**
 * Controlador de Alquileres - RentDrive API
 * -----------------------------------------------------------------------------
 * Administra los contratos y reservas de vehículos.
 * Reglas de integridad:
 *   - `id_empleado` admite NULL para soportar reservas autogestionadas (web/app).
 *   - `total` admite 0 (cortesías/descuentos 100%), por lo que se valida con
 *     `undefined` y `null` en lugar de `!total`.
 *   - `fecha_fin` debe ser posterior a `fecha_inicio` (CHECK en MySQL).
 */

const pool = require("../db");

/**
 * GET /alquileres
 * Lista todos los alquileres registrados.
 */
const listarAlquileres = async (req, res) => {
    try {
        const [filas] = await pool.query("SELECT * FROM alquiler");
        res.json(filas);
    } catch (error) {
        console.error("Error al listar alquileres:", error);
        res.status(500).json({ error: "Error al listar alquileres" });
    }
};

/**
 * GET /alquileres/:id
 * Obtiene un contrato de alquiler por su ID.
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

        res.json(filas[0]);
    } catch (error) {
        console.error("Error al buscar alquiler:", error);
        res.status(500).json({ error: "Error al buscar alquiler" });
    }
};

/**
 * POST /alquileres
 * Registra un nuevo alquiler. Asigna 'activo' como estado por defecto si no se envía.
 */
const crearAlquiler = async (req, res) => {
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

        if (
            !fecha_inicio ||
            !fecha_fin ||
            total === undefined ||
            total === null ||
            !id_cliente ||
            !id_vehiculo
        ) {
            return res.status(400).json({
                error: "Faltan datos obligatorios (fecha_inicio, fecha_fin, total, id_cliente, id_vehiculo)."
            });
        }

        await pool.query(
            `INSERT INTO alquiler
            (estado, fecha_inicio, fecha_fin, total, id_empleado, id_cliente, id_vehiculo)
            VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [
                estado || "activo",
                fecha_inicio,
                fecha_fin,
                total,
                id_empleado || null,
                id_cliente,
                id_vehiculo
            ]
        );

        res.status(201).json({
            mensaje: "Alquiler registrado correctamente"
        });
    } catch (error) {
        console.error("Error al registrar alquiler:", error);
        res.status(500).json({ error: "Error al registrar alquiler" });
    }
};

/**
 * PUT /alquileres/:id
 * Actualiza un alquiler existente. Exige todos los campos obligatorios en el body.
 */
const actualizarAlquiler = async (req, res) => {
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

        const [resultado] = await pool.query(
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
                total,
                id_empleado || null,
                id_cliente,
                id_vehiculo,
                id
            ]
        );

        if (resultado.affectedRows === 0) {
            return res.status(404).json({ error: "Alquiler no encontrado" });
        }

        res.json({ mensaje: "Alquiler actualizado correctamente" });
    } catch (error) {
        console.error("Error al actualizar alquiler:", error);
        res.status(500).json({ error: "Error al actualizar alquiler" });
    }
};

/**
 * DELETE /alquileres/:id
 * Elimina un alquiler si no tiene pagos asociados (integridad referencial).
 */
const eliminarAlquiler = async (req, res) => {
    try {
        const { id } = req.params;

        const [resultado] = await pool.query(
            "DELETE FROM alquiler WHERE id_alquiler = ?",
            [id]
        );

        if (resultado.affectedRows === 0) {
            return res.status(404).json({ error: "Alquiler no encontrado" });
        }

        res.json({ mensaje: "Alquiler eliminado correctamente" });
    } catch (error) {
        console.error("Error al eliminar alquiler:", error);
        res.status(500).json({
            error: "No se puede eliminar el alquiler. Puede tener pagos asociados."
        });
    }
};

module.exports = {
    listarAlquileres,
    obtenerAlquilerPorId,
    crearAlquiler,
    actualizarAlquiler,
    eliminarAlquiler
};