import { z } from 'zod';
import { normalizeMobile } from '../utils/mobile.js';

const schema = z.object({
  fullName: z.string().trim().min(2, 'Please enter your full name.').max(80),
  email: z.string().trim().email('Please enter a valid email address.').max(254).transform((v) => v.toLowerCase()),
  countryCode: z.enum(['+91', '+1', '+44', '+971', '+65', '+61'], {
    message: 'Please select a valid region code.'
  }).default('+91'),
  mobile: z.string().trim(),
  organisation: z.string().trim().max(120).optional().default('')
}).strict().superRefine((data, ctx) => {
  if (!normalizeMobile(data.mobile, data.countryCode)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['mobile'],
      message: 'Please enter a valid mobile number for the selected region.'
    });
  }
}).transform((data) => ({
  ...data,
  mobile: normalizeMobile(data.mobile, data.countryCode)
}));

export function validateRegistration(req, res, next) {
  const result = schema.safeParse(req.body);
  if (!result.success) return res.status(400).json({ message: result.error.issues[0].message, errors: result.error.issues.map((issue) => ({ field: issue.path[0], message: issue.message })) });
  req.validatedBody = result.data;
  next();
}
