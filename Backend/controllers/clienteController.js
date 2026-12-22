/**
 * Controlador de Clientes - RentDrive API
 * -----------------------------------------------------------------------------
 * Gestiona el CRUD maestro de arrendatarios.
 * Reglas de integridad:
 *   - Todos los campos son NOT NULL en BD.
 *   - `documento` y `correo` poseen índice UNIQUE (conflicto -> HTTP 409).
 *   - No se permite eliminar clientes con alquileres asociados (FK -> HTTP 409).
 */

const pool = require("../db");

/**
 * GET /clientes
 * Lista todos los clientes registrados ordenados del más reciente al más antiguo.
 */
const listarClientes = async (req, res) => {
    try {
        const [filas] = await pool.query(
            "SELECT * FROM clientes ORDER BY id_cliente DESC"
        );
        res.json(filas);
    } catch (error) {
        console.error("Error al listar clientes:", error);
        res.status(500).json({ error: "Error al obtener los clientes" });
    }
};

/**
 * GET /clientes/:id
 * Consulta un cliente específico por su llave primaria.
 */
const obtenerClientePorId = async (req, res) => {
    try {
        const { id } = req.params;
        const [filas] = await pool.query(
            "SELECT * FROM clientes WHERE id_cliente = ?",
            [id]
        );

        if (filas.length === 0) {
            return res.status(404).json({ error: "Cliente no encontrado" });
        }

        res.json(filas[0]);
    } catch (error) {
        console.error("Error al obtener cliente:", error);
        res.status(500).json({ error: "Error al consultar el cliente" });
    }
};

/**
 * POST /clientes
 * Registra un nuevo cliente validando todos los campos obligatorios antes de consultar la BD.
 */
const crearCliente = async (req, res) => {
    try {
        const { nombre, documento, telefono, correo, direccion } = req.body;

        if (!nombre || !documento || !telefono || !correo || !direccion) {
            return res.status(400).json({
                error: "Faltan campos obligatorios (nombre, documento, telefono, correo, direccion)"
            });
        }

        // Normalizamos con String().trim() para prevenir fallos si algún dato llega numérico
        const [resultado] = await pool.query(
            `INSERT INTO clientes (nombre, documento, telefono, correo, direccion)
            VALUES (?, ?, ?, ?, ?)`,
            [
                String(nombre).trim(),
                String(documento).trim(),
                String(telefono).trim(),
                String(correo).trim(),
                String(direccion).trim()
            ]
        );

        res.status(201).json({
            mensaje: "Cliente registrado correctamente",
            id_cliente: resultado.insertId
        });
    } catch (error) {
        console.error("Error al crear cliente:", error);
        if (error.code === "ER_DUP_ENTRY") {
            return res.status(409).json({
                error: "Ya existe un cliente con ese documento o correo"
            });
        }
        res.status(500).json({ error: "Error al registrar el cliente" });
    }
};

/**
 * PUT /clientes/:id
 * Actualización parcial o total de un cliente existente.
 * Mantiene los valores actuales en BD para los campos no enviados en el body.
 */
const actualizarCliente = async (req, res) => {
    try {
        const { id } = req.params;
        const { nombre, documento, telefono, correo, direccion } = req.body;

        if (
            nombre === undefined &&
            documento === undefined &&
            telefono === undefined &&
            correo === undefined &&
            direccion === undefined
        ) {
            return res.status(400).json({
                error: "Debes enviar al menos un campo para actualizar"
            });
        }

        const [actual] = await pool.query(
            "SELECT * FROM clientes WHERE id_cliente = ?",
            [id]
        );

        if (actual.length === 0) {
            return res.status(404).json({ error: "Cliente no encontrado" });
        }

        const c = actual[0];
        const nuevoNombre = nombre !== undefined ? String(nombre).trim() : c.nombre;
        const nuevoDocumento = documento !== undefined ? String(documento).trim() : c.documento;
        const nuevoTelefono = telefono !== undefined ? String(telefono).trim() : c.telefono;
        const nuevoCorreo = correo !== undefined ? String(correo).trim() : c.correo;
        const nuevaDireccion = direccion !== undefined ? String(direccion).trim() : c.direccion;

        // Evita sobrescribir campos NOT NULL con strings vacíos tras aplicar trim()
        if (!nuevoNombre || !nuevoDocumento || !nuevoTelefono || !nuevoCorreo || !nuevaDireccion) {
            return res.status(400).json({
                error: "Los campos obligatorios no pueden quedar vacíos"
            });
        }

        await pool.query(
            `UPDATE clientes
            SET nombre = ?, documento = ?, telefono = ?, correo = ?, direccion = ?
            WHERE id_cliente = ?`,
            [nuevoNombre, nuevoDocumento, nuevoTelefono, nuevoCorreo, nuevaDireccion, id]
        );

        res.json({ mensaje: "Cliente actualizado correctamente" });
    } catch (error) {
        console.error("Error al actualizar cliente:", error);
        if (error.code === "ER_DUP_ENTRY") {
            return res.status(409).json({
                error: "Ese documento o correo ya está registrado en otro cliente"
            });
        }
        res.status(500).json({ error: "Error al actualizar el cliente" });
    }
};

/**
 * DELETE /clientes/:id
 * Elimina un cliente siempre que no posea contratos de alquiler asociados.
 */
const eliminarCliente = async (req, res) => {
    try {
        const { id } = req.params;
        const [resultado] = await pool.query(
            "DELETE FROM clientes WHERE id_cliente = ?",
            [id]
        );

        if (resultado.affectedRows === 0) {
            return res.status(404).json({ error: "Cliente no encontrado" });
        }

        res.json({ mensaje: "Cliente eliminado correctamente" });
    } catch (error) {
        console.error("Error al eliminar cliente:", error);
        if (error.code === "ER_ROW_IS_REFERENCED_2") {
            return res.status(409).json({
                error: "No se puede eliminar el cliente porque tiene alquileres asociados"
            });
        }
        res.status(500).json({ error: "Error al eliminar el cliente" });
    }
};

module.exports = {
    listarClientes,
    obtenerClientePorId,
    crearCliente,
    actualizarCliente,
    eliminarCliente
};