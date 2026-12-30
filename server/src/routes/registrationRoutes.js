import { Router } from 'express';
import { createRegistration, getRegistration, verifyRegistration } from '../controllers/registrationController.js';
import { validateRegistration } from '../middleware/validateRegistration.js';

const router = Router();
router.post('/', validateRegistration, createRegistration);
router.get('/:registrationId', getRegistration);
router.get('/verify/:token', verifyRegistration);
export default router;
