import Registration from '../models/Registration.js';
import { nextRegistrationId, createToken } from '../utils/registrationId.js';
import { createQr } from '../services/qrService.js';
import { sendConfirmation } from '../services/emailService.js';

export async function createRegistration(req, res, next) {
  let registration;
  try {
    const { fullName, email, countryCode, mobile, organisation } = req.validatedBody;
    const mobileFilters = countryCode === '+91'
      ? [{ countryCode, mobile }, { countryCode: { $exists: false }, mobile }]
      : [{ countryCode, mobile }];
    const existing = await Registration.findOne({ $or: [{ email }, ...mobileFilters] }).lean();
    if (existing) {
      const field = existing.email === email ? 'email address' : 'mobile number';
      return res.status(409).json({ message: `This ${field} is already registered.`, code: 'DUPLICATE_REGISTRATION' });
    }

    const registrationId = await nextRegistrationId();
    const qrToken = createToken();
    const requestKey = req.get('Idempotency-Key') || `${email}:${countryCode}:${mobile}`;
    try {
      registration = await Registration.create({ registrationId, requestKey, fullName, email, countryCode, mobile, organisation, qrToken });
    } catch (error) {
      if (error?.code === 11000) {
        const duplicate = await Registration.findOne({ $or: [{ email }, ...mobileFilters, { requestKey }] }).lean();
        if (duplicate) return res.status(409).json({ message: 'This registration has already been submitted. If you have registered, check your email.', code: 'DUPLICATE_REGISTRATION' });
      }
      throw error;
    }

    let qr;
    try {
      qr = await createQr(registration.registrationId, qrToken);
      registration.qrImageUrl = qr.imageUrl;
      registration.qrPublicId = qr.publicId;
      registration.qrStatus = 'generated';
      await registration.save();
    } catch (error) {
      registration.qrStatus = 'failed';
      await registration.save();
      return res.status(202).json({ message: 'Your registration has been saved, but QR generation is temporarily unavailable. Please contact the event team with your registration ID.', registration: publicRegistration(registration), emailStatus: 'not_sent' });
    }

    try {
      await sendConfirmation(registration, qr.buffer);
      registration.emailStatus = 'sent';
      registration.emailAttempts += 1;
      registration.emailLastError = null;
      await registration.save();
      return res.status(201).json({ message: 'Registration successful! Your QR pass has been sent to your email.', registration: publicRegistration(registration) });
    } catch (error) {
      registration.emailStatus = 'failed';
      registration.emailAttempts += 1;
      registration.emailLastError = String(error.message || 'Email delivery failed').slice(0, 500);
      await registration.save();
      return res.status(201).json({ message: 'Your registration is confirmed, but the email could not be delivered right now. Your registration ID has been saved; the event team can retry the email.', registration: publicRegistration(registration), emailStatus: 'failed' });
    }
  } catch (error) { next(error); }
}

export async function getRegistration(req, res, next) {
  try {
    const registration = await Registration.findOne({ registrationId: req.params.registrationId }).select('-qrToken -requestKey -emailLastError -__v').lean();
    if (!registration) return res.status(404).json({ message: 'Registration not found.' });
    res.json({ registration: publicRegistration(registration) });
  } catch (error) { next(error); }
}

export async function verifyRegistration(req, res, next) {
  try {
    const registration = await Registration.findOne({ qrToken: req.params.token }).select('registrationId fullName qrStatus').lean();
    if (!registration || registration.qrStatus !== 'generated') return res.status(404).type('html').send('<h2>Invalid or unavailable UTSAV pass</h2>');
    res.type('html').send(`<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>UTSAV pass</title></head><body style="font-family:Arial;background:#39233e;color:#fff4df;display:grid;place-items:center;min-height:90vh"><main style="background:#fffaf2;color:#39233e;padding:36px;border-radius:12px;max-width:420px"><p style="color:#c96b50;letter-spacing:3px">UTSAV 2027</p><h1>Registration found</h1><p><b>${escapeHtml(registration.fullName)}</b></p><p>${escapeHtml(registration.registrationId)}</p><p style="color:#47764b">Valid registration record</p><small>This page confirms that the registration exists. It is not a check-in or attendance record.</small></main></body></html>`);
  } catch (error) { next(error); }
}

function publicRegistration(record) {
  return { registrationId: record.registrationId, fullName: record.fullName, email: record.email, registeredAt: record.registeredAt, qrImageUrl: record.qrImageUrl || null, qrStatus: record.qrStatus, emailStatus: record.emailStatus };
}
function escapeHtml(value) { return String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]); }
