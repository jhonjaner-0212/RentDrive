

const pool = require("../db");

// 1. Listar todos los empleados
const listarEmpleados = async (req, res) => {
    try {
        const [filas] = await pool.query(
            "SELECT * FROM empleados ORDER BY id_empleado DESC"
        );
        res.json(filas);
    } catch (error) {
        console.error("Error al listar empleado:", error);
        res.status(500).json({ error: "Error al obtener los empleado" });
    }
};

// 2. Obtener un empleado por ID
const obtenerEmpleadoPorId = async (req, res) => {
    try {
        const { id } = req.params;
        const [filas] = await pool.query(
            "SELECT * FROM empleados WHERE id_empleado = ?",
            [id]
        );

        if (filas.length === 0) {
            return res.status(404).json({ error: "Empleado no encontrado" });
        }

        res.json(filas[0]);
    } catch (error) {
        console.error("Error al obtener empleado:", error);
        res.status(500).json({ error: "Error al consultar el empleado" });
    }
};

// 3. Crear un empleado nuevo
const crearEmpleado = async (req, res) => {
    try {
        const { nombre_empleado, documento_empleado, telefono_empleado, direccion_empleado, correo_empleado, cargo } = req.body;

        if (!nombre_empleado || !documento_empleado) {
            return res.status(400).json({
                error: "Faltan campos obligatorios (nombre, documento)"
            });
        }

        const [resultado] = await pool.query(
            `INSERT INTO empleados (nombre_empleado, documento_empleado, telefono_empleado, correo_empleado, direccion_empleado, cargo)
        VALUES (?, ?, ?, ?, ?, ?)`,
            [
                nombre_empleado.trim(),
                String(documento_empleado).trim(),
                telefono_empleado ? String(telefono_empleado).trim() : null,
                correo_empleado ? correo_empleado.trim() : null,
                direccion_empleado ? direccion_empleado.trim() : null,
                cargo ? String(cargo).trim(): null
            ]
        );

        res.status(201).json({
            mensaje: "Empleado registrado correctamente",
            id_empleado: resultado.insertId
        });
    } catch (error) {
        console.error("Error al crear empleado:", error);
        if (error.code === "ER_DUP_ENTRY") {
            return res.status(409).json({ error: "Ya existe un empleado con ese documento" });
        }
        res.status(500).json({ error: "Error al registrar el empleado" });
    }
};

// 4. Actualizar un empleado por ID
const actualizarEmpleado = async (req, res) => {
    try {
        const { id } = req.params;
        const { nombre_empleado, documento_empleado, telefono_empleado, correo_empleado, direccion_empleado, cargo } = req.body;

        const [actual] = await pool.query(
            "SELECT * FROM empleados WHERE id_empleado = ?",
            [id]
        );

        if (actual.length === 0) {
            return res.status(404).json({ error: "Empleado no encontrado" });
        }

        const c = actual[0];
        const nuevoNombre = nombre_empleado !== undefined ? nombre_empleado.trim() : c.nombre_empleado;
        const nuevoDocumento = documento_empleado !== undefined ? String(documento_empleado).trim() : c.documento_empleado;
        const nuevoTelefono = telefono_empleado !== undefined ? String(telefono_empleado).trim() : c.telefono_empleado;
        const nuevoCorreo = correo_empleado !== undefined ? correo_empleado.trim() : c.correo_empleado;
        const nuevaDireccion = direccion_empleado !== undefined ? direccion_empleado.trim() : c.direccion_empleado;
        const nuevoCargo = cargo !== undefined ? cargo.trim() : c.cargo;

        await pool.query(
            `UPDATE empleados
        SET nombre_empleado = ?, documento_empleado = ?, telefono_empleado = ?, correo_empleado = ?, direccion_empleado = ?, cargo = ?
        WHERE id_empleado = ?`,
            [nuevoNombre, nuevoDocumento, nuevoTelefono, nuevoCorreo, nuevaDireccion, nuevoCargo, id]
        );

        res.json({ mensaje: "Empleado actualizado correctamente" });
    } catch (error) {
        console.error("Error al actualizar empleado:", error);
        if (error.code === "ER_DUP_ENTRY") {
            return res.status(409).json({ error: "Ese documento ya está registrado en otro empleado" });
        }
        res.status(500).json({ error: "Error al actualizar el empleado" });
    }
};

// 5. Eliminar un empleado por ID
const eliminarEmpleado = async (req, res) => {
    try {
        const { id } = req.params;
        const [resultado] = await pool.query(
            "DELETE FROM empleados WHERE id_empleado = ?",
            [id]
        );

        if (resultado.affectedRows === 0) {
            return res.status(404).json({ error: "Empleado no encontrado" });
        }

        res.json({ mensaje: "Empleado eliminado correctamente" });
    } catch (error) {
        console.error("Error al eliminar empleado:", error);
        if (error.code === "ER_ROW_IS_REFERENCED_2") {
            return res.status(409).json({
                error: "No se puede eliminar el empleado porque tiene alquileres asociados"
            });
        }
        res.status(500).json({ error: "Error al eliminar el empleado" });
    }
};

module.exports = {
    listarEmpleados,
    obtenerEmpleadoPorId,
    crearEmpleado,
    actualizarEmpleado,
    eliminarEmpleado
};

