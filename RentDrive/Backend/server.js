
const path = require("path");
const express = require("express");
const cors = require("cors");
const pool = require("./db");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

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

// Frontend estático (catálogo): se sirve desde la carpeta ../Frontend en la misma URL del API,
// así el navegador no necesita CORS ni cambiar la dirección del servidor.
app.use(express.static(path.join(__dirname, "..", "Frontend")));

// Rutas /api desconocidas -> JSON 404 (en vez de HTML)
app.use("/api", (req, res) => {
    res.status(404).json({ error: "Ruta no encontrada" });
});

// JSON mal formado en el body -> 400 claro (por defecto Express respondería con HTML)
app.use((err, req, res, next) => {
    if (err.type === "entity.parse.failed") {
        return res.status(400).json({ error: "El cuerpo de la petición no es un JSON válido" });
    }
    next(err);
});

if (require.main === module) {
    app.listen(PORT, () =>{
        console.log(`Servidor Corriendo en http://localhost:${PORT}`);
    });
}

module.exports = app;