
const express = require("express");
const router = express.Router();
const {
    listarVehiculos,
    listarMarcas,
    obtenerVehiculoPorId,
    crearVehiculo,
    actualizarVehiculo,
    eliminarVehiculo
} = require("../controllers/vehiculoController");

router.get("/", listarVehiculos);
// IMPORTANTE: /marcas debe ir ANTES de /:id, si no Express lo trataría como un id
router.get("/marcas", listarMarcas);
router.get("/:id", obtenerVehiculoPorId);
router.post("/", crearVehiculo);
router.put("/:id", actualizarVehiculo);
router.delete("/:id", eliminarVehiculo);

module.exports = router;
