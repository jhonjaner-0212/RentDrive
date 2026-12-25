# Informe de QA · Catálogo de vehículos

## Hallazgos corregidos

| # | Hallazgo | Impacto | Corrección |
|---|---|---|---|
| 1 | `vehiculo.marca` era `UNIQUE` | No se podían registrar dos vehículos de la misma marca (el 2.º Toyota daba error) | Se quitó el `UNIQUE` de `marca` |
| 2 | `vehiculo.placa` no era `UNIQUE` | Se aceptaban placas duplicadas; el controlador esperaba ese error y nunca ocurría | `UNIQUE` sobre `placa` + el API responde 409 |
| 3 | `estado` aceptaba cualquier texto | Datos inconsistentes | `CHECK` en la BD y validación en el API |
| 4 | Sin validación de precios, placa ni tipos | Precios no numéricos o negativos llegaban hasta la BD | Módulo `vehiculoValidator.js` |
| 5 | `db.js` usaba `rentdrive` y el script crea `RentDrive` | Falla en Linux/Mac (distinguen mayúsculas) | Nombre alineado; acepta variables de entorno |
| 6 | JSON mal formado devolvía HTML de error de Express | El cliente no podía interpretarlo | Respuesta 400 en JSON |
| 7 | Ids como `abc` o `-1` llegaban a la consulta | Respuestas incoherentes | 400 con mensaje claro |
| 8 | En la actualización parcial se podía dejar `precio_dia < precio_hora` | Datos incoherentes | Se valida el registro completo resultante |

Los hallazgos 1 y 2 se reprodujeron en una base real antes de corregirlos. La migración `02_migracion_vehiculo.sql` se probó sobre el esquema antiguo.

## Reglas de validación

- `marca`: texto de 2 a 50 caracteres. `modelo`: texto de hasta 100.
- `placa`: formato colombiano `ABC123` (carro) o `ABC12D` (moto); se acepta con guion y se guarda en mayúsculas y sin guion.
- `precio_hora`, `precio_dia`: numéricos, mayores a 0, máximo 99.999.999,99, y `precio_dia ≥ precio_hora`.
- `estado`: `disponible` (por defecto), `alquilado` o `mantenimiento`.

> Los estados permitidos y la regla `precio_dia ≥ precio_hora` son definiciones nuestras; confirmarlas con el equipo.

## Pruebas automatizadas

**Backend** (`cd Backend && npm test`): 27 pruebas con el ejecutor de Node, sin dependencias nuevas.
- 13 unitarias del validador (placas válidas e inválidas, precios, estados, longitudes, tipos incorrectos).
- 14 de integración contra la BD real: crear, consultar, mismas marcas, placa duplicada, filtros, ordenamiento, intento de inyección SQL, actualización parcial, eliminación y el `CHECK` de la BD.

Requieren la base `RentDrive` creada. Las pruebas limpian los registros que crean.

**Frontend**: se ejecutó una suite de 40 comprobaciones en un navegador real (Chromium) contra el servidor y la BD, en escritorio (1366 px), tablet (768 px) y móvil (375 px). Pasó en 4 corridas consecutivas. Cubre carga, filtros, orden, estado vacío, errores de red, detalle, estimador, selección y su persistencia, enlaces directos, ausencia de scroll horizontal, botones táctiles de al menos 44 px y ausencia de errores en consola. Esa suite no se incluye en el proyecto.

Errores propios que estas pruebas detectaron y se corrigieron: el botón «Limpiar filtros» no aparecía en el estado vacío, y una respuesta tardía del servidor podía reescribir un detalle ya cerrado.

## Módulo de reservas

**Reglas validadas en el servidor:** nombre, documento (se normalizan puntos y espacios), teléfono de 7 a 15 dígitos, correo, dirección; entre 1 y 5 vehículos sin repetir; fechas reales (rechaza el 31 de febrero), inicio no en el pasado, duración de 1 hora a 365 días, y reserva con un máximo de un año de anticipación.

**Decisiones de seguridad e integridad**
- El total lo calcula el servidor; un total enviado por el cliente se ignora.
- Transacción con bloqueo de filas: dos personas no pueden reservar el mismo carro.
- Un documento o correo ya registrado con **otros datos** se rechaza (409), para que nadie reserve a nombre de otro cliente.
- Consultar una reserva exige número **y** correo; si alguno falla, el mensaje es el mismo y no se exponen documento, teléfono ni dirección.
- El panel y el cambio de etapa exigen `ADMIN_KEY`; sin esa variable quedan deshabilitados (403).
- El texto del cliente se escapa en el correo HTML y se inserta como texto en la página.

**Hallazgo corregido durante las pruebas:** con reservas simultáneas apareció un *deadlock* ocasional (1 de cada 6 corridas devolvía 500). Se corrigió bloqueando primero el vehículo y reintentando automáticamente. Después: 15 corridas seguidas sin fallos y una prueba de estrés con 120 peticiones por 20 vehículos dio exactamente 20 reservas y 100 rechazos 409, sin errores 500.

**Pruebas:** 23 nuevas en el backend (suite total: 50): validador (fechas, totales, números de reserva) e integración (reserva, correo simulado, correo caído, sin SMTP configurado, concurrencia, todo-o-nada con varios vehículos, seguridad de la consulta, etapas y liberación del vehículo).

**En navegador (39 comprobaciones, 3 corridas seguidas):** formulario, validaciones, pantalla de confirmación, avance de las etapas, conflicto de disponibilidad con el formulario abierto, panel de administración y móvil. El envío se verificó contra un **servidor SMTP real de pruebas**: el correo llegó con el destinatario, el asunto, el número de reserva y el texto de los pasos.

## Pendientes y observaciones (fuera de este módulo)

- `empleados.nombre_empleado` es `UNIQUE` y `documento_empleado` no: es el mismo tipo de error que tenía `marca`.
- El módulo genérico `/api/alquiler` no cambia el `estado` del vehículo; el flujo de **reservas** sí lo hace.
- Un vehículo reservado queda `alquilado` desde ese momento, aunque las fechas sean futuras: no hay calendario de disponibilidad por fechas.
- Las fechas se manejan en la hora local del servidor, sin zona horaria.
- El correo requiere configurar SMTP (ver README). Sin eso la reserva funciona y la pantalla avisa que no se envió.
- No hay autenticación: cualquiera puede crear, editar o eliminar vehículos con el API.
- No hay paginación: con muchos vehículos convendría agregarla.
