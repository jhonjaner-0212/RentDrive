iniciarGestion({
    recurso: "clientes",
    id: "id_cliente",
    singular: "cliente",
    campos: [
        { nombre: "nombre", regla: "nombre" },
        { nombre: "documento", regla: "documento" },
        { nombre: "telefono", regla: "telefono" },
        { nombre: "correo", regla: "correo" },
        { nombre: "direccion", regla: "texto" }
    ]
});
