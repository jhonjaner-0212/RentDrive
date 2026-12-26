// Consulta de alquileres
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

Promise.all([api("alquiler"), api("clientes"), api("vehiculos")])
    .then(([alquileres, clientes, vehiculos]) => {
        const lista = Array.isArray(vehiculos) ? vehiculos : vehiculos.data ?? vehiculos.vehiculos ?? [];
        const cliente = (id) => clientes.find((c) => c.id_cliente === id)?.nombre ?? `Cliente ${id}`;
        const vehiculo = (id) => {
            const v = lista.find((x) => x.id_vehiculo === id);
            return v ? `${v.marca} ${v.modelo} (${v.placa})` : `Vehículo ${id}`;
        };
        pintar(alquileres, [
            (a) => a.id_alquiler, (a) => cliente(a.id_cliente), (a) => vehiculo(a.id_vehiculo),
            (a) => fecha(a.fecha_inicio), (a) => fecha(a.fecha_fin), (a) => pesos(a.total), (a) => a.estado
        ]);
    })
    .catch(fallo);
