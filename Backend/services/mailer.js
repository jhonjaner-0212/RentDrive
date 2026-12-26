// Envío del correo de confirmación de reserva con nodemailer (SMTP).
// Variables de entorno: SMTP_HOST, SMTP_PORT (587), SMTP_SECURE (true/false), SMTP_USER, SMTP_PASS, MAIL_FROM, PUBLIC_URL.
// Si SMTP_HOST no está definido NO se envía nada y la API lo informa con claridad (enviado: false).
const nodemailer = require("nodemailer");

let transporte = null;

const crearDesdeEntorno = () => {
    if (!process.env.SMTP_HOST) return null;
    const puerto = Number(process.env.SMTP_PORT || 587);
    return nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port: puerto,
        secure: process.env.SMTP_SECURE ? process.env.SMTP_SECURE === "true" : puerto === 465,
        auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
        connectionTimeout: 8000, greetingTimeout: 8000, socketTimeout: 10000
    });
};

// Permite inyectar un transporte (pruebas). null = volver a leer el entorno.
const setTransport = (t) => { transporte = t; };

// Escapa el texto del usuario antes de ponerlo en el HTML del correo
const esc = (s) => String(s).replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
const cop = (n) => new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 0 }).format(Number(n));

const construirCorreo = ({ cliente, reservas, url }) => {
    const asunto = reservas.length === 1
        ? `Reserva ${reservas[0].numero} confirmada · RentDrive`
        : `Reservas ${reservas.map((r) => r.numero).join(", ")} confirmadas · RentDrive`;

    const pasos = [
        "Verificación de datos: validamos tu documento y tus datos de contacto.",
        "Entrega: recoges el vehículo presentando tu documento y tu número de reserva.",
        "Devolución final: devuelves el vehículo en la fecha acordada y se cierra la reserva."
    ];
    const lineas = reservas.map((r) =>
        `• ${r.numero} — ${r.vehiculo.marca} ${r.vehiculo.modelo} (placa ${r.vehiculo.placa})\n  Del ${r.fecha_inicio} al ${r.fecha_fin} · Total estimado ${cop(r.total)}`);

    const text = `Hola ${cliente.nombre},\n\nTu reserva fue registrada. Guarda tu número de reserva:\n\n${lineas.join("\n")}\n\n` +
        `Próximos pasos:\n${pasos.map((p, i) => `${i + 1}. ${p}`).join("\n")}\n\n` +
        `Puedes consultar el estado en ${url} (sección "Mi reserva") con tu número y este correo.\n\nRentDrive`;

    const html = `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#1b2433">
<h2 style="color:#1d4ed8">¡Reserva registrada!</h2>
<p>Hola ${esc(cliente.nombre)}, guarda tu número de reserva:</p>
${reservas.map((r) => `<div style="border:1px solid #dde3ee;border-radius:8px;padding:12px;margin:8px 0">
<div style="font-size:22px;font-weight:700;letter-spacing:1px">${esc(r.numero)}</div>
<div>${esc(r.vehiculo.marca)} ${esc(r.vehiculo.modelo)} · placa ${esc(r.vehiculo.placa)}</div>
<div>Del ${esc(r.fecha_inicio)} al ${esc(r.fecha_fin)}</div>
<div><strong>Total estimado: ${esc(cop(r.total))}</strong></div></div>`).join("")}
<h3>Próximos pasos</h3><ol>${pasos.map((p) => `<li>${esc(p)}</li>`).join("")}</ol>
<p>Consulta el estado en <a href="${esc(url)}">${esc(url)}</a> (sección «Mi reserva») con tu número y este correo.</p>
<p style="color:#5a667a">RentDrive</p></div>`;
    return { asunto, text, html };
};

// Nunca lanza: devuelve { enviado, motivo? } para que la reserva no falle por un problema de correo.
const enviarConfirmacion = async ({ cliente, reservas }) => {
    const t = transporte || (transporte = crearDesdeEntorno());
    if (!t) return { enviado: false, motivo: "El servidor de correo no está configurado" };
    try {
        const { asunto, text, html } = construirCorreo({ cliente, reservas, url: process.env.PUBLIC_URL || "http://localhost:3000" });
        await t.sendMail({
            from: process.env.MAIL_FROM || process.env.SMTP_USER || "RentDrive <no-reply@rentdrive.local>",
            to: cliente.correo, subject: asunto, text, html
        });
        return { enviado: true };
    } catch (error) {
        console.error("Error al enviar el correo de confirmación:", error.message);
        return { enviado: false, motivo: "No se pudo enviar el correo" };
    }
};

module.exports = { enviarConfirmacion, construirCorreo, setTransport };
