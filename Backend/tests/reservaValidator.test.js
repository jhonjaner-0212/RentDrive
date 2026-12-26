const test = require("node:test");
const assert = require("node:assert/strict");
const { validarReserva, calcularTotal, parsearFecha, formatearNumero, parsearNumero } = require("../validators/reservaValidator");

const AHORA = new Date(2026, 11, 25, 9, 0); // 25-dic-2026 09:00
const base = () => ({
    cliente: { nombre: "María José Pérez", documento: "1.234.567.890", telefono: "+57 300 123 4567", correo: "Maria@Correo.com", direccion: "Calle 10 # 5-20" },
    vehiculos: [1, 2], fecha_inicio: "2026-12-26T10:00", fecha_fin: "2026-12-28T10:00"
});

test("acepta una reserva válida y normaliza documento y correo", () => {
    const { errores, datos } = validarReserva(base(), AHORA);
    assert.deepEqual(errores, []);
    assert.equal(datos.cliente.documento, "1234567890");
    assert.equal(datos.cliente.correo, "maria@correo.com");
    assert.deepEqual(datos.vehiculos, [1, 2]);
});

test("exige todos los campos del cliente", () => {
    const { errores } = validarReserva({ ...base(), cliente: {} }, AHORA);
    assert.equal(errores.length, 5);
});

test("rechaza correos, teléfonos y nombres inválidos", () => {
    for (const correo of ["sin-arroba", "a@b", "a b@c.com", ""]) assert.ok(validarReserva({ ...base(), cliente: { ...base().cliente, correo } }, AHORA).errores.length, correo);
    for (const telefono of ["123", "abcdefghij", "1".repeat(21)]) assert.ok(validarReserva({ ...base(), cliente: { ...base().cliente, telefono } }, AHORA).errores.length, telefono);
    for (const nombre of ["Al", "12345", "<script>alert(1)</script>"]) assert.ok(validarReserva({ ...base(), cliente: { ...base().cliente, nombre } }, AHORA).errores.length, nombre);
});

test("valida la lista de vehículos", () => {
    for (const vehiculos of [[], undefined, "1", [0], [-1], [1, 1], ["a"], [1, 2, 3, 4, 5, 6]]) {
        assert.ok(validarReserva({ ...base(), vehiculos }, AHORA).errores.length, JSON.stringify(vehiculos));
    }
    assert.deepEqual(validarReserva({ ...base(), vehiculos: ["3"] }, AHORA).datos.vehiculos, [3]);
});

test("valida fechas: formato, existencia, pasado, orden y duración", () => {
    const con = (i, f) => validarReserva({ ...base(), fecha_inicio: i, fecha_fin: f }, AHORA).errores.length;
    assert.ok(con("2026-02-31T10:00", "2026-03-05T10:00"), "31 de febrero");
    assert.ok(con("ayer", "mañana"));
    assert.ok(con("2026-12-20T10:00", "2026-12-28T10:00"), "inicio en el pasado");
    assert.ok(con("2026-12-26T10:00", "2026-12-25T10:00"), "fin antes del inicio");
    assert.ok(con("2026-12-26T10:00", "2026-12-26T10:30"), "menos de 1 hora");
    assert.ok(con("2026-12-26T10:00", "2028-12-26T10:00"), "más de 365 días");
    assert.ok(con("2028-01-01T10:00", "2028-01-02T10:00"), "con más de un año de anticipación");
    assert.equal(con("2026-12-25T09:02", "2026-12-26T09:02"), 0, "empezar 'ahora' está permitido");
});

test("parsearFecha detecta fechas inexistentes", () => {
    assert.ok(parsearFecha("2028-02-29T10:00")); // 2028 es bisiesto
    assert.equal(parsearFecha("2027-02-29T10:00"), null);
    assert.equal(parsearFecha(12345), null);
});

test("calcularTotal: días completos + horas sobrantes sin superar un día", () => {
    const d = (h) => new Date(2026, 11, 26, h);
    assert.equal(calcularTotal(d(10), d(12), 15000, 90000), 30000);          // 2 h
    assert.equal(calcularTotal(d(10), new Date(2026, 11, 26, 10, 30), 15000, 90000) === undefined, false);
    assert.equal(calcularTotal(new Date(2026, 11, 26, 10), new Date(2026, 11, 26, 11, 1), 15000, 90000), 30000); // hora iniciada
    assert.equal(calcularTotal(d(0), new Date(2026, 11, 26, 23), 15000, 90000), 90000); // 23 h cuestan lo de un día (tope)
    assert.equal(calcularTotal(d(10), new Date(2026, 11, 28, 10), 15000, 90000), 180000); // 2 días
    assert.equal(calcularTotal(d(10), new Date(2026, 11, 28, 12), 15000, 90000), 210000); // 2 días + 2 h
});

test("número de reserva: formato y lectura", () => {
    assert.equal(formatearNumero(12), "RD-000012");
    assert.equal(parsearNumero("rd-000012"), 12);
    for (const n of ["12", "RD-", "RD-abc", "RD-1; DROP", "", null]) assert.equal(parsearNumero(n), null, String(n));
});
