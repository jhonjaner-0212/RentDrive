/**
 * Punto de entrada principal - RentDrive API
 * -----------------------------------------------------------------------------
 * Configura el servidor Express, middlewares globales, el montaje de rutas
 * de la API REST y la verificación de conexión a MySQL.
 */

const express = require("express");
const cors = require("cors");
const pool = require("./db");

const app = express();
const PORT = 3000;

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
// 4. Arranque del servidor
// =============================================================================
app.listen(PORT, () =>{
    console.log(`Servidor Corriendo en http://localhost:${PORT}`);
});