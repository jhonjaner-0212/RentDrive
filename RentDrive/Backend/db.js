
const mysql = require("mysql2/promise");

// Los valores por defecto son los del proyecto original (XAMPP/MySQL local, root sin contraseña).
// Se pueden sobreescribir con variables de entorno sin tocar el código.
const pool = mysql.createPool({
    host: process.env.DB_HOST || "localhost",
    user: process.env.DB_USER || "root",
    password: process.env.DB_PASSWORD || "",
    database: process.env.DB_NAME || "RentDrive",
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0
});

module.exports = pool;
