# RentDrive - Definición de arquitectura (Actividad 1)

## Stack tecnológico

| Capa | Tecnología | Para qué |
|---|---|---|
| Estructura | HTML5 | Vistas y formularios |
| Estilos | CSS3 (Grid y Flexbox) | Diseño adaptable |
| Cliente | JavaScript sin frameworks, Fetch API | Validación y consumo de la API |
| Servidor | Node.js y Express 5 | API REST |
| Base de datos | MySQL / MariaDB (XAMPP) | Persistencia |
| Pruebas | Postman y `node:test` | Pruebas manuales y automáticas |
| Versiones | Git y GitHub | Trabajo en equipo |

## Arquitectura

Cliente (HTML, CSS, JS) → HTTP con JSON → API Express (rutas y controladores) → MySQL

## Estándares de comunicación

- Rutas en plural bajo `/api`, por ejemplo `/api/clientes`.
- Métodos: GET (consultar), POST (crear), PUT (actualizar) y DELETE (eliminar).
- Peticiones y respuestas en JSON.
- Los errores se responden como `{ "error": "mensaje" }`.
- Códigos: 200, 201, 400 (datos inválidos), 404 (no existe), 409 (duplicado) y 500.
- Nombres de campos en minúsculas con guion bajo, igual que en la base de datos.

## Convenciones de Git (propuesta para el equipo)

- Una rama por funcionalidad: `feature/clientes-empleados`.
- Mensajes cortos con prefijo: `feat:`, `fix:`, `docs:`, `test:`.
- No subir `node_modules` ni contraseñas.
- Hacer `git pull` antes de empezar a trabajar.
- Integrar a la rama principal mediante Pull Request revisado por un compañero.

## Validación

Se valida en dos niveles: en el cliente, para avisar al usuario antes de enviar,
y en el servidor, porque las peticiones pueden llegar sin pasar por el formulario.
La base de datos impide además los documentos y correos repetidos.
