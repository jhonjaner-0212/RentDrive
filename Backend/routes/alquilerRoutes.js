
/**
 * Rutas de Alquileres - RentDrive API
 * -----------------------------------------------------------------------------
 * Define los endpoints RESTful para la gestión de contratos de alquiler.
 * Prefijo base montado en app.js / index.js (ej: /api/alquileres).
 */

const express = require("express");
const router = express.Router();

const {
    listarAlquileres,
    obtenerAlquilerPorId,
    crearAlquiler,
    actualizarAlquiler,
    eliminarAlquiler
} = require("../controllers/alquilerController");

// GET / -> Lista todos los alquileres registrados
router.get("/", listarAlquileres);

// GET /:id -> Obtiene el detalle de un alquiler específico por su ID
router.get("/:id", obtenerAlquilerPorId);
// POST / -> Registra un nuevo contrato de alquiler
router.post("/", crearAlquiler);
// PUT /:id -> Actualiza los datos de un alquiler existente
router.put("/:id", actualizarAlquiler);
// DELETE /:id -> Elimina un alquiler (si no tiene pagos asociados)
router.delete("/:id", eliminarAlquiler);

module.exports = router;
