
/**
 * Controlador de Pagos - RentDrive API
 * -----------------------------------------------------------------------------
 * Registra y administra las transacciones de pago vinculadas a cada alquiler.
 * Reglas de integridad:
 *   - Relación N:1 con `alquiler` (un contrato admite múltiples pagos o abonos).
 *   - `valor` debe ser estrictamente > 0 (CHECK en MySQL).
 *   - Captura ER_NO_REFERENCED_ROW_2 -> HTTP 400 si `id_alquiler` no existe.
 */

const pool = require("../db");

/**
 * GET /pagos
 * Lista el historial completo de pagos registrados.
 */
const listarPagos = async (req, res) => {
    try {
        const [filas] = await pool.query("SELECT * FROM pago");
        res.json(filas);
    } catch (error) {
        console.error("Error al listar pagos:", error);
        res.status(500).json({ error: "Error al listar pagos" });
    }
};

/**
 * GET /pagos/:id
 * Consulta un pago específico por su ID.
 */
const obtenerPagoPorId = async (req, res) => {
    try {
        const { id } = req.params;

        const [filas] = await pool.query(
            "SELECT * FROM pago WHERE id_pago = ?",
            [id]
        );

        if (filas.length === 0) {
            return res.status(404).json({ error: "Pago no encontrado" });
        }

        res.json(filas[0]);
    } catch (error) {
        console.error("Error al buscar pago:", error);
        res.status(500).json({ error: "Error al buscar pago" });
    }
};

/**
 * POST /pagos
 * Registra un pago nuevo. Si `estado_pago` no se envía, usa 'completado' por defecto.
 */
const crearPago = async (req, res) => {
    try {
        const { id_alquiler, valor, metodo_pago, estado_pago } = req.body;

        if (!id_alquiler || valor === undefined || valor === null || !metodo_pago) {
            return res.status(400).json({
                error: "Faltan datos obligatorios (id_alquiler, valor, metodo_pago)."
            });
        }

        if (Number(valor) <= 0) {
            return res.status(400).json({
                error: "El valor del pago debe ser mayor a 0."
            });
        }

        await pool.query(
            `INSERT INTO pago
            (id_alquiler, valor, metodo_pago, estado_pago)
            VALUES (?, ?, ?, ?)`,
            [
                id_alquiler,
                valor,
                String(metodo_pago).trim(),
                estado_pago ? String(estado_pago).trim() : "completado"
            ]
        );

        res.status(201).json({
            mensaje: "Pago registrado correctamente"
        });
    } catch (error) {
        console.error("Error al registrar pago:", error);
        if (error.code === "ER_NO_REFERENCED_ROW_2") {
            return res.status(400).json({ error: "El alquiler especificado no existe." });
        }
        res.status(500).json({ error: "Error al registrar pago" });
    }
};

/**
 * PUT /pagos/:id
 * Actualiza los datos de un pago existente exigiendo todos los campos obligatorios.
 */
const actualizarPago = async (req, res) => {
    try {
        const { id } = req.params;
        const { id_alquiler, valor, metodo_pago, estado_pago } = req.body;

        if (
            !id_alquiler ||
            valor === undefined ||
            valor === null ||
            !metodo_pago ||
            !estado_pago
        ) {
            return res.status(400).json({
                error: "Faltan datos obligatorios (id_alquiler, valor, metodo_pago, estado_pago)."
            });
        }

        if (Number(valor) <= 0) {
            return res.status(400).json({
                error: "El valor del pago debe ser mayor a 0."
            });
        }

        const [resultado] = await pool.query(
            `UPDATE pago SET
            id_alquiler = ?,
            valor = ?,
            metodo_pago = ?,
            estado_pago = ?
            WHERE id_pago = ?`,
            [
                id_alquiler,
                valor,
                String(metodo_pago).trim(),
                String(estado_pago).trim(),
                id
            ]
        );

        if (resultado.affectedRows === 0) {
            return res.status(404).json({ error: "Pago no encontrado" });
        }

        res.json({ mensaje: "Pago actualizado correctamente" });
    } catch (error) {
        console.error("Error al actualizar pago:", error);
        if (error.code === "ER_NO_REFERENCED_ROW_2") {
            return res.status(400).json({ error: "El alquiler especificado no existe." });
        }
        res.status(500).json({ error: "Error al actualizar pago" });
    }
};

/**
 * DELETE /pagos/:id
 * Elimina un registro de pago por su ID.
 */
const eliminarPago = async (req, res) => {
    try {
        const { id } = req.params;

        const [resultado] = await pool.query(
            "DELETE FROM pago WHERE id_pago = ?",
            [id]
        );

        if (resultado.affectedRows === 0) {
            return res.status(404).json({ error: "Pago no encontrado" });
        }

        res.json({ mensaje: "Pago eliminado correctamente" });
    } catch (error) {
        console.error("Error al eliminar pago:", error);
        res.status(500).json({ error: "Error al eliminar pago" });
    }
};

module.exports = {
    listarPagos,
    obtenerPagoPorId,
    crearPago,
    actualizarPago,
    eliminarPago
};