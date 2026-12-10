const { SendEmailCommand } = require("@aws-sdk/client-ses");
const { sesClient } = require("../config/ses");

/**
 * Envia un correo por Amazon SES.
 */
const sendEmail = async ({ to, subject, html, text }) => {
    // En entorno de pruebas automatizadas (Jest), evitamos llamadas reales a AWS
    if (process.env.NODE_ENV === "test") {
        return { messageId: "test-mode-skipped", to, subject };
    }

    const fromEmail = process.env.AWS_SES_FROM_EMAIL;
    if (!fromEmail || !process.env.AWS_ACCESS_KEY_ID || !process.env.AWS_SECRET_ACCESS_KEY) {
        throw new Error(
            "Falta configurar AWS_SES_FROM_EMAIL o credenciales AWS en el archivo .env"
        );
    }

    const command = new SendEmailCommand({
        Source: `EventHub <${fromEmail}>`,
        Destination: {
            ToAddresses: Array.isArray(to) ? to : [to],
        },
        Message: {
            Subject: {
                Data: subject,
                Charset: "UTF-8",
            },
            Body: {
                Html: {
                    Data: html,
                    Charset: "UTF-8",
                },
                ...(text && {
                    Text: {
                        Data: text,
                        Charset: "UTF-8",
                    },
                }),
            },
        },
    });

    const response = await sesClient.send(command);
    return { messageId: response.MessageId };
};

/**
 * Envía el enlace de verificación de correo electrónico (RF-01)
 */
const sendVerificationEmail = async (user, rawToken) => {
    const clientUrl = (process.env.CLIENT_URL || "http://localhost:3000").replace(/\/$/, "");
    const verifyUrl = `${clientUrl}/auth/verify-email?token=${rawToken}`;

    const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e5e7eb; border-radius: 8px;">
      <h2 style="color: #1f2937;">¡Bienvenido a EventHub, ${user.name}!</h2>
      <p style="color: #4b5563;">Gracias por registrarte. Para activar tu cuenta, por favor verifica tu correo electrónico haciendo clic en el siguiente botón:</p>
      <div style="text-align: center; margin: 28px 0;">
        <a href="${verifyUrl}" style="background-color: #2563eb; color: #ffffff; padding: 12px 24px; text-decoration: none; border-radius: 6px; font-weight: bold;">
          Verificar correo electrónico
        </a>
      </div>
      <p style="color: #6b7280; font-size: 13px;">Este enlace expirará en 24 horas. Si no creaste esta cuenta, puedes ignorar este mensaje.</p>
    </div>
  `;

    return await sendEmail({
        to: user.email,
        subject: "Verifica tu correo electrónico - EventHub",
        html,
        text: `Hola ${user.name}, verifica tu cuenta en EventHub entrando a: ${verifyUrl}`,
    });
};

/**
 * Envía el enlace de recuperación de contraseña de un solo uso (RF-02)
 */
const sendPasswordResetEmail = async (user, rawToken) => {
    const clientUrl = (process.env.CLIENT_URL || "http://localhost:3000").replace(/\/$/, "");
    const resetUrl = `${clientUrl}/auth/reset-password?token=${rawToken}`;

    const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e5e7eb; border-radius: 8px;">
      <h2 style="color: #1f2937;">Restablecer contraseña - EventHub</h2>
      <p style="color: #4b5563;">Hola ${user.name}, recibimos una solicitud para cambiar tu contraseña.</p>
      <p style="color: #4b5563;">Haz clic en el siguiente botón para crear una nueva contraseña (este enlace es de <strong>un solo uso</strong> y expira en <strong>1 hora</strong>):</p>
      <div style="text-align: center; margin: 28px 0;">
        <a href="${resetUrl}" style="background-color: #dc2626; color: #ffffff; padding: 12px 24px; text-decoration: none; border-radius: 6px; font-weight: bold;">
          Restablecer contraseña
        </a>
      </div>
      <p style="color: #6b7280; font-size: 13px;">Si no solicitaste este cambio, ignora este correo y tu contraseña seguirá siendo la misma.</p>
    </div>
  `;

    return await sendEmail({
        to: user.email,
        subject: "Recuperación de contraseña - EventHub",
        html,
        text: `Hola ${user.name}, restablece tu contraseña aquí (expira en 1 hora): ${resetUrl}`,
    });
};

/**
 * Envía confirmación de reservación (RF-10)
 */
const sendBookingConfirmationEmail = async (user, event, ticketCode) => {
    const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e5e7eb; border-radius: 8px;">
      <h2 style="color: #059669;">¡Reservación confirmada!</h2>
      <p style="color: #4b5563;">Hola ${user.name}, tu espacio para el evento <strong>${event.title || event.name}</strong> ha sido confirmado.</p>
      <p style="color: #4b5563;">Código de entrada: <strong>${ticketCode}</strong></p>
    </div>
  `;

    return await sendEmail({
        to: user.email,
        subject: `Confirmación de reservación: ${event.title || event.name} - EventHub`,
        html,
        text: `Hola ${user.name}, tu reservación para ${event.title || event.name} fue confirmada. Código: ${ticketCode}`,
    });
};

/**
 * Envía confirmación de cancelación de reservación (RF-10)
 */
const sendBookingCancellationEmail = async (user, event) => {
    const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e5e7eb; border-radius: 8px;">
      <h2 style="color: #1f2937;">Reservación cancelada</h2>
      <p style="color: #4b5563;">Hola ${user.name}, te confirmamos la cancelación de tu reservación para <strong>${event.title || event.name}</strong>.</p>
    </div>
  `;

    return await sendEmail({
        to: user.email,
        subject: `Reservación cancelada: ${event.title || event.name} - EventHub`,
        html,
        text: `Hola ${user.name}, tu reservación para ${event.title || event.name} ha sido cancelada.`,
    });
};

/**
 * Avisa al asistente que el organizador canceló el evento (RF-10)
 */
const sendEventCancelledEmail = async (user, event) => {
    const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e5e7eb; border-radius: 8px;">
      <h2 style="color: #dc2626;">Evento cancelado</h2>
      <p style="color: #4b5563;">Hola ${user.name}, lamentamos informarte que el evento <strong>${event.title}</strong> fue cancelado por el organizador.</p>
      <p style="color: #4b5563;">Tu reservación y tus entradas fueron anuladas automáticamente.</p>
    </div>
  `;

    return await sendEmail({
        to: user.email,
        subject: `Evento cancelado: ${event.title} - EventHub`,
        html,
        text: `Hola ${user.name}, el evento ${event.title} fue cancelado. Tu reservación y entradas fueron anuladas.`,
    });
};

module.exports = {
    sendEmail,
    sendVerificationEmail,
    sendPasswordResetEmail,
    sendBookingConfirmationEmail,
    sendBookingCancellationEmail,
    sendEventCancelledEmail,
};