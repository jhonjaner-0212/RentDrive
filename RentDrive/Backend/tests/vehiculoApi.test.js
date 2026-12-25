// Pruebas de integración de la API de vehículos contra la BD real (MySQL/MariaDB).
// Requisitos: BD RentDrive creada (sql/RentDrive.sql). Cada prueba limpia lo que crea.
const test = require("node:test");
const assert = require("node:assert/strict");
const app = require("../server");
const pool = require("../db");

let server, base;
const creados = [];

test.before(async () => {
    server = app.listen(0);
    base = `http://127.0.0.1:${server.address().port}/api/vehiculos`;
});

test.after(async () => {
    for (const id of creados) await pool.query("DELETE FROM vehiculo WHERE id_vehiculo = ?", [id]);
    await new Promise((r) => server.close(r));
    await pool.end();
});

const llamar = async (url, opciones = {}) => {
    const r = await fetch(url, {
        headers: { "Content-Type": "application/json" },
        ...opciones,
        body: opciones.body !== undefined ? (typeof opciones.body === "string" ? opciones.body : JSON.stringify(opciones.body)) : undefined
    });
    return { status: r.status, data: await r.json() };
};

const nuevo = (extra = {}) => ({
    marca: "QA-Marca", placa: "QAZ" + String(Math.floor(Math.random() * 900) + 100),
    modelo: "Modelo QA", precio_hora: 10000, precio_dia: 60000, ...extra
});

const crear = async (extra) => {
    const r = await llamar(base, { method: "POST", body: nuevo(extra) });
    if (r.data.id_vehiculo) creados.push(r.data.id_vehiculo);
    return r;
};

test("POST crea un vehículo (201) y GET lo devuelve", async () => {
    const c = await crear({ placa: "QAA111" });
    assert.equal(c.status, 201);
    const g = await llamar(`${base}/${c.data.id_vehiculo}`);
    assert.equal(g.status, 200);
    assert.equal(g.data.placa, "QAA111");
    assert.equal(g.data.estado, "disponible");
});

test("se permiten dos vehículos de la MISMA marca (regresión del UNIQUE en marca)", async () => {
    const a = await crear({ placa: "QAB111", marca: "MarcaRepetida" });
    const b = await crear({ placa: "QAB222", marca: "MarcaRepetida" });
    assert.equal(a.status, 201);
    assert.equal(b.status, 201);
});

test("placa duplicada responde 409", async () => {
    await crear({ placa: "QAC111" });
    const dup = await crear({ placa: "qac-111" }); // misma placa con otro formato
    assert.equal(dup.status, 409);
});

test("POST con datos inválidos responde 400 con detalles", async () => {
    const r = await llamar(base, { method: "POST", body: { marca: "X", placa: "12", precio_hora: -1 } });
    assert.equal(r.status, 400);
    assert.ok(Array.isArray(r.data.detalles) && r.data.detalles.length >= 4);
});

test("JSON mal formado responde 400 (no 500 ni HTML)", async () => {
    const r = await llamar(base, { method: "POST", body: "{esto no es json" });
    assert.equal(r.status, 400);
});

test("GET con id inválido responde 400; inexistente responde 404", async () => {
    assert.equal((await llamar(`${base}/abc`)).status, 400);
    assert.equal((await llamar(`${base}/-3`)).status, 400);
    assert.equal((await llamar(`${base}/999999`)).status, 404);
});

test("/marcas no se confunde con un :id", async () => {
    const r = await llamar(`${base}/marcas`);
    assert.equal(r.status, 200);
    assert.ok(Array.isArray(r.data));
});

test("filtros: estado, marca, búsqueda y rango de precio", async () => {
    await crear({ placa: "QAD111", marca: "FiltroMarca", modelo: "Alfa", precio_dia: 50000, estado: "disponible" });
    await crear({ placa: "QAD222", marca: "FiltroMarca", modelo: "Beta", precio_dia: 150000, estado: "mantenimiento" });

    let r = await llamar(`${base}?marca=FiltroMarca`);
    assert.equal(r.data.length, 2);

    r = await llamar(`${base}?marca=FiltroMarca&estado=mantenimiento`);
    assert.deepEqual(r.data.map((v) => v.modelo), ["Beta"]);

    r = await llamar(`${base}?q=alfa`);
    assert.ok(r.data.some((v) => v.placa === "QAD111"));

    r = await llamar(`${base}?marca=FiltroMarca&precio_min=100000`);
    assert.deepEqual(r.data.map((v) => v.modelo), ["Beta"]);

    r = await llamar(`${base}?marca=FiltroMarca&orden=precio_desc`);
    assert.deepEqual(r.data.map((v) => v.modelo), ["Beta", "Alfa"]);
});

test("filtros inválidos responden 400", async () => {
    for (const qs of ["estado=volando", "orden=drop", "precio_min=abc", "precio_max=-1", "precio_min=9&precio_max=1"]) {
        assert.equal((await llamar(`${base}?${qs}`)).status, 400, qs);
    }
});

test("el SQL no es inyectable por q/marca/orden", async () => {
    const r = await llamar(`${base}?q=${encodeURIComponent("' OR '1'='1")}`);
    assert.equal(r.status, 200);
    assert.equal(r.data.length, 0); // se trata como texto literal
    assert.equal((await llamar(`${base}?orden=${encodeURIComponent("id_vehiculo; DROP TABLE vehiculo")}`)).status, 400);
});

test("PUT actualiza parcialmente y valida el resultado completo", async () => {
    const c = await crear({ placa: "QAE111", precio_hora: 10000, precio_dia: 60000 });
    const id = c.data.id_vehiculo;

    let r = await llamar(`${base}/${id}`, { method: "PUT", body: { estado: "alquilado" } });
    assert.equal(r.status, 200);
    assert.equal((await llamar(`${base}/${id}`)).data.estado, "alquilado");

    // Subir solo precio_hora por encima del precio_dia guardado debe rechazarse
    r = await llamar(`${base}/${id}`, { method: "PUT", body: { precio_hora: 999999 } });
    assert.equal(r.status, 400);

    r = await llamar(`${base}/999999`, { method: "PUT", body: { estado: "alquilado" } });
    assert.equal(r.status, 404);
});

test("PUT no permite robar la placa de otro vehículo (409)", async () => {
    await crear({ placa: "QAF111" });
    const b = await crear({ placa: "QAF222" });
    const r = await llamar(`${base}/${b.data.id_vehiculo}`, { method: "PUT", body: { placa: "QAF111" } });
    assert.equal(r.status, 409);
});

test("DELETE elimina (200) y luego responde 404", async () => {
    const c = await crear({ placa: "QAG111" });
    const id = c.data.id_vehiculo;
    assert.equal((await llamar(`${base}/${id}`, { method: "DELETE" })).status, 200);
    assert.equal((await llamar(`${base}/${id}`, { method: "DELETE" })).status, 404);
});

test("la BD rechaza estados inválidos aunque se salte la API (CHECK)", async () => {
    await assert.rejects(
        pool.query("INSERT INTO vehiculo (marca,placa,modelo,precio_hora,precio_dia,estado) VALUES ('X1','QAH111','m',1,2,'volando')")
    );
});
