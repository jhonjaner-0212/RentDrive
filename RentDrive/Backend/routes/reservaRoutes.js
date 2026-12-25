const express = require("express");
const router = express.Router();
const { crearReserva, obtenerReserva, listarReservas, cambiarEstado, requiereAdmin } = require("../controllers/reservaController");

router.post("/", crearReserva);
router.get("/", requiereAdmin, listarReservas);
router.get("/:numero", obtenerReserva);
router.patch("/:numero/estado", requiereAdmin, cambiarEstado);

module.exports = router;
