// Lógica común de gestión: listar, buscar, crear, editar y eliminar
function iniciarGestion({ recurso, id, singular, campos }) {
    const formulario = document.querySelector("#formulario");
    const titulo = document.querySelector("#titulo-formulario");
    const cancelar = document.querySelector("#cancelar");
    const guardar = document.querySelector("#guardar");
    const mensaje = document.querySelector("#mensaje");
    const cuerpoTabla = document.querySelector("#tabla tbody");
    const buscar = document.querySelector("#buscar");

    let registros = [];
    let editando = null; // id del registro en edición

    const avisar = (texto, tipo = "exito") => {
        mensaje.textContent = texto;
        mensaje.className = tipo;
        mensaje.hidden = false;
    };

    const validarCampo = (campo) => {
        const input = formulario.elements[campo.nombre];
        const error = reglas[campo.regla](input.value.trim());
        input.setAttribute("aria-invalid", error ? "true" : "false");
        document.querySelector(`#error-${campo.nombre}`).textContent = error;
        return !error;
    };

    const limpiar = () => {
        formulario.reset();
        editando = null;
        titulo.textContent = `Registrar ${singular}`;
        cancelar.hidden = true;
        campos.forEach((c) => {
            formulario.elements[c.nombre].removeAttribute("aria-invalid");
            document.querySelector(`#error-${c.nombre}`).textContent = "";
        });
    };

    const editar = (registro) => {
        limpiar();
        editando = registro[id];
        campos.forEach((c) => (formulario.elements[c.nombre].value = registro[c.nombre] ?? ""));
        titulo.textContent = `Editar ${singular}`;
        cancelar.hidden = false;
        formulario.scrollIntoView({ behavior: "smooth" });
    };

    const eliminar = async (registro) => {
        if (!confirm(`¿Eliminar a ${registro[campos[0].nombre]}?`)) return;
        try {
            await api(`${recurso}/${registro[id]}`, "DELETE");
            if (editando === registro[id]) limpiar();
            avisar("Registro eliminado");
            await cargar();
        } catch (error) {
            avisar(error.message, "fallo");
        }
    };

    const boton = (texto, clase, accion) => {
        const b = document.createElement("button");
        b.type = "button";
        b.textContent = texto;
        b.className = clase;
        b.addEventListener("click", accion);
        return b;
    };

    // Se usa textContent para que los datos nunca se interpreten como HTML
    const pintar = () => {
        const filtro = buscar.value.trim().toLowerCase();
        const visibles = registros.filter((r) =>
            campos.some((c) => String(r[c.nombre] ?? "").toLowerCase().includes(filtro))
        );
        cuerpoTabla.replaceChildren();
        visibles.forEach((registro) => {
            const fila = cuerpoTabla.insertRow();
            campos.forEach((c) => (fila.insertCell().textContent = registro[c.nombre] ?? "—"));
            const acciones = document.createElement("div");
            acciones.className = "acciones";
            acciones.append(
                boton("Editar", "secundario", () => editar(registro)),
                boton("Eliminar", "peligro", () => eliminar(registro))
            );
            fila.insertCell().append(acciones);
        });
        if (visibles.length === 0) {
            const celda = cuerpoTabla.insertRow().insertCell();
            celda.colSpan = campos.length + 1;
            celda.textContent = "No hay registros";
        }
    };

    const cargar = async () => {
        try {
            registros = await api(recurso);
            pintar();
        } catch (error) {
            avisar(error.message, "fallo");
        }
    };

    formulario.addEventListener("submit", async (evento) => {
        evento.preventDefault();
        mensaje.hidden = true;

        // map() valida todos los campos para mostrar todos los errores a la vez
        const resultados = campos.map(validarCampo);
        if (resultados.includes(false)) {
            avisar("Revisa los campos marcados en rojo", "fallo");
            return;
        }

        const datos = Object.fromEntries(
            campos.map((c) => [c.nombre, formulario.elements[c.nombre].value.trim()])
        );
        guardar.disabled = true;
        try {
            if (editando === null) {
                await api(recurso, "POST", datos);
                avisar("Registro creado");
            } else {
                await api(`${recurso}/${editando}`, "PUT", datos);
                avisar("Registro actualizado");
            }
            limpiar();
            await cargar();
        } catch (error) {
            avisar(error.message, "fallo");
        } finally {
            guardar.disabled = false;
        }
    });

    campos.forEach((c) =>
        formulario.elements[c.nombre].addEventListener("blur", () => validarCampo(c))
    );
    cancelar.addEventListener("click", limpiar);
    buscar.addEventListener("input", pintar);

    limpiar();
    cargar();
}
