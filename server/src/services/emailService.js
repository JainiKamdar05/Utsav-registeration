
import nodemailer from 'nodemailer';

let transporter;

function getTransporter() {
  if (
    !process.env.SMTP_HOST ||
    !process.env.SMTP_USER ||
    !process.env.SMTP_PASS
  ) {
    throw new Error('Email service is not configured.');
  }

  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 2525),
      secure: String(process.env.SMTP_SECURE).toLowerCase() === 'true',
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS
      },
      connectionTimeout: 8000,
      greetingTimeout: 8000,
      socketTimeout: 12000,
      pool: !process.env.VERCEL,
      maxConnections: 3,
      maxMessages: 50
    });
  }

  return transporter;
}

export async function sendConfirmation(registration, qrBuffer) {
  if (!Buffer.isBuffer(qrBuffer) || !qrBuffer.length) {
    throw new Error('QR code image is missing.');
  }

  const mailer = getTransporter();

  const safeName = escapeHtml(registration.fullName);
  const safeId = escapeHtml(registration.registrationId);

  return mailer.sendMail({
    from: process.env.EMAIL_FROM || 'UTSAV Registrations <hello@utsav.example>',
    to: registration.email,
    subject: 'Your UTSAV 2027 registration is confirmed!',

    text: `Hello ${registration.fullName},

Your UTSAV 2027 registration is confirmed.
Registration ID: ${registration.registrationId}

Your QR pass is included in this email.

See you at UTSAV!
The UTSAV Team`,

    html: `
      <div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#302038">

        <div style="background:#39233e;padding:30px;color:#fff4df">
          <p style="letter-spacing:3px;color:#f0aa63">UTSAV 2027</p>
          <h1 style="font-family:Georgia,serif;font-weight:normal">
            You're on the list!
          </h1>
          <p>Festival of Cultures · 18–19 February 2027 · Mumbai</p>
        </div>

        <div style="padding:28px;background:#fffaf2">

          <p>Hello ${safeName},</p>

          <p>
            Your registration is confirmed. We're excited to celebrate with you!
          </p>

          <p>
            <strong>Registration ID:</strong> ${safeId}
          </p>

          <h2 style="font-family:Georgia,serif">
            Your QR Entry Pass
          </h2>

          <p>
            Your personal QR pass is displayed below.
            Please keep this email and show the QR code to the event team.
          </p>

          <div style="text-align:center;background:#ffffff;padding:20px;border:1px solid #eadfce;border-radius:12px">

            <img
              src="cid:utsav-qr"
              alt="UTSAV 2027 Entry QR Code"
              width="250"
              height="250"
              style="display:block;width:250px;height:250px;max-width:100%;margin:0 auto"
            />

            <p style="font-size:13px;color:#777">
              ${safeId}
            </p>

          </div>

          <p>
            Please have this QR code ready when you arrive.
          </p>

          <p>
            See you at UTSAV!<br/>
            <strong>The UTSAV Team</strong>
          </p>

        </div>
      </div>
    `,

    attachments: [
      {
        filename: `${registration.registrationId}-QR.png`,
        content: qrBuffer,
        contentType: 'image/png',
        cid: 'utsav-qr',
        contentDisposition: 'inline'
      }
    ]
  });
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[char]);
}
