
import { Router } from 'express';

import {
  adminLogin,
  adminLogout,
  adminMe,
  getDashboardStats,
  markAttendance,
  listAttendance,
  listRegistrations,
  updateRegistration,
  resendRegistrationEmail,
  retryFailedEmails,
  getRegistrationQr,
  exportRegistrations
} from '../controllers/adminController.js';

import { requireAdmin } from '../middleware/adminAuth.js';

const router = Router();

router.post('/login', adminLogin);
router.post('/logout', adminLogout);

router.get('/me', requireAdmin, adminMe);
router.get('/stats', requireAdmin, getDashboardStats);
router.get('/attendance', requireAdmin, listAttendance);
router.post('/attendance', requireAdmin, markAttendance);
router.get('/registrations/export.csv', requireAdmin, exportRegistrations);
router.get('/registrations', requireAdmin, listRegistrations);

router.get('/registrations/:registrationId/qr', requireAdmin, getRegistrationQr);
router.patch('/registrations/:registrationId', requireAdmin, updateRegistration);
router.post('/registrations/:registrationId/resend-email', requireAdmin, resendRegistrationEmail);

router.post('/retry-failed-emails', requireAdmin, retryFailedEmails);

export default router;
