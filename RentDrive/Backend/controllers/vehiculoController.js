const pool = require("../db");
const { validarVehiculo, validarId, ESTADOS } = require("../validators/vehiculoValidator");

// Orden permitido (lista blanca: nunca se concatena texto del cliente en el SQL)
const ORDENES = {
    reciente: "id_vehiculo DESC",
    precio_asc: "precio_dia ASC, id_vehiculo DESC",
    precio_desc: "precio_dia DESC, id_vehiculo DESC",
    marca: "marca ASC, modelo ASC"
};

// Convierte un query param opcional a número >= 0; null si no viene; NaN si es inválido
const numeroOpcional = (valor) => {
    if (valor === undefined || valor === "") return null;
    const n = Number(valor);
    return Number.isFinite(n) && n >= 0 ? n : NaN;
};

// 1. Listar vehículos con filtros opcionales
//    GET /api/vehiculos?q=&marca=&estado=&precio_min=&precio_max=&orden=
const listarVehiculos = async (req, res) => {
    try {
        const { q, marca, estado, orden } = req.query;
        const precioMin = numeroOpcional(req.query.precio_min);
        const precioMax = numeroOpcional(req.query.precio_max);

        if (Number.isNaN(precioMin) || Number.isNaN(precioMax)) {
            return res.status(400).json({ error: "precio_min y precio_max deben ser números mayores o iguales a 0" });
        }
        if (precioMin !== null && precioMax !== null && precioMin > precioMax) {
            return res.status(400).json({ error: "precio_min no puede ser mayor que precio_max" });
        }
        if (estado && !ESTADOS.includes(estado)) {
            return res.status(400).json({ error: `estado inválido. Valores permitidos: ${ESTADOS.join(", ")}` });
        }
        if (orden && !ORDENES[orden]) {
            return res.status(400).json({ error: `orden inválido. Valores permitidos: ${Object.keys(ORDENES).join(", ")}` });
        }

        const condiciones = [];
        const valores = [];

        if (q && String(q).trim()) {
            const patron = `%${String(q).trim()}%`;
            condiciones.push("(marca LIKE ? OR modelo LIKE ? OR placa LIKE ?)");
            valores.push(patron, patron, patron);
        }
        if (marca) {
            condiciones.push("marca = ?");
            valores.push(marca);
        }
        if (estado) {
            condiciones.push("estado = ?");
            valores.push(estado);
        }
        // El precio se filtra sobre el precio por día (el que ve el cliente en el catálogo)
        if (precioMin !== null) {
            condiciones.push("precio_dia >= ?");
            valores.push(precioMin);
        }
        if (precioMax !== null) {
            condiciones.push("precio_dia <= ?");
            valores.push(precioMax);
        }

        const where = condiciones.length ? `WHERE ${condiciones.join(" AND ")}` : "";
        const orderBy = ORDENES[orden] || ORDENES.reciente;

        const [filas] = await pool.query(
            `SELECT * FROM vehiculo ${where} ORDER BY ${orderBy}`,
            valores
        );
        res.json(filas);
    } catch (error) {
        console.error("Error al listar vehículos:", error);
        res.status(500).json({ error: "Error al obtener los vehículos" });
    }
};

// 1.b Listar marcas existentes (para llenar el filtro del frontend)
//    GET /api/vehiculos/marcas
const listarMarcas = async (req, res) => {
    try {
        const [filas] = await pool.query(
            "SELECT DISTINCT marca FROM vehiculo ORDER BY marca ASC"
        );
        res.json(filas.map((f) => f.marca));
    } catch (error) {
        console.error("Error al listar marcas:", error);
        res.status(500).json({ error: "Error al obtener las marcas" });
    }
};

// 2. Obtener un vehículo por ID
const obtenerVehiculoPorId = async (req, res) => {
    try {
        const id = validarId(req.params.id);
        if (id === null) {
            return res.status(400).json({ error: "El id debe ser un número entero positivo" });
        }

        const [filas] = await pool.query(
            "SELECT * FROM vehiculo WHERE id_vehiculo = ?",
            [id]
        );

        if (filas.length === 0) {
            return res.status(404).json({ error: "Vehículo no encontrado" });
        }

        res.json(filas[0]);
    } catch (error) {
        console.error("Error al obtener vehículo:", error);
        res.status(500).json({ error: "Error al consultar el vehículo" });
    }
};

// 3. Crear un vehículo nuevo
const crearVehiculo = async (req, res) => {
    try {
        const { errores, datos } = validarVehiculo(req.body);
        if (errores.length) {
            return res.status(400).json({ error: "Datos inválidos", detalles: errores });
        }

        const [resultado] = await pool.query(
            `INSERT INTO vehiculo (marca, placa, modelo, precio_hora, precio_dia, estado)
             VALUES (?, ?, ?, ?, ?, ?)`,
            [datos.marca, datos.placa, datos.modelo, datos.precio_hora, datos.precio_dia, datos.estado]
        );

        res.status(201).json({
            mensaje: "Vehículo registrado correctamente",
            id_vehiculo: resultado.insertId
        });
    } catch (error) {
        console.error("Error al crear vehículo:", error);
        if (error.code === "ER_DUP_ENTRY") {
            return res.status(409).json({ error: "Ya existe un vehículo con esa placa" });
        }
        res.status(500).json({ error: "Error al registrar el vehículo" });
    }
};

// 4. Actualizar un vehículo por ID (actualización parcial: solo los campos enviados)
const actualizarVehiculo = async (req, res) => {
    try {
        const id = validarId(req.params.id);
        if (id === null) {
            return res.status(400).json({ error: "El id debe ser un número entero positivo" });
        }

        const [actual] = await pool.query(
            "SELECT * FROM vehiculo WHERE id_vehiculo = ?",
            [id]
        );
        if (actual.length === 0) {
            return res.status(404).json({ error: "Vehículo no encontrado" });
        }

        // Se mezcla lo existente con lo recibido y se valida el resultado completo
        // (así se detecta, por ejemplo, un precio_dia menor al precio_hora ya guardado)
        const v = actual[0];
        const body = req.body || {};
        const combinado = {
            marca: body.marca !== undefined ? body.marca : v.marca,
            placa: body.placa !== undefined ? body.placa : v.placa,
            modelo: body.modelo !== undefined ? body.modelo : v.modelo,
            precio_hora: body.precio_hora !== undefined ? body.precio_hora : v.precio_hora,
            precio_dia: body.precio_dia !== undefined ? body.precio_dia : v.precio_dia,
            estado: body.estado !== undefined ? body.estado : v.estado
        };

        const { errores, datos } = validarVehiculo(combinado);
        if (errores.length) {
            return res.status(400).json({ error: "Datos inválidos", detalles: errores });
        }

        await pool.query(
            `UPDATE vehiculo
             SET marca = ?, placa = ?, modelo = ?, precio_hora = ?, precio_dia = ?, estado = ?
             WHERE id_vehiculo = ?`,
            [datos.marca, datos.placa, datos.modelo, datos.precio_hora, datos.precio_dia, datos.estado, id]
        );

        res.json({ mensaje: "Vehículo actualizado correctamente" });
    } catch (error) {
        console.error("Error al actualizar vehículo:", error);
        if (error.code === "ER_DUP_ENTRY") {
            return res.status(409).json({ error: "Esa placa ya está registrada en otro vehículo" });
        }
        res.status(500).json({ error: "Error al actualizar el vehículo" });
    }
};

// 5. Eliminar un vehículo por ID
const eliminarVehiculo = async (req, res) => {
    try {
        const id = validarId(req.params.id);
        if (id === null) {
            return res.status(400).json({ error: "El id debe ser un número entero positivo" });
        }

        const [resultado] = await pool.query(
            "DELETE FROM vehiculo WHERE id_vehiculo = ?",
            [id]
        );

        if (resultado.affectedRows === 0) {
            return res.status(404).json({ error: "Vehículo no encontrado" });
        }

        res.json({ mensaje: "Vehículo eliminado correctamente" });
    } catch (error) {
        console.error("Error al eliminar vehículo:", error);
        if (error.code === "ER_ROW_IS_REFERENCED_2") {
            return res.status(409).json({
                error: "No se puede eliminar el vehículo porque tiene alquileres asociados"
            });
        }
        res.status(500).json({ error: "Error al eliminar el vehículo" });
    }
};

module.exports = {
    listarVehiculos,
    listarMarcas,
    obtenerVehiculoPorId,
    crearVehiculo,
    actualizarVehiculo,
    eliminarVehiculo
};
