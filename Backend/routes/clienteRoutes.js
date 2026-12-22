
/**
 * Rutas de Clientes - RentDrive API
 * -----------------------------------------------------------------------------
 * Define los endpoints RESTful para la gestión de arrendatarios (clientes).
 * Prefijo base montado en app.js / index.js (ej: /api/clientes).
 */

const express = require("express");
const router = express.Router();

const {
    listarClientes,
    obtenerClientePorId,
    crearCliente,
    actualizarCliente,
    eliminarCliente
} = require("../controllers/clienteController");

// GET    /          -> Lista todos los clientes registrados
router.get("/", listarClientes);

// GET    /:id       -> Obtiene el detalle de un cliente específico por su ID
router.get("/:id", obtenerClientePorId);

// POST   /          -> Registra un nuevo cliente
router.post("/", crearCliente);

// PUT    /:id       -> Actualiza total o parcialmente los datos de un cliente
router.put("/:id", actualizarCliente);

// DELETE /:id       -> Elimina un cliente (si no tiene alquileres asociados)
router.delete("/:id", eliminarCliente);

module.exports = router;