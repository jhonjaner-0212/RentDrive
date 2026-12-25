

const express = require("express");
const router = express.Router();

const {
    listarPagos,
    obtenerPagoPorId,
    crearPago,
    actualizarPago,
    eliminarPago
} = require("../controllers/pagoController");

router.get("/", listarPagos);
router.get("/:id", obtenerPagoPorId);
router.post("/", crearPago);
router.put("/:id", actualizarPago);
router.delete("/:id", eliminarPago);

module.exports = router;
