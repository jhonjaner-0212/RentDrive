iniciarGestion({
    recurso: "empleados",
    id: "id_empleado",
    singular: "empleado",
    campos: [
        { nombre: "nombre_empleado", regla: "nombre" },
        { nombre: "documento_empleado", regla: "documento" },
        { nombre: "telefono_empleado", regla: "telefono" },
        { nombre: "correo_empleado", regla: "correo" },
        { nombre: "direccion_empleado", regla: "texto" },
        { nombre: "cargo", regla: "texto" }
    ]
});
