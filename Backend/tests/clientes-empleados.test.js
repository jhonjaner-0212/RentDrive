// Pruebas de la API. Requieren MySQL encendido (el servidor lo inician ellas mismas).
const test = require("node:test");
const assert = require("node:assert/strict");

const app = require("../server");
const pool = require("../db");

let server, API;
test.before(() => {
    server = app.listen(0);
    API = `http://127.0.0.1:${server.address().port}/api`;
});
test.after(async () => {
    await new Promise((r) => server.close(r));
    await pool.end();
});

const unico = String(Date.now()).slice(-9);

const pedir = async (ruta, method = "GET", cuerpo) => {
    const res = await fetch(`${API}/${ruta}`, {
        method,
        headers: cuerpo ? { "Content-Type": "application/json" } : {},
        body: cuerpo ? JSON.stringify(cuerpo) : undefined
    });
    return { estado: res.status, datos: await res.json() };
};

const casos = [
    {
        recurso: "clientes", id: "id_cliente",
        nombre: "nombre", documento: "documento", correo: "correo",
        otros: { telefono: "3001234567", direccion: "Calle 1" }
    },
    {
        recurso: "empleados", id: "id_empleado",
        nombre: "nombre_empleado", documento: "documento_empleado", correo: "correo_empleado",
        otros: { telefono_empleado: "3001234567", direccion_empleado: "Calle 1", cargo: "Asesor" }
    }
];

for (const c of casos) {
    test(`${c.recurso}: CRUD, validación y duplicados`, async (t) => {
        const registro = {
            ...c.otros,
            [c.nombre]: "Persona de Prueba",
            [c.documento]: `T${unico}`,
            [c.correo]: `prueba${unico}@example.com`
        };
        let id;
        let otro;
        // Borra lo creado aunque falle alguna comprobación
        t.after(async () => {
            for (const n of [id, otro]) {
                if (n) await pedir(`${c.recurso}/${n}`, "DELETE");
            }
        });

        const creado = await pedir(c.recurso, "POST", registro);
        assert.equal(creado.estado, 201);
        id = creado.datos[c.id];

        const vacio = await pedir(c.recurso, "POST", {});
        assert.equal(vacio.estado, 400);

        const mismoDocumento = await pedir(c.recurso, "POST", {
            ...registro, [c.correo]: `otro${unico}@example.com`
        });
        otro = mismoDocumento.datos[c.id];
        assert.equal(mismoDocumento.estado, 409, "documento duplicado");

        const mismoCorreo = await pedir(c.recurso, "POST", {
            ...registro, [c.documento]: `U${unico}`
        });
        otro = otro || mismoCorreo.datos[c.id];
        assert.equal(mismoCorreo.estado, 409, "correo duplicado");

        const editado = await pedir(`${c.recurso}/${id}`, "PUT", { [c.nombre]: "Nombre Editado" });
        assert.equal(editado.estado, 200);

        const leido = await pedir(`${c.recurso}/${id}`);
        assert.equal(leido.datos[c.nombre], "Nombre Editado");

        const borrado = await pedir(`${c.recurso}/${id}`, "DELETE");
        assert.equal(borrado.estado, 200);

        const ausente = await pedir(`${c.recurso}/${id}`);
        assert.equal(ausente.estado, 404);
        id = undefined;
    });
}
