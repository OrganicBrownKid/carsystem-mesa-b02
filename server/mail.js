// Agente de correo. MAIL_MODE=log: solo registra. MAIL_MODE=smtp: Gmail con contrasena de aplicacion.
// Todo correo queda en la tabla `correos` (evidencia). Un fallo de envio nunca rompe el flujo de cotizacion.
const cfg = require('./config');
const { ahora } = require('./util');

let transporte;
function obtenerTransporte() {
  if (!transporte) {
    const nodemailer = require('nodemailer');
    transporte = nodemailer.createTransport({
      host: 'smtp.gmail.com', port: 465, secure: true,
      auth: { user: cfg.mail.user, pass: cfg.mail.pass },
      connectionTimeout: 8000, socketTimeout: 10000,
    });
  }
  return transporte;
}

// sensible=true (p. ej. codigos OTP): el contenido se envia pero NO se guarda en la tabla `correos`.
async function enviar(db, { cotizacionId = null, para, asunto, cuerpo, sensible = false }) {
  const modo = cfg.mail.mode;
  let estado = 'registrado'; let error = null;
  if (modo === 'smtp') {
    try {
      if (!cfg.mail.user || !cfg.mail.pass) throw new Error('GMAIL_USER / GMAIL_APP_PASSWORD sin configurar');
      await obtenerTransporte().sendMail({ from: `"${cfg.mail.fromName}" <${cfg.mail.user}>`, to: para, subject: asunto, text: cuerpo });
      estado = 'enviado';
    } catch (e) { estado = 'error'; error = String(e.message || e).slice(0, 300); }
  }
  await db.run(
    'INSERT INTO correos (cotizacion_id, destinatario, asunto, cuerpo, modo, estado, error, creado_en) VALUES (?,?,?,?,?,?,?,?)',
    [cotizacionId, para, asunto, sensible ? '[contenido omitido: dato sensible]' : cuerpo, modo, estado, error, ahora()],
  );
  return { estado, error };
}
module.exports = { enviar };
