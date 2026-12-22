
/**
 * Controlador de Vehículos - RentDrive API
 * -----------------------------------------------------------------------------
 * Gestiona el inventario de la flota y sus tarifas base.
 * Reglas de integridad:
 *   - `placa` se normaliza en mayúsculas y es UNIQUE en BD (conflicto -> HTTP 409).
 *   - `precio_hora` y `precio_dia` deben ser estrictamente > 0 (CHECK en MySQL).
 *   - `estado` inicia en 'disponible' si no se especifica al crear.
 */

const pool = require("../db");

/**
 * GET /vehiculos
 * Lista la flota. Soporta filtrado opcional por query param (?estado=disponible).
 */
const listarVehiculos = async (req, res) => {
    try {
        const { estado } = req.query;

        if (estado) {
            const [filas] = await pool.query(
                "SELECT * FROM vehiculo WHERE estado = ? ORDER BY id_vehiculo DESC",
                [estado]
            );
            return res.json(filas);
        }

        const [filas] = await pool.query(
            "SELECT * FROM vehiculo ORDER BY id_vehiculo DESC"
        );
        res.json(filas);
    } catch (error) {
        console.error("Error al listar vehículos:", error);
        res.status(500).json({ error: "Error al obtener los vehículos" });
    }
};

/**
 * GET /vehiculos/:id
 * Consulta un vehículo específico por su ID.
 */
const obtenerVehiculoPorId = async (req, res) => {
    try {
        const { id } = req.params;
        const [filas] = await pool.query(
            "SELECT * FROM vehiculo WHERE id_vehiculo = ?",
            [id]
        );

        if (filas.length === 0) {
            return res.status(404).json({ error: "Vehículo no encontrado" });
        }

        res.json(filas[0]);
    } catch (error) {
        console.error("Error al obtener vehículo:", error);
        res.status(500).json({ error: "Error al consultar el vehículo" });
    }
};

/**
 * POST /vehiculos
 * Registra una nueva unidad validando campos obligatorios y tarifas > 0.
 */
const crearVehiculo = async (req, res) => {
    try {
        const { marca, placa, modelo, precio_hora, precio_dia, estado } = req.body;

        if (!marca || !placa || !modelo || precio_hora == null || precio_dia == null) {
            return res.status(400).json({
                error: "Faltan campos obligatorios (marca, placa, modelo, precio_hora, precio_dia)"
            });
        }

        if (Number(precio_hora) <= 0 || Number(precio_dia) <= 0) {
            return res.status(400).json({
                error: "Los precios por hora y por día deben ser mayores a 0"
            });
        }

        const estadoFinal = estado ? String(estado).trim() : "disponible";

        const [resultado] = await pool.query(
            `INSERT INTO vehiculo (marca, placa, modelo, precio_hora, precio_dia, estado)
             VALUES (?, ?, ?, ?, ?, ?)`,
            [
                String(marca).trim(),
                String(placa).trim().toUpperCase(),
                String(modelo).trim(),
                precio_hora,
                precio_dia,
                estadoFinal
            ]
        );

        res.status(201).json({
            mensaje: "Vehículo registrado correctamente",
            id_vehiculo: resultado.insertId
        });
    } catch (error) {
        console.error("Error al crear vehículo:", error);
        if (error.code === "ER_DUP_ENTRY") {
            return res.status(409).json({ error: "Ya existe un vehículo con esa placa" });
        }
        res.status(500).json({ error: "Error al registrar el vehículo" });
    }
};

/**
 * PUT /vehiculos/:id
 * Actualización parcial o total de un vehículo, validando que las tarifas sigan siendo > 0.
 */
const actualizarVehiculo = async (req, res) => {
    try {
        const { id } = req.params;
        const { marca, placa, modelo, precio_hora, precio_dia, estado } = req.body;

        if (
            marca === undefined &&
            placa === undefined &&
            modelo === undefined &&
            precio_hora === undefined &&
            precio_dia === undefined &&
            estado === undefined
        ) {
            return res.status(400).json({
                error: "Debes enviar al menos un campo para actualizar"
            });
        }

        const [actual] = await pool.query(
            "SELECT * FROM vehiculo WHERE id_vehiculo = ?",
            [id]
        );

        if (actual.length === 0) {
            return res.status(404).json({ error: "Vehículo no encontrado" });
        }

        const v = actual[0];
        const nuevaMarca = marca !== undefined ? String(marca).trim() : v.marca;
        const nuevaPlaca = placa !== undefined ? String(placa).trim().toUpperCase() : v.placa;
        const nuevoModelo = modelo !== undefined ? String(modelo).trim() : v.modelo;
        const nuevoPrecioHora = precio_hora !== undefined ? precio_hora : v.precio_hora;
        const nuevoPrecioDia = precio_dia !== undefined ? precio_dia : v.precio_dia;
        const nuevoEstado = estado !== undefined ? String(estado).trim() : v.estado;

        if (!nuevaMarca || !nuevaPlaca || !nuevoModelo || !nuevoEstado) {
            return res.status(400).json({
                error: "Los campos obligatorios no pueden quedar vacíos"
            });
        }

        if (Number(nuevoPrecioHora) <= 0 || Number(nuevoPrecioDia) <= 0) {
            return res.status(400).json({
                error: "Los precios por hora y por día deben ser mayores a 0"
            });
        }

        await pool.query(
            `UPDATE vehiculo
             SET marca = ?, placa = ?, modelo = ?, precio_hora = ?, precio_dia = ?, estado = ?
             WHERE id_vehiculo = ?`,
            [nuevaMarca, nuevaPlaca, nuevoModelo, nuevoPrecioHora, nuevoPrecioDia, nuevoEstado, id]
        );

        res.json({ mensaje: "Vehículo actualizado correctamente" });
    } catch (error) {
        console.error("Error al actualizar vehículo:", error);
        if (error.code === "ER_DUP_ENTRY") {
            return res.status(409).json({ error: "Esa placa ya está registrada en otro vehículo" });
        }
        res.status(500).json({ error: "Error al actualizar el vehículo" });
    }
};

/**
 * DELETE /vehiculos/:id
 * Elimina un vehículo siempre que no tenga historial de alquileres.
 */
const eliminarVehiculo = async (req, res) => {
    try {
        const { id } = req.params;
        const [resultado] = await pool.query(
            "DELETE FROM vehiculo WHERE id_vehiculo = ?",
            [id]
        );

        if (resultado.affectedRows === 0) {
            return res.status(404).json({ error: "Vehículo no encontrado" });
        }

        res.json({ mensaje: "Vehículo eliminado correctamente" });
    } catch (error) {
        console.error("Error al eliminar vehículo:", error);
        if (error.code === "ER_ROW_IS_REFERENCED_2") {
            return res.status(409).json({
                error: "No se puede eliminar el vehículo porque tiene alquileres asociados"
            });
        }
        res.status(500).json({ error: "Error al eliminar el vehículo" });
    }
};

module.exports = {
    listarVehiculos,
    obtenerVehiculoPorId,
    crearVehiculo,
    actualizarVehiculo,
    eliminarVehiculo
};