

const pool = require("../db");

// 1. LISTAR PAGOS
const listarPagos = async (req, res) => {
    try {
        const [filas] = await pool.query("SELECT * FROM pago");
        res.json(filas);
    } catch (error) {
        res.status(500).json({ error: "Error al listar pagos" });
    }
};

// 2. BUSCAR PAGO
const obtenerPagoPorId = async (req, res) => {
    try {
        const { id } = req.params;

        const [filas] = await pool.query(
            "SELECT * FROM pago WHERE id_pago = ?", [id]
        );

        if (filas.length === 0) {
            return res.status(404).json({ error: "Pago no encontrado" });
        }

        res.json(filas[0]);
    } catch (error) {
        res.status(500).json({ error: "Error al buscar pago" });
    }
};

// 3. CREAR PAGO
const crearPago = async (req, res) => {
    try {
        const {
            id_alquiler,
            valor,
            metodo_pago,
            estado_pago
        } = req.body;

        await pool.query(
            `INSERT INTO pago
            (id_alquiler, valor, metodo_pago, estado_pago)
            VALUES (?, ?, ?, ?)`,
            [
                id_alquiler,
                valor,
                metodo_pago,
                estado_pago || "completado"
            ]
        );

        res.status(201).json({
            mensaje: "Pago registrado correctamente"
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Error al registrar pago" });
    }
};

// 4. ACTUALIZAR PAGO
const actualizarPago = async (req, res) => {
    try {
        const { id } = req.params;

        const {
            id_alquiler,
            valor,
            metodo_pago,
            estado_pago
        } = req.body;

        const [resultado] = await pool.query(
            `UPDATE pago SET
            id_alquiler = ?,
            valor = ?,
            metodo_pago = ?,
            estado_pago = ?
            WHERE id_pago = ?`,
            [id_alquiler, valor, metodo_pago, estado_pago, id]
        );

        if (resultado.affectedRows === 0) {
            return res.status(404).json({ error: "Pago no encontrado" });
        }

        res.json({ mensaje: "Pago actualizado correctamente" });
    } catch (error) {
        res.status(500).json({ error: "Error al actualizar pago" });
    }
};

// 5. ELIMINAR PAGO
const eliminarPago = async (req, res) => {
    try {
        const { id } = req.params;

        const [resultado] = await pool.query(
            "DELETE FROM pago WHERE id_pago = ?", [id]
        );

        if (resultado.affectedRows === 0) {
            return res.status(404).json({ error: "Pago no encontrado" });
        }

        res.json({ mensaje: "Pago eliminado correctamente" });
    } catch (error) {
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
