# RentDrive

Sistema de alquiler de vehículos. Este repositorio incluye el API (Node.js + Express + MySQL) y el catálogo de vehículos (frontend).

## Requisitos
- Node.js 18 o superior
- MySQL o MariaDB (por ejemplo XAMPP), con usuario `root` sin contraseña, o variables de entorno `DB_HOST`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`

## Puesta en marcha
1. Crear la base y cargar datos de ejemplo (en `Backend/sql`):
   ```
   mysql -uroot < RentDrive.sql
   mysql -uroot < 03_datos_ejemplo_vehiculos.sql
   ```
   Si ya tenías la base creada con el esquema anterior, ejecuta en su lugar `02_migracion_vehiculo.sql`.
2. Instalar y arrancar el servidor:
   ```
   cd Backend
   npm install
   npm start
   ```
3. Abrir <http://localhost:3000>.

## Pruebas
```
cd Backend
npm test
```
Requiere la base `RentDrive` creada.

## Documentación
Ver la carpeta `docs/`: arquitectura y alcance, informe de QA y guion del video.
