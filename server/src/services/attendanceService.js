import Registration from '../models/Registration.js';
import Attendance from '../models/Attendance.js';

export function qrTokenFromScan(value) {
  if (typeof value !== 'string' || value.length > 2048) return null;
  const scannedValue = value.trim();
  if (/^[a-f\d]{64}$/i.test(scannedValue)) return scannedValue;

  const barePathMatch = scannedValue.match(
    /\/api\/registrations\/verify\/([a-f\d]{64})\/?(?:[?#].*)?$/i
  );
  if (barePathMatch) return barePathMatch[1];

  let scannedUrl;
  try {
    scannedUrl = new URL(scannedValue);
  } catch {
    return null;
  }

  if (!['http:', 'https:'].includes(scannedUrl.protocol)) return null;
  const match = scannedUrl.pathname.match(
    /\/api\/registrations\/verify\/([a-f\d]{64})\/?$/i
  );
  return match ? match[1] : null;
}

export function normalizeScannerName(value, fallback = 'mobile-encoder') {
  const cleaned = String(value || '')
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .trim()
    .slice(0, 60);
  return cleaned || fallback;
}

async function resolveRegistration({ qrData: rawQrData, registrationId: rawRegistrationId }) {
  const qrData = typeof rawQrData === 'string' ? rawQrData.trim() : '';
  const registrationId = typeof rawRegistrationId === 'string'
    ? rawRegistrationId.trim().toUpperCase()
    : '';

  if (Boolean(qrData) === Boolean(registrationId)) {
    return {
      error: {
        status: 400,
        body: {
          message: 'Provide either an attendee QR pass or a registration ID.'
        }
      }
    };
  }

  let registration;
  if (registrationId) {
    if (!/^UTSAV-27-\d{6,}$/.test(registrationId)) {
      return {
        error: {
          status: 400,
          body: { message: 'Enter a valid UTSAV registration ID (e.g. UTSAV-27-000001).' }
        }
      };
    }
    registration = await Registration.findOne({ registrationId })
      .select('registrationId fullName organisation qrStatus');
  } else {
    const qrToken = qrTokenFromScan(qrData);
    if (!qrToken) {
      return {
        error: {
          status: 400,
          body: { message: 'Scan a valid UTSAV attendee QR pass.' }
        }
      };
    }
    registration = await Registration.findOne({ qrToken })
      .select('+qrToken registrationId fullName organisation qrStatus');
  }

  if (!registration) {
    return {
      error: {
        status: 404,
        body: { message: 'No registration was found for these attendee details.' }
      }
    };
  }

  if (qrData && registration.qrStatus !== 'generated') {
    return {
      error: {
        status: 404,
        body: { message: 'No valid registration was found for this QR pass.' }
      }
    };
  }

  return { registration, qrData, registrationId };
}

export async function lookupAttendance({ qrData, registrationId }) {
  const resolved = await resolveRegistration({ qrData, registrationId });
  if (resolved.error) return resolved.error;

  const { registration } = resolved;
  const existing = await Attendance.findOne({
    registration: registration._id
  }).lean();

  return {
    status: 200,
    body: {
      registration: {
        registrationId: registration.registrationId,
        fullName: registration.fullName,
        organisation: registration.organisation || ''
      },
      alreadyCheckedIn: Boolean(existing),
      existingAttendance: existing
        ? {
            registrationId: existing.registrationId,
            markedAt: existing.markedAt,
            scannedBy: existing.scannedBy
          }
        : null
    }
  };
}

export async function recordAttendance({
  qrData: rawQrData,
  registrationId: rawRegistrationId,
  scannedBy
}) {
  const resolved = await resolveRegistration({
    qrData: rawQrData,
    registrationId: rawRegistrationId
  });
  if (resolved.error) return resolved.error;

  const { registration } = resolved;
  const operator = normalizeScannerName(scannedBy);

  let attendance;
  try {
    attendance = await Attendance.create({
      registration: registration._id,
      registrationId: registration.registrationId,
      scannedBy: operator
    });
  } catch (error) {
    if (error?.code !== 11000) throw error;
    const existing = await Attendance.findOne({
      registration: registration._id
    }).lean();
    if (!existing) throw error;

    return {
      status: 409,
      body: {
        message: `${registration.fullName} (${registration.registrationId}) was already checked in at ${new Date(existing.markedAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} by ${existing.scannedBy}.`,
        code: 'ALREADY_CHECKED_IN',
        attendance: {
          registrationId: existing.registrationId,
          markedAt: existing.markedAt,
          scannedBy: existing.scannedBy,
          registration: {
            registrationId: registration.registrationId,
            fullName: registration.fullName,
            organisation: registration.organisation || ''
          }
        }
      }
    };
  }

  return {
    status: 201,
    body: {
      message: `${registration.fullName} checked in successfully.`,
      attendance: {
        _id: attendance._id,
        registrationId: attendance.registrationId,
        markedAt: attendance.markedAt,
        scannedBy: attendance.scannedBy,
        registration: {
          registrationId: registration.registrationId,
          fullName: registration.fullName,
          organisation: registration.organisation || ''
        }
      }
    }
  };
}
