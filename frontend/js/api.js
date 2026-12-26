// Comunicación con el backend
const URL_API = location.protocol === "file:" ? "http://localhost:3000/api" : "/api";

async function api(ruta, metodo = "GET", cuerpo) {
    let respuesta;
    try {
        respuesta = await fetch(`${URL_API}/${ruta}`, {
            method: metodo,
            headers: cuerpo ? { "Content-Type": "application/json" } : {},
            body: cuerpo ? JSON.stringify(cuerpo) : undefined
        });
    } catch {
        throw new Error("No se pudo conectar con el servidor. ¿Está encendido?");
    }
    const datos = await respuesta.json().catch(() => ({}));
    if (!respuesta.ok) throw new Error(datos.error || `Error ${respuesta.status}`);
    return datos;
}
