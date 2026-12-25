

const express = require("express");
const router = express.Router();

const {
    listarAlquileres,
    obtenerAlquilerPorId,
    crearAlquiler,
    actualizarAlquiler,
    eliminarAlquiler
} = require("../controllers/alquilerController");

router.get("/", listarAlquileres);
router.get("/:id", obtenerAlquilerPorId);
router.post("/", crearAlquiler);
router.put("/:id", actualizarAlquiler);
router.delete("/:id", eliminarAlquiler);

module.exports = router;
