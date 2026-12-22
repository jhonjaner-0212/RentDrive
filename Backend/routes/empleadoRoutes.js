
/**
 * Rutas de Empleados - RentDrive API
 * -----------------------------------------------------------------------------
 * Define los endpoints RESTful para la gestión del personal operativo.
 * Prefijo base montado en app.js / index.js (ej: /api/empleados).
 */

const express = require("express");
const router = express.Router();

const {
    listarEmpleados,
    obtenerEmpleadoPorId,
    crearEmpleado,
    actualizarEmpleado,
    eliminarEmpleado
} = require("../controllers/empleadoController");

// GET    /          -> Lista todos los empleados registrados
router.get("/", listarEmpleados);

// GET    /:id       -> Obtiene el detalle de un empleado específico por su ID
router.get("/:id", obtenerEmpleadoPorId);

// POST   /          -> Registra un nuevo empleado
router.post("/", crearEmpleado);

// PUT    /:id       -> Actualiza total o parcialmente los datos de un empleado
router.put("/:id", actualizarEmpleado);

// DELETE /:id       -> Elimina un empleado (si no tiene alquileres asignados)
router.delete("/:id", eliminarEmpleado);

module.exports = router;