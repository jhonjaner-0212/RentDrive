# Guion del video (Act. 5) · duración sugerida: 10 min

**Preparación antes de grabar:** arrancar el servidor con `ADMIN_KEY` definida (y SMTP si se quiere mostrar el correo real; ver README). Abrir en otra pestaña `http://localhost:3000/admin.html`.

**Preparación (catálogo):** BD cargada con `RentDrive.sql` y `03_datos_ejemplo_vehiculos.sql`, servidor corriendo (`npm start` en `Backend`), navegador en `http://localhost:3000` con el panel de herramientas de desarrollador cerrado. Tener abiertas en pestañas: los dos diagramas de `docs/img`, y el código (`vehiculoController.js`, `catalogo.js`, `styles.css`).

| Tiempo | Qué se muestra | Qué se dice |
|---|---|---|
| 0:00–0:30 | Pantalla del catálogo | Presentación: nombre, proyecto RentDrive y mi parte: maquetación, estilos y catálogo de vehículos. |
| 0:30–1:30 | Descripción del negocio (doc 01, secciones 1 y 2) | Qué es RentDrive, qué problema resuelve el catálogo y qué queda fuera del alcance (alquiler y pagos). |
| 1:30–3:00 | Diagrama de arquitectura | Tres capas: navegador, Express y MySQL. El cliente pide datos por HTTP y recibe JSON. Express sirve frontend y API en el mismo puerto. El filtrado lo hace el servidor. |
| 3:00–4:00 | Diagrama de flujo | Recorrer los pasos: filtro → GET con parámetros → validación → SELECT parametrizado → JSON → tarjetas. Mencionar el 400 y el 404. |
| 4:00–5:30 | **En vivo** en el navegador | Mostrar los 12 vehículos. Filtrar por marca Toyota; añadir estado «disponible»; buscar «duster»; ordenar por precio; escribir un mínimo mayor al máximo para ver el aviso; limpiar. Abrir «Ver detalle», cambiar días y horas en el estimador. |
| 5:30–6:30 | **En vivo**: selección | Seleccionar dos carros, abrir la barra inferior, cambiar la duración y mostrar el total. Mostrar que uno «Alquilado» no se puede seleccionar. Recargar y ver que la selección se conserva. |
| 6:30–8:30 | **En vivo**: reserva | Seleccionar un carro → **Reservar**. Llenar los datos y las fechas. Confirmar: mostrar la pantalla con el aviso del correo, el número `RD-…` y los pasos. En `admin.html`: marcar datos verificados → entrega → devolución, y en «Actualizar estado» ver cómo avanzan los pasos. Volver al catálogo: el carro se liberó al devolver. |
| 8:30–9:15 | Redimensionar la ventana (o modo móvil del navegador) | Una columna en móvil, filtros colapsables, dos columnas en tablet, barra lateral en escritorio. Mencionar el HTML semántico y el diseño mobile-first. |
| 9:15–10:00 | Terminal con `npm test`; luego cierre | Mostrar las 50 pruebas pasando y explicar el error de `marca UNIQUE` que se encontró y corrigió. Cierre: qué sigue (conectar la selección con el módulo de alquiler). |

**Comprobar el video antes de entregarlo:** se oye bien el audio, el texto se lee en pantalla completa, se muestra una consulta con filtro y una selección en vivo, y dura lo que pide la actividad.

**Si algo falla durante la grabación:** el error «No pudimos cargar el catálogo» significa que el servidor no está encendido; revisa que `npm start` siga activo y que MySQL esté corriendo.
