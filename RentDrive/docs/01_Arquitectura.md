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
- **Reserva del vehículo**: formulario con datos del cliente y fechas, número de reserva (`RD-000123`), correo de confirmación y pantalla de seguimiento con las etapas *verificación de datos → entrega → devolución final*.
- Consulta de la reserva por el cliente («Mi reserva») y panel del personal (`admin.html`) para avanzar las etapas.
- Interfaz responsiva (móvil, tablet y escritorio).

**Fuera del alcance**
- Pagos y la gestión de empleados (módulos de otros integrantes). La reserva usa las tablas `clientes`, `alquiler` y `vehiculo` existentes, sin modificar el controlador de alquiler.
- Autenticación y roles.
- Fotos reales de los vehículos (se usa una ilustración generada por marca).
- Pantalla para crear/editar vehículos (el API ya lo permite) y pago en línea de la reserva.
- Inicio de sesión de clientes y personal: el panel de administración se protege solo con una clave (`ADMIN_KEY`).

> El total mostrado antes de reservar es un estimado; al reservar, **el servidor recalcula el total** y ese es el valor guardado (días completos a tarifa diaria + horas sobrantes sin pasar de un día).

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

### Reservas

| Método | Ruta | Descripción | Respuestas |
|---|---|---|---|
| POST | `/api/reservas` | Crea una reserva por vehículo (todo o nada) y envía el correo | 201 · 400 · 404 · 409 |
| GET | `/api/reservas/:numero?correo=` | El cliente consulta su reserva (número **y** correo) | 200 · 404 |
| GET | `/api/reservas` | Lista con datos del cliente (requiere cabecera `x-admin-key`) | 200 · 401 · 403 |
| PATCH | `/api/reservas/:numero/estado` | Avanza la etapa (requiere `x-admin-key`) | 200 · 400 · 404 · 409 |

Etapas (`alquiler.estado`): `pendiente_verificacion → verificado → entregado → devuelto`; `cancelado` solo antes de la entrega. Al devolver o cancelar, el vehículo vuelve a `disponible`; al reservar pasa a `alquilado`.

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

## 5.b Flujo de la reserva

1. El cliente elige uno o varios vehículos disponibles y pulsa **Reservar** (desde la tarjeta/detalle o la barra de selección).
2. Llena sus datos y las fechas. El navegador valida y el servidor vuelve a validar.
3. El servidor, en **una transacción**: bloquea los vehículos, comprueba que sigan disponibles, registra al cliente (o reutiliza el existente), crea una reserva por vehículo con su total y marca los vehículos como `alquilado`. Si algo falla, no queda nada a medias.
4. Confirmada la reserva, envía el correo con el número. Si el correo falla, la reserva sigue válida y la pantalla **lo informa** en lugar de afirmar que se envió.
5. La pantalla de confirmación muestra el número y las etapas: **verificación de datos → entrega → devolución final**.
6. El personal avanza las etapas desde `admin.html`; el cliente ve el avance con «Actualizar estado» o en «Mi reserva».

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
├── Backend/   server.js · db.js · routes/ · controllers/ · validators/ · services/ (correo) · sql/ · tests/
├── Frontend/  index.html · admin.html · css/styles.css · js/catalogo.js · js/reserva.js · js/admin.js
└── docs/      arquitectura, QA, guion del video, diagramas
```
