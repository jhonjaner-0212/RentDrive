# RentDrive · Arquitectura y alcance del módulo de catálogo de vehículos (Act. 1)

## 1. Descripción del negocio

RentDrive es un sistema de **alquiler de vehículos**. La empresa registra su flota, atiende clientes, cobra por hora o por día y lleva el control de alquileres y pagos. Este módulo cubre la **primera parte del recorrido del cliente**: consultar qué carros hay, compararlos y elegir uno.

Problema que resuelve: antes de alquilar, el cliente (o el empleado en mostrador) necesita ver rápidamente qué vehículos existen, cuáles están **disponibles**, cuánto cuestan por hora y por día, y poder filtrarlos.

## 2. Alcance

**Dentro del alcance (módulo `vehiculo`)**
- Consultar el catálogo completo desde el servidor.
- Filtrar por texto (marca, modelo, placa), marca, estado y rango de precio por día; ordenar por fecha, precio o marca.
- Ver el detalle de un vehículo.
- Seleccionar uno o varios vehículos disponibles y ver un **total estimado** según la duración.
- API de vehículos (listar, consultar, crear, actualizar, eliminar) con validación de datos.
- Interfaz responsiva (móvil, tablet y escritorio).

**Fuera del alcance**
- Registrar el alquiler a partir de la selección, pagos, clientes y empleados (módulos de otros integrantes).
- Autenticación y roles.
- Fotos reales de los vehículos (se usa una ilustración generada por marca).
- La pantalla de administración para crear/editar vehículos: el API ya lo permite, pero no hay interfaz.

> La selección y el total del catálogo son **estimados** con la tarifa publicada. El valor definitivo lo calcula el módulo de alquiler.

## 3. Arquitectura cliente-servidor

![Arquitectura](img/arquitectura_cliente_servidor.png)

| Capa | Tecnología | Responsabilidad |
|---|---|---|
| Cliente | HTML5, CSS3, JavaScript (sin librerías) | Mostrar el catálogo, enviar filtros, pintar tarjetas y detalle, gestionar la selección |
| Servidor | Node.js + Express 5 | Exponer el API REST en JSON y servir los archivos del frontend |
| Datos | MySQL / MariaDB (`mysql2`) | Guardar la tabla `vehiculo` y el resto del esquema |

**Decisiones de diseño**
- **El filtrado ocurre en el servidor**: el cliente solo envía parámetros (`?marca=Toyota&estado=disponible`) y recibe la lista ya filtrada. Así el catálogo escala aunque haya cientos de vehículos.
- **Una sola URL**: Express sirve el frontend y el API en `http://localhost:3000`, por lo que el navegador no necesita configurar CORS ni la dirección del API.
- **Seguridad**: consultas SQL parametrizadas (`?`), lista blanca para el orden, y el frontend inserta los datos como texto (no como HTML), lo que evita inyección SQL y XSS.
- **La base de datos es la última barrera**: `placa UNIQUE` y `CHECK` sobre `estado` y precios.

## 4. Endpoints del módulo

| Método | Ruta | Descripción | Respuestas |
|---|---|---|---|
| GET | `/api/vehiculos` | Lista con filtros: `q`, `marca`, `estado`, `precio_min`, `precio_max`, `orden` | 200 · 400 |
| GET | `/api/vehiculos/marcas` | Marcas existentes (llena el filtro) | 200 |
| GET | `/api/vehiculos/:id` | Detalle de un vehículo | 200 · 400 · 404 |
| POST | `/api/vehiculos` | Crear | 201 · 400 · 409 |
| PUT | `/api/vehiculos/:id` | Actualizar (parcial) | 200 · 400 · 404 · 409 |
| DELETE | `/api/vehiculos/:id` | Eliminar | 200 · 404 · 409 (tiene alquileres) |

Valores de `orden`: `reciente` (por defecto), `precio_asc`, `precio_desc`, `marca`.
Valores de `estado`: `disponible`, `alquilado`, `mantenimiento`.

## 5. Flujo de consulta de vehículos

![Flujo de consulta](img/flujo_consulta_vehiculos.png)

1. El usuario abre la página o cambia un filtro. `catalogo.js` arma la consulta con los valores del formulario.
2. Envía `GET /api/vehiculos?...`. Si había una consulta anterior en curso, la cancela para evitar respuestas desordenadas.
3. Express enruta hacia `vehiculoController`, que valida los filtros (responde 400 si son inválidos) y ejecuta el `SELECT` parametrizado.
4. La base devuelve las filas y el servidor responde `200` con JSON.
5. El navegador crea una tarjeta por vehículo y actualiza el contador. Si no hay resultados o falla la conexión, muestra un mensaje con acción (Limpiar filtros / Reintentar).
6. «Ver detalle» pide `GET /api/vehiculos/:id` y abre el diálogo. «Seleccionar» guarda el vehículo y recalcula el total estimado.

## 6. Modelo de datos del catálogo

```
vehiculo(id_vehiculo PK, marca, placa UNIQUE, modelo,
         precio_hora > 0, precio_dia > 0,
         estado CHECK IN ('disponible','alquilado','mantenimiento'))
```

`alquiler.id_vehiculo` referencia a `vehiculo`; por eso no se puede eliminar un vehículo con alquileres (el API responde 409).

## 7. Estructura del proyecto

```
RentDrive/
├── Backend/   server.js · db.js · routes/ · controllers/ · validators/ · sql/ · tests/
├── Frontend/  index.html · css/styles.css · js/catalogo.js
└── docs/      arquitectura, QA, guion del video, diagramas
```
