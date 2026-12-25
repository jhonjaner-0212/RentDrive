
const pool = require("../db");

// 1. Listar todos los clientes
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

// 2. Obtener un cliente por ID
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

// 3. Crear un cliente nuevo
const crearCliente = async (req, res) => {
    try {
        const { nombre, documento, telefono, correo, direccion } = req.body;

        if (!nombre || !documento) {
            return res.status(400).json({
                error: "Faltan campos obligatorios (nombre, documento)"
            });
        }

        const [resultado] = await pool.query(
            `INSERT INTO clientes (nombre, documento, telefono, correo, direccion)
        VALUES (?, ?, ?, ?, ?)`,
            [
                nombre.trim(),
                String(documento).trim(),
                telefono ? String(telefono).trim() : null,
                correo ? correo.trim() : null,
                direccion ? direccion.trim() : null
            ]
        );

        res.status(201).json({
            mensaje: "Cliente registrado correctamente",
            id_cliente: resultado.insertId
        });
    } catch (error) {
        console.error("Error al crear cliente:", error);
        if (error.code === "ER_DUP_ENTRY") {
            return res.status(409).json({ error: "Ya existe un cliente con ese documento" });
        }
        res.status(500).json({ error: "Error al registrar el cliente" });
    }
};

// 4. Actualizar un cliente por ID
const actualizarCliente = async (req, res) => {
    try {
        const { id } = req.params;
        const { nombre, documento, telefono, correo, direccion } = req.body;

        const [actual] = await pool.query(
            "SELECT * FROM clientes WHERE id_cliente = ?",
            [id]
        );

        if (actual.length === 0) {
            return res.status(404).json({ error: "Cliente no encontrado" });
        }

        const c = actual[0];
        const nuevoNombre = nombre !== undefined ? nombre.trim() : c.nombre;
        const nuevoDocumento = documento !== undefined ? String(documento).trim() : c.documento;
        const nuevoTelefono = telefono !== undefined ? String(telefono).trim() : c.telefono;
        const nuevoCorreo = correo !== undefined ? correo.trim() : c.correo;
        const nuevaDireccion = direccion !== undefined ? direccion.trim() : c.direccion;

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
            return res.status(409).json({ error: "Ese documento ya está registrado en otro cliente" });
        }
        res.status(500).json({ error: "Error al actualizar el cliente" });
    }
};

// 5. Eliminar un cliente por ID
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

