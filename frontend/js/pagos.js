// Consulta de pagos
const pesos = (v) => "$" + Number(v).toLocaleString("es-CO");
const fecha = (v) => (v ? new Date(v).toLocaleString("es-CO") : "—");

// textContent evita que los datos se interpreten como HTML
function pintar(filas, columnas) {
    const cuerpo = document.querySelector("#tabla tbody");
    filas.forEach((registro) => {
        const fila = cuerpo.insertRow();
        columnas.forEach((dato) => (fila.insertCell().textContent = dato(registro) ?? "—"));
    });
    if (filas.length === 0) {
        const celda = cuerpo.insertRow().insertCell();
        celda.colSpan = columnas.length;
        celda.textContent = "No hay registros";
    }
}

function fallo(error) {
    const mensaje = document.querySelector("#mensaje");
    mensaje.textContent = error.message;
    mensaje.className = "fallo";
    mensaje.hidden = false;
}

api("pagos")
    .then((pagos) => pintar(pagos, [
        (p) => p.id_pago, (p) => p.id_alquiler, (p) => pesos(p.valor),
        (p) => p.metodo_pago, (p) => fecha(p.fecha_pago), (p) => p.estado_pago
    ]))
    .catch(fallo);
