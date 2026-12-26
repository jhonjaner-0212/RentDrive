# RentDrive

Sistema de alquiler de vehículos. Este repositorio incluye el API (Node.js + Express + MySQL) y el catálogo de vehículos (frontend).

## Requisitos
- Node.js 18 o superior
- MySQL o MariaDB (por ejemplo XAMPP), con usuario `root` sin contraseña, o variables de entorno `DB_HOST`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, `DB_PORT`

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

## Reservas: correo y administración (variables de entorno)

| Variable | Para qué |
|---|---|
| `ADMIN_KEY` | Clave del panel `http://localhost:3000/admin.html`. Sin ella el panel queda deshabilitado |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_SECURE` | Servidor de correo para enviar la confirmación. Sin `SMTP_HOST` la reserva funciona pero **no se envía correo** y la pantalla lo avisa |
| `MAIL_FROM` | Remitente (opcional) |
| `PUBLIC_URL` | Dirección que aparece en el correo (por defecto `http://localhost:3000`) |

En Windows (CMD), antes de `npm start`:
```
set ADMIN_KEY=una-clave-segura
set SMTP_HOST=smtp.gmail.com
set SMTP_PORT=587
set SMTP_USER=tucuenta@gmail.com
set SMTP_PASS=tu-contraseña-de-aplicación
npm start
```
Con Gmail se necesita una *contraseña de aplicación* (no la contraseña normal). Nunca subas estas claves a GitHub.

## Pruebas
```
cd Backend
npm test
```
Requiere la base `RentDrive` creada.

## Documentación
Ver la carpeta `docs/`: arquitectura y alcance, informe de QA y guion del video.
