
/**
 * Controlador de Empleados - RentDrive API
 * -----------------------------------------------------------------------------
 * Administra el personal operativo habilitado para gestionar alquileres.
 * Reglas de integridad:
 *   - Todos los campos son NOT NULL en BD.
 *   - `documento_empleado` y `correo_empleado` son UNIQUE (conflicto -> HTTP 409).
 *   - No se permite eliminar empleados con alquileres asignados (FK -> HTTP 409).
 */

const pool = require("../db");

/**
 * GET /empleados
 * Lista todos los empleados ordenados del más reciente al más antiguo.
 */
const listarEmpleados = async (req, res) => {
    try {
        const [filas] = await pool.query(
            "SELECT * FROM empleados ORDER BY id_empleado DESC"
        );
        res.json(filas);
    } catch (error) {
        console.error("Error al listar empleados:", error);
        res.status(500).json({ error: "Error al obtener los empleados" });
    }
};

/**
 * GET /empleados/:id
 * Obtiene el detalle de un empleado por su ID.
 */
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

/**
 * POST /empleados
 * Registra un nuevo empleado validando que no falten campos obligatorios.
 */
const crearEmpleado = async (req, res) => {
    try {
        const {
            nombre_empleado,
            documento_empleado,
            telefono_empleado,
            correo_empleado,
            direccion_empleado,
            cargo
        } = req.body;

        if (
            !nombre_empleado ||
            !documento_empleado ||
            !telefono_empleado ||
            !correo_empleado ||
            !direccion_empleado ||
            !cargo
        ) {
            return res.status(400).json({
                error: "Faltan campos obligatorios (nombre_empleado, documento_empleado, telefono_empleado, correo_empleado, direccion_empleado, cargo)"
            });
        }

        const [resultado] = await pool.query(
            `INSERT INTO empleados (nombre_empleado, documento_empleado, telefono_empleado, correo_empleado, direccion_empleado, cargo)
            VALUES (?, ?, ?, ?, ?, ?)`,
            [
                String(nombre_empleado).trim(),
                String(documento_empleado).trim(),
                String(telefono_empleado).trim(),
                String(correo_empleado).trim(),
                String(direccion_empleado).trim(),
                String(cargo).trim()
            ]
        );

        res.status(201).json({
            mensaje: "Empleado registrado correctamente",
            id_empleado: resultado.insertId
        });
    } catch (error) {
        console.error("Error al crear empleado:", error);
        if (error.code === "ER_DUP_ENTRY") {
            return res.status(409).json({
                error: "Ya existe un empleado con ese documento o correo"
            });
        }
        res.status(500).json({ error: "Error al registrar el empleado" });
    }
};

/**
 * PUT /empleados/:id
 * Actualización parcial o total de un empleado preservando campos omitidos.
 */
const actualizarEmpleado = async (req, res) => {
    try {
        const { id } = req.params;
        const {
            nombre_empleado,
            documento_empleado,
            telefono_empleado,
            correo_empleado,
            direccion_empleado,
            cargo
        } = req.body;

        if (
            nombre_empleado === undefined &&
            documento_empleado === undefined &&
            telefono_empleado === undefined &&
            correo_empleado === undefined &&
            direccion_empleado === undefined &&
            cargo === undefined
        ) {
            return res.status(400).json({
                error: "Debes enviar al menos un campo para actualizar"
            });
        }

        const [actual] = await pool.query(
            "SELECT * FROM empleados WHERE id_empleado = ?",
            [id]
        );

        if (actual.length === 0) {
            return res.status(404).json({ error: "Empleado no encontrado" });
        }

        const c = actual[0];
        const nuevoNombre = nombre_empleado !== undefined ? String(nombre_empleado).trim() : c.nombre_empleado;
        const nuevoDocumento = documento_empleado !== undefined ? String(documento_empleado).trim() : c.documento_empleado;
        const nuevoTelefono = telefono_empleado !== undefined ? String(telefono_empleado).trim() : c.telefono_empleado;
        const nuevoCorreo = correo_empleado !== undefined ? String(correo_empleado).trim() : c.correo_empleado;
        const nuevaDireccion = direccion_empleado !== undefined ? String(direccion_empleado).trim() : c.direccion_empleado;
        const nuevoCargo = cargo !== undefined ? String(cargo).trim() : c.cargo;

        if (
            !nuevoNombre ||
            !nuevoDocumento ||
            !nuevoTelefono ||
            !nuevoCorreo ||
            !nuevaDireccion ||
            !nuevoCargo
        ) {
            return res.status(400).json({
                error: "Los campos obligatorios no pueden quedar vacíos"
            });
        }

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
            return res.status(409).json({
                error: "Ese documento o correo ya está registrado en otro empleado"
            });
        }
        res.status(500).json({ error: "Error al actualizar el empleado" });
    }
};

/**
 * DELETE /empleados/:id
 * Elimina un empleado si no tiene registros vinculados en la tabla `alquiler`.
 */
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