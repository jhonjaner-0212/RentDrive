// Pruebas unitarias del validador (no necesitan base de datos).  Ejecutar: npm test
const test = require("node:test");
const assert = require("node:assert/strict");
const { validarVehiculo, validarId } = require("../validators/vehiculoValidator");

const valido = () => ({
    marca: "Toyota", placa: "abc123", modelo: "Corolla 2022",
    precio_hora: 15000, precio_dia: 90000
});

test("acepta un vehículo válido y normaliza placa/estado", () => {
    const { errores, datos } = validarVehiculo(valido());
    assert.deepEqual(errores, []);
    assert.equal(datos.placa, "ABC123");
    assert.equal(datos.estado, "disponible");
});

test("acepta placa con guion y de moto (ABC12D)", () => {
    assert.equal(validarVehiculo({ ...valido(), placa: "abc-123" }).datos.placa, "ABC123");
    assert.deepEqual(validarVehiculo({ ...valido(), placa: "ABC12D" }).errores, []);
});

test("rechaza placas con formato inválido", () => {
    for (const placa of ["12", "ABCDEF", "AB1234", "ABC1234", "A B C123", "ñÑÑ123", ""]) {
        const { errores } = validarVehiculo({ ...valido(), placa });
        assert.ok(errores.length > 0, `debió rechazar placa "${placa}"`);
    }
});

test("exige los campos obligatorios", () => {
    const { errores } = validarVehiculo({});
    assert.equal(errores.length, 5); // marca, modelo, placa, precio_hora, precio_dia
});

test("body ausente o no-objeto no rompe el validador", () => {
    for (const body of [undefined, null, "texto", 42, []]) {
        assert.ok(validarVehiculo(body).errores.length > 0);
    }
});

test("rechaza precios no numéricos, cero, negativos y vacíos", () => {
    for (const precio of ["abc", "", 0, -5, null, NaN, Infinity, "  "]) {
        assert.ok(validarVehiculo({ ...valido(), precio_hora: precio }).errores.length > 0, `precio_hora=${precio}`);
        assert.ok(validarVehiculo({ ...valido(), precio_dia: precio }).errores.length > 0, `precio_dia=${precio}`);
    }
});

test("acepta precios numéricos enviados como texto", () => {
    const { errores, datos } = validarVehiculo({ ...valido(), precio_hora: "15000", precio_dia: "90000.50" });
    assert.deepEqual(errores, []);
    assert.equal(datos.precio_dia, 90000.5);
});

test("rechaza precio por encima del límite de DECIMAL(10,2)", () => {
    assert.ok(validarVehiculo({ ...valido(), precio_dia: 100000000 }).errores.length > 0);
});

test("precio_dia no puede ser menor que precio_hora", () => {
    const { errores } = validarVehiculo({ ...valido(), precio_hora: 50000, precio_dia: 10000 });
    assert.ok(errores.some((e) => e.includes("precio_dia no puede ser menor")));
});

test("solo permite estados conocidos", () => {
    assert.ok(validarVehiculo({ ...valido(), estado: "volando" }).errores.length > 0);
    for (const estado of ["disponible", "alquilado", "mantenimiento"]) {
        assert.deepEqual(validarVehiculo({ ...valido(), estado }).errores, []);
    }
});

test("límites de longitud de marca y modelo; recorta espacios", () => {
    assert.ok(validarVehiculo({ ...valido(), marca: "X" }).errores.length > 0);
    assert.ok(validarVehiculo({ ...valido(), marca: "M".repeat(51) }).errores.length > 0);
    assert.ok(validarVehiculo({ ...valido(), modelo: "M".repeat(101) }).errores.length > 0);
    assert.equal(validarVehiculo({ ...valido(), marca: "  Kia  " }).datos.marca, "Kia");
    assert.ok(validarVehiculo({ ...valido(), marca: "   " }).errores.length > 0);
});

test("rechaza tipos incorrectos (número/objeto donde va texto)", () => {
    assert.ok(validarVehiculo({ ...valido(), marca: 123 }).errores.length > 0);
    assert.ok(validarVehiculo({ ...valido(), placa: { a: 1 } }).errores.length > 0);
});

test("validarId acepta solo enteros positivos", () => {
    assert.equal(validarId("7"), 7);
    for (const id of ["0", "-1", "1.5", "abc", "1e3", "", " 3", "99999999999999999999"]) {
        assert.equal(validarId(id), null, `id "${id}"`);
    }
});
