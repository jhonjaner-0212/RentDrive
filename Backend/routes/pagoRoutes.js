/**
 * Rutas de Pagos - RentDrive API
 * -----------------------------------------------------------------------------
 * Define los endpoints RESTful para la gestión de transacciones y pagos
 * asociados a los contratos de alquiler.
 * Prefijo base montado en app.js / index.js (ej: /api/pagos).
 */

const express = require("express");
const router = express.Router();

const {
    listarPagos,
    obtenerPagoPorId,
    crearPago,
    actualizarPago,
    eliminarPago
} = require("../controllers/pagoController");

// GET    /          -> Lista el historial completo de pagos registrados
router.get("/", listarPagos);

// GET    /:id       -> Obtiene el detalle de un pago específico por su ID
router.get("/:id", obtenerPagoPorId);

// POST   /          -> Registra un nuevo pago asociado a un alquiler
router.post("/", crearPago);

// PUT    /:id       -> Actualiza los datos de un pago existente
router.put("/:id", actualizarPago);

// DELETE /:id       -> Elimina un registro de pago por su ID
router.delete("/:id", eliminarPago);

module.exports = router;