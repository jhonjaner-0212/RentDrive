// Integración de /api/reservas contra la BD real. Requiere la base RentDrive creada.
const test = require("node:test");
const assert = require("node:assert/strict");
const app = require("../server");
const pool = require("../db");
const mailer = require("../services/mailer");

let server, base;
const vehiculosQA = [], docsQA = [];
const correosEnviados = [];
const CLAVE = "clave-de-pruebas";

test.before(() => {
    process.env.ADMIN_KEY = CLAVE;
    mailer.setTransport({ sendMail: async (m) => { correosEnviados.push(m); return {}; } });
    server = app.listen(0);
    base = `http://127.0.0.1:${server.address().port}/api/reservas`;
});
test.after(async () => {
    for (const doc of docsQA) {
        await pool.query("DELETE a FROM alquiler a JOIN clientes c ON c.id_cliente=a.id_cliente WHERE c.documento=?", [doc]);
        await pool.query("DELETE FROM clientes WHERE documento=?", [doc]);
    }
    for (const id of vehiculosQA) await pool.query("DELETE FROM vehiculo WHERE id_vehiculo=?", [id]);
    mailer.setTransport(null);
    await new Promise((r) => server.close(r));
    await pool.end();
});

let n = 0;
const nuevoVehiculo = async (estado = "disponible") => {
    n++;
    const [r] = await pool.query("INSERT INTO vehiculo (marca,placa,modelo,precio_hora,precio_dia,estado) VALUES ('QA',?,?,10000,60000,?)", [`QRS${String(100 + n)}`, `Modelo ${n}`, estado]);
    vehiculosQA.push(r.insertId);
    return r.insertId;
};
const estadoVehiculo = async (id) => (await pool.query("SELECT estado FROM vehiculo WHERE id_vehiculo=?", [id]))[0][0].estado;
const pad = (x) => String(x).padStart(2, "0");
const fecha = (diasDesdeHoy, hora = 10) => { const d = new Date(); d.setDate(d.getDate() + diasDesdeHoy); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(hora)}:00`; };
const cuerpo = (vehiculos, extra = {}) => {
    const doc = `QA${Date.now()}${n++}`;
    docsQA.push(doc);
    return { cliente: { nombre: "Cliente de Prueba", documento: doc, telefono: "3001234567", correo: `${doc.toLowerCase()}@prueba.com`, direccion: "Calle 1 # 2-3" },
        vehiculos, fecha_inicio: fecha(1), fecha_fin: fecha(3), ...extra };
};
const http = async (url, op = {}) => {
    const r = await fetch(url, { headers: { "Content-Type": "application/json", ...(op.headers || {}) }, method: op.method, body: op.body ? JSON.stringify(op.body) : undefined });
    return { status: r.status, data: await r.json() };
};
const crear = (b) => http(base, { method: "POST", body: b });
const admin = { "x-admin-key": CLAVE };

test("crea la reserva: número RD-, total calculado por el servidor, vehículo pasa a alquilado y se envía el correo", async () => {
    const v = await nuevoVehiculo();
    correosEnviados.length = 0;
    const b = cuerpo([v]);
    const r = await crear(b);
    assert.equal(r.status, 201);
    assert.match(r.data.reservas[0].numero, /^RD-\d{6}$/);
    assert.equal(r.data.reservas[0].estado, "pendiente_verificacion");
    assert.equal(r.data.reservas[0].total, 120000); // 2 días × 60.000
    assert.equal(await estadoVehiculo(v), "alquilado");
    assert.deepEqual(r.data.correo, { enviado: true });
    assert.equal(correosEnviados.length, 1);
    assert.equal(correosEnviados[0].to, b.cliente.correo);
    assert.ok(correosEnviados[0].text.includes(r.data.reservas[0].numero));
});

test("un total enviado por el cliente se ignora", async () => {
    const v = await nuevoVehiculo();
    const r = await crear(cuerpo([v], { total: 1 }));
    assert.equal(r.data.reservas[0].total, 120000);
});

test("el correo escapa HTML del nombre", async () => {
    const v = await nuevoVehiculo(); correosEnviados.length = 0;
    const b = cuerpo([v]); b.cliente.nombre = "Ana <b>Ruiz</b>";
    await crear(b); // el nombre con < > se rechaza en validación
    const b2 = cuerpo([v]); b2.cliente.nombre = "Ana O'Brien";
    const r = await crear(b2);
    assert.equal(r.status, 201);
    assert.ok(correosEnviados[0].html.includes("O&#39;Brien"));
});

test("si el correo falla, la reserva igual se crea y se informa", async () => {
    const v = await nuevoVehiculo();
    mailer.setTransport({ sendMail: async () => { throw new Error("SMTP caído"); } });
    const r = await crear(cuerpo([v]));
    mailer.setTransport({ sendMail: async (m) => { correosEnviados.push(m); return {}; } });
    assert.equal(r.status, 201);
    assert.equal(r.data.correo.enviado, false);
    assert.equal(await estadoVehiculo(v), "alquilado");
});

test("sin SMTP configurado se informa enviado:false", async () => {
    const v = await nuevoVehiculo();
    mailer.setTransport(null); delete process.env.SMTP_HOST;
    const r = await crear(cuerpo([v]));
    mailer.setTransport({ sendMail: async (m) => { correosEnviados.push(m); return {}; } });
    assert.equal(r.status, 201);
    assert.equal(r.data.correo.enviado, false);
    assert.match(r.data.correo.motivo, /no está configurado/);
});

test("no se puede reservar un vehículo ya alquilado, en mantenimiento ni inexistente", async () => {
    const v = await nuevoVehiculo();
    assert.equal((await crear(cuerpo([v]))).status, 201);
    assert.equal((await crear(cuerpo([v]))).status, 409);
    assert.equal((await crear(cuerpo([await nuevoVehiculo("mantenimiento")]))).status, 409);
    assert.equal((await crear(cuerpo([999999]))).status, 404);
});

test("no se puede reservar en fechas cruzadas con un alquiler de /api/alquiler", async () => {
    const v = await nuevoVehiculo();
    const previa = cuerpo([await nuevoVehiculo()]);
    assert.equal((await crear(previa)).status, 201); // registra al cliente
    const [[c]] = await pool.query("SELECT id_cliente FROM clientes WHERE documento=?", [previa.cliente.documento]);
    const alquiler = await http(base.replace("/reservas", "/alquiler"), { method: "POST", body: {
        id_cliente: c.id_cliente, id_vehiculo: v,
        fecha_inicio: fecha(2).replace("T", " ") + ":00", fecha_fin: fecha(4).replace("T", " ") + ":00"
    } });
    assert.equal(alquiler.status, 201);
    assert.equal((await crear(cuerpo([v]))).status, 409);                                              // días 1 a 3: se cruza
    assert.equal((await crear(cuerpo([v], { fecha_inicio: fecha(5), fecha_fin: fecha(6) }))).status, 201); // después: libre
});

test("dos reservas simultáneas del mismo vehículo: solo una gana", async () => {
    const v = await nuevoVehiculo();
    const rs = await Promise.all([crear(cuerpo([v])), crear(cuerpo([v])), crear(cuerpo([v]))]);
    assert.deepEqual(rs.map((r) => r.status).sort(), [201, 409, 409], JSON.stringify(rs.map((r) => [r.status, r.data.error])));
});

test("varios vehículos: todo o nada", async () => {
    const a = await nuevoVehiculo(), b = await nuevoVehiculo(), ocupado = await nuevoVehiculo("alquilado");
    const fallida = await crear(cuerpo([a, b, ocupado]));
    assert.equal(fallida.status, 409);
    assert.equal(await estadoVehiculo(a), "disponible"); // no quedó nada a medias
    const ok = await crear(cuerpo([a, b]));
    assert.equal(ok.status, 201);
    assert.equal(ok.data.reservas.length, 2);
    assert.notEqual(ok.data.reservas[0].numero, ok.data.reservas[1].numero);
});

test("datos inválidos → 400 con detalles; JSON roto → 400", async () => {
    const r = await crear({ cliente: {}, vehiculos: [], fecha_inicio: "x", fecha_fin: "y" });
    assert.equal(r.status, 400);
    assert.ok(r.data.detalles.length >= 6);
    const roto = await fetch(base, { method: "POST", headers: { "Content-Type": "application/json" }, body: "{no" });
    assert.equal(roto.status, 400);
});

test("mismo cliente puede volver a reservar; mismo documento con otro correo → 409", async () => {
    const v1 = await nuevoVehiculo(), v2 = await nuevoVehiculo(), v3 = await nuevoVehiculo();
    const b = cuerpo([v1]);
    assert.equal((await crear(b)).status, 201);
    assert.equal((await crear({ ...b, vehiculos: [v2] })).status, 201);
    const suplantado = { ...b, vehiculos: [v3], cliente: { ...b.cliente, correo: "otro@correo.com" } };
    assert.equal((await crear(suplantado)).status, 409);
    assert.equal(await estadoVehiculo(v3), "disponible");
});

test("consulta del cliente: requiere número Y correo correctos", async () => {
    const v = await nuevoVehiculo();
    const b = cuerpo([v]);
    const { numero } = (await crear(b)).data.reservas[0];
    const ok = await http(`${base}/${numero}?correo=${encodeURIComponent(b.cliente.correo.toUpperCase())}`);
    assert.equal(ok.status, 200);
    assert.equal(ok.data.estado, "pendiente_verificacion");
    assert.equal(ok.data.cliente.nombre, "Cliente de Prueba");
    assert.equal(ok.data.cliente.documento, undefined); // no se exponen datos personales
    assert.equal((await http(`${base}/${numero}?correo=otro@correo.com`)).status, 404);
    assert.equal((await http(`${base}/${numero}`)).status, 404);
    assert.equal((await http(`${base}/RD-999999?correo=${b.cliente.correo}`)).status, 404);
    assert.equal((await http(`${base}/1%20OR%201=1?correo=x`)).status, 404);
});

test("administración: sin clave 401, clave mala 401, sin ADMIN_KEY 403", async () => {
    assert.equal((await http(base)).status, 401);
    assert.equal((await http(base, { headers: { "x-admin-key": "mala" } })).status, 401);
    assert.equal((await http(base, { headers: admin })).status, 200);
    delete process.env.ADMIN_KEY;
    assert.equal((await http(base, { headers: admin })).status, 403);
    process.env.ADMIN_KEY = CLAVE;
});

test("proceso completo: verificación → entrega → devolución libera el vehículo", async () => {
    const v = await nuevoVehiculo();
    const b = cuerpo([v]);
    const { numero } = (await crear(b)).data.reservas[0];
    const url = `${base}/${numero}/estado`;
    const cambiar = (estado) => http(url, { method: "PATCH", headers: admin, body: { estado } });

    assert.equal((await cambiar("entregado")).status, 409);  // no se puede saltar la verificación
    assert.equal((await cambiar("verificado")).status, 200);
    assert.equal((await cambiar("verificado")).status, 409);
    assert.equal((await cambiar("entregado")).status, 200);
    assert.equal(await estadoVehiculo(v), "alquilado");
    assert.equal((await cambiar("cancelado")).status, 409);   // ya entregado: no se cancela
    assert.equal((await cambiar("devuelto")).status, 200);
    assert.equal(await estadoVehiculo(v), "disponible");
    assert.equal((await http(`${base}/${numero}?correo=${b.cliente.correo}`)).data.estado, "devuelto");
    assert.equal((await cambiar("verificado")).status, 409);  // reserva cerrada
});

test("cancelar libera el vehículo; estado inválido 400; reserva inexistente 404; PATCH sin clave 401", async () => {
    const v = await nuevoVehiculo();
    const { numero } = (await crear(cuerpo([v]))).data.reservas[0];
    const url = `${base}/${numero}/estado`;
    assert.equal((await http(url, { method: "PATCH", body: { estado: "cancelado" } })).status, 401);
    assert.equal((await http(url, { method: "PATCH", headers: admin, body: { estado: "volando" } })).status, 400);
    assert.equal((await http(url, { method: "PATCH", headers: admin, body: { estado: "cancelado" } })).status, 200);
    assert.equal(await estadoVehiculo(v), "disponible");
    assert.equal((await http(`${base}/RD-999999/estado`, { method: "PATCH", headers: admin, body: { estado: "verificado" } })).status, 404);
});

test("el listado de administración incluye los datos del cliente para verificarlos", async () => {
    const v = await nuevoVehiculo();
    const b = cuerpo([v]); await crear(b);
    const r = await http(base, { headers: admin });
    const fila = r.data.find((x) => x.cliente.documento === b.cliente.documento.toUpperCase());
    assert.ok(fila);
    assert.equal(fila.cliente.telefono, "3001234567");
});
