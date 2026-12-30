
import crypto from 'node:crypto';
import Registration from '../models/Registration.js';
import Attendance from '../models/Attendance.js';
import { normalizeMobile } from '../utils/mobile.js';
import { createQr } from '../services/qrService.js';
import { sendConfirmation } from '../services/emailService.js';
import {
  createAdminSession,
  adminCookieOptions,
  clearAdminCookie
} from '../middleware/adminAuth.js';

function equalSecret(a, b) {
  const x = Buffer.from(String(a || ''));
  const y = Buffer.from(String(b || ''));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

export async function adminLogin(req, res) {
  const { username, password } = req.body || {};

  if (
    !process.env.ADMIN_USERNAME ||
    !process.env.ADMIN_PASSWORD ||
    !process.env.ADMIN_SESSION_SECRET
  ) {
    return res.status(503).json({
      message: 'Admin login is not configured.'
    });
  }

  if (
    !equalSecret(String(username || '').trim(), String(process.env.ADMIN_USERNAME).trim()) ||
    !equalSecret(password, process.env.ADMIN_PASSWORD)
  ) {
    return res.status(401).json({ message: 'Incorrect username or password.' });
  }

  const token = createAdminSession(process.env.ADMIN_USERNAME);

  res.cookie('utsav_admin_session', token, adminCookieOptions());

  res.json({ message: 'Login successful.' });
}

export function adminLogout(_req, res) {
  clearAdminCookie(res);
  res.json({ message: 'Logged out successfully.' });
}

export function adminMe(req, res) {
  res.json({ authenticated: true, username: req.admin.username });
}

export async function getDashboardStats(req, res, next) {
  try {
    const [
      total,
      qrGenerated,
      qrFailed,
      emailSent,
      emailFailed,
      attendanceTotal,
      recent
    ] = await Promise.all([
      Registration.countDocuments(),
      Registration.countDocuments({ qrStatus: 'generated' }),
      Registration.countDocuments({ qrStatus: 'failed' }),
      Registration.countDocuments({ emailStatus: 'sent' }),
      Registration.countDocuments({ emailStatus: 'failed' }),
      Attendance.countDocuments(),
      Registration.find()
        .select('-qrToken -requestKey')
        .sort({ registeredAt: -1 })
        .limit(8)
        .lean()
    ]);

    res.json({
      stats: {
        total,
        qrGenerated,
        qrFailed,
        emailSent,
        emailFailed,
        attendanceTotal
      },
      recent
    });
  } catch (error) {
    next(error);
  }
}

function qrTokenFromScan(value) {
  if (typeof value !== 'string' || value.length > 2048) return null;
  const scannedValue = value.trim();
  if (/^[a-f\d]{64}$/i.test(scannedValue)) return scannedValue;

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

export async function markAttendance(req, res, next) {
  try {
    const qrData = typeof req.body?.qrData === 'string' ? req.body.qrData.trim() : '';
    const registrationId = typeof req.body?.registrationId === 'string'
      ? req.body.registrationId.trim().toUpperCase()
      : '';

    if (Boolean(qrData) === Boolean(registrationId)) {
      return res.status(400).json({
        message: 'Provide either an attendee QR pass or a registration ID.'
      });
    }

    let registration;
    if (registrationId) {
      if (!/^UTSAV-27-\d{6,}$/.test(registrationId)) {
        return res.status(400).json({ message: 'Enter a valid UTSAV registration ID.' });
      }
      registration = await Registration.findOne({ registrationId })
        .select('registrationId fullName email mobile organisation qrStatus');
    } else {
      const qrToken = qrTokenFromScan(qrData);
      if (!qrToken) {
        return res.status(400).json({ message: 'Scan a valid UTSAV attendee QR pass.' });
      }
      registration = await Registration.findOne({ qrToken })
        .select('+qrToken registrationId fullName email mobile organisation qrStatus');
    }

    if (!registration) {
      return res.status(404).json({ message: 'No registration was found for these attendee details.' });
    }
    if (qrData && registration.qrStatus !== 'generated') {
      return res.status(404).json({ message: 'No valid registration was found for this QR pass.' });
    }

    let attendance;
    try {
      attendance = await Attendance.create({
        registration: registration._id,
        registrationId: registration.registrationId,
        scannedBy: req.admin.username
      });
    } catch (error) {
      if (error?.code !== 11000) throw error;
      const existing = await Attendance.findOne({
        registration: registration._id
      }).lean();
      if (!existing) throw error;

      return res.status(409).json({
        message: `Attendance was already marked at ${existing.markedAt.toISOString()} by ${existing.scannedBy}.`,
        attendance: existing
      });
    }

    res.status(201).json({
      message: 'Attendance marked successfully.',
      attendance: {
        ...attendance.toObject(),
        registration: {
          registrationId: registration.registrationId,
          fullName: registration.fullName,
          email: registration.email,
          mobile: registration.mobile,
          organisation: registration.organisation
        }
      }
    });
  } catch (error) {
    next(error);
  }
}

export async function listAttendance(req, res, next) {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
    const search = String(req.query.search || '').trim();
    const filter = {};

    if (search) {
      const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(escaped, 'i');
      const matchingRegistrations = await Registration.find({
        $or: [
          { fullName: regex },
          { email: regex },
          { mobile: regex },
          { registrationId: regex },
          { organisation: regex }
        ]
      }).select('_id').lean();
      filter.registration = { $in: matchingRegistrations.map(record => record._id) };
    }

    const [attendance, total] = await Promise.all([
      Attendance.find(filter)
        .populate('registration', 'registrationId fullName email mobile organisation')
        .sort({ markedAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Attendance.countDocuments(filter)
    ]);

    res.json({
      attendance,
      pagination: { page, limit, total, pages: Math.ceil(total / limit) }
    });
  } catch (error) {
    next(error);
  }
}

export async function listRegistrations(req, res, next) {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
    const search = String(req.query.search || '').trim();
    const emailStatus = String(req.query.emailStatus || '');
    const qrStatus = String(req.query.qrStatus || '');

    const filter = {};

    if (search) {
      const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(escaped, 'i');

      filter.$or = [
        { fullName: regex },
        { email: regex },
        { mobile: regex },
        { registrationId: regex },
        { organisation: regex }
      ];
    }

    if (['pending', 'sent', 'failed'].includes(emailStatus)) {
      filter.emailStatus = emailStatus;
    }

    if (['pending', 'generated', 'failed'].includes(qrStatus)) {
      filter.qrStatus = qrStatus;
    }

    const [registrations, total] = await Promise.all([
      Registration.find(filter)
        .select('-qrToken -requestKey')
        .sort({ registeredAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Registration.countDocuments(filter)
    ]);

    res.json({
      registrations,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit)
      }
    });
  } catch (error) {
    next(error);
  }
}

export async function updateRegistration(req, res, next) {
  try {
    const { registrationId } = req.params;
    const { fullName, email, countryCode = '+91', mobile, organisation = '' } = req.body || {};

    // Validate required fields
    if (
      typeof fullName !== 'string' ||
      typeof email !== 'string' ||
      typeof mobile !== 'string' ||
      typeof countryCode !== 'string' ||
      typeof organisation !== 'string'
    ) {
      return res.status(400).json({
        message: 'Please provide valid registration details.'
      });
    }

    const cleanName = fullName.trim();
    const cleanEmail = email.trim().toLowerCase();
    const cleanMobile = normalizeMobile(mobile, countryCode);
    const cleanOrganisation = organisation.trim();

    if (!cleanName || !cleanEmail || !cleanMobile) {
      return res.status(400).json({
        message: 'Name and email are required, and the mobile number must be valid for the selected region.'
      });
    }

    if (cleanName.length > 80 || cleanEmail.length > 254 ||
        cleanOrganisation.length > 120) {
      return res.status(400).json({
        message: 'One or more fields exceed the allowed length.'
      });
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return res.status(400).json({
        message: 'Please enter a valid email address.'
      });
    }

    if (!['+91', '+1', '+44', '+971', '+65', '+61'].includes(countryCode)) {
      return res.status(400).json({
        message: 'Please select a valid region code.'
      });
    }

    // Find the registration and retrieve its QR token
    const record = await Registration.findOne({ registrationId })
      .select('+qrToken');

    if (!record) {
      return res.status(404).json({
        message: 'Registration not found.'
      });
    }

    // Check whether the email address has changed
    const emailChanged = record.email !== cleanEmail;

    // Check whether another registration already uses this email
    const existingEmail = await Registration.findOne({
      email: cleanEmail,
      _id: { $ne: record._id }
    });

    if (existingEmail) {
      return res.status(409).json({
        message: 'This email address is already registered.'
      });
    }

    // Check whether another registration already uses this mobile number
    const existingMobile = await Registration.findOne({
      countryCode,
      mobile: cleanMobile,
      _id: { $ne: record._id }
    });

    if (existingMobile) {
      return res.status(409).json({
        message: 'This mobile number is already registered.'
      });
    }

    // Update registration details
    record.fullName = cleanName;
    record.email = cleanEmail;
    record.countryCode = countryCode;
    record.mobile = cleanMobile;
    record.organisation = cleanOrganisation;

    // Mark email as pending only when the email address changes
    if (emailChanged) {
      record.emailStatus = 'pending';
      record.emailLastError = null;
    }

    try {
      await record.save();
    } catch (saveError) {
      if (saveError?.code === 11000) {
        return res.status(409).json({
          message: 'This email address or mobile number is already registered.'
        });
      }
      throw saveError;
    }

    let emailResult = null;

    // Automatically send confirmation email to the new address
    if (emailChanged) {
      try {
        await sendRecordEmail(record);

        emailResult = {
          status: 'sent',
          message: 'Confirmation email sent to the updated email address.'
        };

      } catch (emailError) {
        console.error(
          `Confirmation email failed for ${record.registrationId}:`,
          emailError.message
        );

        record.emailStatus = 'failed';
        record.emailAttempts += 1;
        record.emailLastError = String(
          emailError.message || 'Email sending failed'
        ).slice(0, 500);

        await record.save();

        emailResult = {
          status: 'failed',
          message: 'Registration updated, but the confirmation email could not be sent.'
        };
      }
    }

    return res.json({
      message: 'Registration updated successfully.',

      registration: {
        registrationId: record.registrationId,
        fullName: record.fullName,
        email: record.email,
        countryCode: record.countryCode,
        mobile: record.mobile,
        organisation: record.organisation,
        emailStatus: record.emailStatus,
        qrStatus: record.qrStatus
      },

      email: emailResult
    });

  } catch (error) {
    next(error);
  }
}

async function sendRecordEmail(record) {
  const qr = await createQr(record.registrationId, record.qrToken);

  record.qrImageUrl = qr.imageUrl;
  record.qrPublicId = qr.publicId;
  record.qrStatus = 'generated';

  await sendConfirmation(record, qr.buffer);

  record.emailStatus = 'sent';
  record.emailAttempts += 1;
  record.emailLastError = null;

  await record.save();
}

export async function resendRegistrationEmail(req, res, next) {
  try {
    const record = await Registration.findOne({
      registrationId: req.params.registrationId
    }).select('+qrToken');

    if (!record) {
      return res.status(404).json({ message: 'Registration not found.' });
    }

    try {
      await sendRecordEmail(record);
      res.json({ message: `Confirmation email sent to ${record.email}.` });
    } catch (error) {
      record.emailStatus = 'failed';
      record.emailAttempts += 1;
      record.emailLastError = String(error.message || 'Email failed').slice(0, 500);
      await record.save();

      res.status(502).json({
        message: 'Email could not be sent. Please try again.',
        emailStatus: 'failed'
      });
    }
  } catch (error) {
    next(error);
  }
}

export async function getRegistrationQr(req, res, next) {
  try {
    const record = await Registration.findOne({
      registrationId: req.params.registrationId
    }).select('+qrToken');

    if (!record) {
      return res.status(404).json({ message: 'Registration not found.' });
    }

    const qr = await createQr(record.registrationId, record.qrToken);

    record.qrImageUrl = qr.imageUrl;
    record.qrPublicId = qr.publicId;
    record.qrStatus = 'generated';
    await record.save();

    res.set('Content-Type', 'image/png');
    res.set('Cache-Control', 'private, no-store');
    res.send(qr.buffer);
  } catch (error) {
    next(error);
  }
}

export async function retryFailedEmails(req, res, next) {
  try {
    const records = await Registration.find({
      $or: [
        { emailStatus: 'failed' },
        { qrStatus: 'failed' }
      ]
    }).select('+qrToken').limit(25);

    const results = [];

    for (const record of records) {
      try {
        await sendRecordEmail(record);
        results.push({
          registrationId: record.registrationId,
          status: 'sent'
        });
      } catch (error) {
        record.emailStatus = 'failed';
        record.emailAttempts += 1;
        record.emailLastError = String(error.message || 'Retry failed').slice(0, 500);
        await record.save();

        results.push({
          registrationId: record.registrationId,
          status: 'failed'
        });
      }
    }

    res.json({ processed: results.length, results });
  } catch (error) {
    next(error);
  }
}

export async function exportRegistrations(req, res, next) {
  try {
    const records = await Registration.find()
      .select('-qrToken -requestKey')
      .sort({ registeredAt: -1 })
      .limit(10000)
      .lean();

    const columns = [
      'registrationId',
      'fullName',
      'email',
      'countryCode',
      'mobile',
      'organisation',
      'qrStatus',
      'emailStatus',
      'emailAttempts',
      'registeredAt'
    ];

    const cell = value =>
      `"${String(value ?? '').replace(/"/g, '""')}"`;

    const csv = [
      columns.join(','),
      ...records.map(record =>
        columns.map(key => cell(record[key])).join(',')
      )
    ].join('\r\n');

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="utsav-registrations.csv"');
    res.send('\uFEFF' + csv);
  } catch (error) {
    next(error);
  }
}
