// Reglas de validación en el cliente.
// Cada regla devuelve un mensaje de error, o "" si el valor es correcto.
const reglas = {
    nombre: (v) => {
        if (!v) return "El nombre es obligatorio";
        if (!/^[\p{L} .'-]{3,100}$/u.test(v)) return "Solo letras, mínimo 3 caracteres";
        return "";
    },
    documento: (v) => {
        if (!v) return "El documento es obligatorio";
        if (!/^[A-Za-z0-9-]{5,20}$/.test(v)) return "Entre 5 y 20 letras, números o guiones";
        return "";
    },
    telefono: (v) => {
        if (!v) return "El teléfono es obligatorio";
        return /^\d{7,15}$/.test(v) ? "" : "Entre 7 y 15 números, sin espacios";
    },
    correo: (v) => {
        if (!v) return "El correo es obligatorio";
        return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? "" : "Escribe un correo válido";
    },
    texto: (v) => {
        if (!v) return "Este campo es obligatorio";
        return v.length > 100 ? "Máximo 100 caracteres" : "";
    }
};
