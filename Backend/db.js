
/**
 * Configuración de Base de Datos - RentDrive API
 * -----------------------------------------------------------------------------
 * Crea y exporta un pool de conexiones MySQL utilizando la versión basada en
 * Promesas (`mysql2/promise`) para poder emplear async/await en los controladores.
 *
 * ¿Por qué un pool en lugar de una conexión única?
 *   - Reutiliza conexiones activas evitando el costo de abrir y cerrar una
 *     sesión por cada petición HTTP.
 *   - Maneja múltiples solicitudes concurrentes de forma segura.
 */
const mysql = require("mysql2/promise");

const pool = mysql.createPool({
    host: "localhost",
    user: "root",
    password: "",
    database: "rentdrive",
    // Si todas las conexiones están ocupadas, las nuevas peticiones esperan en cola en lugar de fallar
    waitForConnections: true,
    // Número máximo de conexiones simultáneas activas hacia MySQL
    connectionLimit: 10,
    // 0 = sin límite de peticiones en espera dentro de la cola
    queueLimit: 0
});

module.exports = pool;