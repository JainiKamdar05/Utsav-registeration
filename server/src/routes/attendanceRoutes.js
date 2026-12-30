import { Router } from 'express';
import Registration from '../models/Registration.js';
import Attendance from '../models/Attendance.js';
import { lookupAttendance, recordAttendance } from '../services/attendanceService.js';

const router = Router();

router.get('/stats', async (_req, res, next) => {
  try {
    const [registrationTotal, attendanceTotal] = await Promise.all([
      Registration.countDocuments(),
      Attendance.countDocuments()
    ]);

    res.set('Cache-Control', 'no-store');
    res.json({ registrationTotal, attendanceTotal });
  } catch (error) {
    next(error);
  }
});

router.post('/lookup', async (req, res, next) => {
  try {
    const result = await lookupAttendance({
      qrData: req.body?.qrData,
      registrationId: req.body?.registrationId
    });

    res.set('Cache-Control', 'no-store');
    res.status(result.status).json(result.body);
  } catch (error) {
    next(error);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const result = await recordAttendance({
      qrData: req.body?.qrData,
      registrationId: req.body?.registrationId,
      scannedBy: req.body?.scannedBy
    });

    res.status(result.status).json(result.body);
  } catch (error) {
    next(error);
  }
});

export default router;
