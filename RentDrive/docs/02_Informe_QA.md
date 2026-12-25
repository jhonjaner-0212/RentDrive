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

## Pendientes y observaciones (fuera de este módulo)

- `empleados.nombre_empleado` es `UNIQUE` y `documento_empleado` no: es el mismo tipo de error que tenía `marca`.
- Al crear un alquiler no se vio que cambie el `estado` del vehículo (revisión superficial). Si no lo hace, un carro alquilado seguirá figurando como `disponible`.
- No hay autenticación: cualquiera puede crear, editar o eliminar vehículos con el API.
- No hay paginación: con muchos vehículos convendría agregarla.
