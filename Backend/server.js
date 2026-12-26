/**
 * Punto de entrada principal - RentDrive API
 * -----------------------------------------------------------------------------
 * Configura el servidor Express, middlewares globales, el montaje de rutas
 * de la API REST y la verificación de conexión a MySQL.
 */

const path = require("path");
const express = require("express");
const cors = require("cors");
const pool = require("./db");

const app = express();
const PORT = process.env.PORT || 3000;

// =============================================================================
// 1. Middlewares globales
// =============================================================================
// Habilita CORS para permitir peticiones desde clientes externos (frontend web/móvil)
app.use(cors());
//Parsea automáticamente el cuerpo de las peticiones con formato JSON (req.body)
app.use(express.json());


// =============================================================================
// 2. Registro de rutas de la API
// =============================================================================
const vehiculoRoutes = require("./routes/vehiculoRoutes");
app.use("/api/vehiculos", vehiculoRoutes);

const clienteRoutes = require("./routes/clienteRoutes");
app.use("/api/clientes", clienteRoutes);

const empleadoRoutes = require("./routes/empleadoRoutes");
app.use("/api/empleados", empleadoRoutes);

const alquilerRoutes = require("./routes/alquilerRoutes");
app.use("/api/alquiler", alquilerRoutes);

const pagoRoutes = require("./routes/pagoRoutes");
app.use("/api/pagos", pagoRoutes);

const reservaRoutes = require("./routes/reservaRoutes");
app.use("/api/reservas", reservaRoutes);


// =============================================================================
// 3. Endpoint de diagnóstico (Health Check)
// =============================================================================
/**
 * GET /api/prueba
 * Verifica que el servidor y el pool de conexiones a MySQL estén operativos.
 * Útil para comprobar rápidamente la configuración del entorno local.
 */
app.get("/api/prueba", async (req, res) =>{
    try{
        const [tablas] = await pool.query("SHOW TABLES");
        res.json({
            proyecto: "RentDrive",
            estado: "conectado",
            total_tablas: tablas.length,
            tablas
        });
    }catch (error){
        console.error("Error al consultar RentDrive:", error.message);
        res.status(500).json({
            error: "No se pudo conectar a la base de datos rentdrive",
            detalle: error.message
        });
    }
});

// =============================================================================
// 4. Frontend y manejo de errores
// =============================================================================
// Las vistas se sirven en la misma URL de la API (http://localhost:3000)
app.use(express.static(path.join(__dirname, "..", "frontend")));

// Rutas /api desconocidas -> 404 en JSON
app.use("/api", (req, res) => {
    res.status(404).json({ error: "Ruta no encontrada" });
});

// JSON mal formado en el body -> 400 en JSON (por defecto Express responde HTML)
app.use((err, req, res, next) => {
    if (err.type === "entity.parse.failed") {
        return res.status(400).json({ error: "El cuerpo de la petición no es un JSON válido" });
    }
    next(err);
});

// =============================================================================
// 5. Arranque del servidor
// =============================================================================
// Solo escucha al ejecutarlo directamente; las pruebas importan `app` y usan otro puerto
if (require.main === module) {
    app.listen(PORT, () =>{
        console.log(`Servidor Corriendo en http://localhost:${PORT}`);
    });
}

module.exports = app;
