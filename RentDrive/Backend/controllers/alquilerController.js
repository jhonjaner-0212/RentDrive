

const pool = require("../db");

// 1. LISTAR ALQUILERES
const listarAlquileres = async (req, res) => {
    try {
        const [filas] = await pool.query("SELECT * FROM alquiler");
        res.json(filas);
    } catch (error) {
        res.status(500).json({ error: "Error al listar alquileres" });
    }
};

// 2. BUSCAR ALQUILER
const obtenerAlquilerPorId = async (req, res) => {
    try {
        const { id } = req.params;

        const [filas] = await pool.query(
            "SELECT * FROM alquiler WHERE id_alquiler = ?", [id]
        );

        if (filas.length === 0) {
            return res.status(404).json({ error: "Alquiler no encontrado" });
        }

        res.json(filas[0]);
    } catch (error) {
        res.status(500).json({ error: "Error al buscar alquiler" });
    }
};

// 3. CREAR ALQUILER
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

        await pool.query(
            `INSERT INTO alquiler
            (estado, fecha_inicio, fecha_fin, total,
            id_empleado, id_cliente, id_vehiculo)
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
        console.error(error);
        res.status(500).json({ error: "Error al registrar alquiler" });
    }
};

// 4. ACTUALIZAR ALQUILER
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
        res.status(500).json({ error: "Error al actualizar alquiler" });
    }
};

// 5. ELIMINAR ALQUILER
const eliminarAlquiler = async (req, res) => {
    try {
        const { id } = req.params;

        const [resultado] = await pool.query(
            "DELETE FROM alquiler WHERE id_alquiler = ?", [id]
        );

        if (resultado.affectedRows === 0) {
            return res.status(404).json({ error: "Alquiler no encontrado" });
        }

        res.json({ mensaje: "Alquiler eliminado correctamente" });
    } catch (error) {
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
