/**
 * Rutas de Vehículos - RentDrive API
 * -----------------------------------------------------------------------------
 * Define los endpoints RESTful para la gestión del inventario de la flota.
 * Prefijo base montado en app.js / index.js (ej: /api/vehiculos).
 */

const express = require("express");
const router = express.Router();

const {
    listarVehiculos,
    obtenerVehiculoPorId,
    crearVehiculo,
    actualizarVehiculo,
    eliminarVehiculo
} = require("../controllers/vehiculoController");

// GET    /          -> Lista todos los vehículos (soporta filtro opcional ?estado=disponible)
router.get("/", listarVehiculos);

// GET    /:id       -> Obtiene el detalle de un vehículo específico por su ID
router.get("/:id", obtenerVehiculoPorId);

// POST   /          -> Registra un nuevo vehículo en el inventario
router.post("/", crearVehiculo);

// PUT    /:id       -> Actualiza total o parcialmente los datos de un vehículo
router.put("/:id", actualizarVehiculo);

// DELETE /:id       -> Elimina un vehículo (si no tiene alquileres asociados)
router.delete("/:id", eliminarVehiculo);

module.exports = router;