import { z } from 'zod';

const schema = z.object({
  fullName: z.string().trim().min(2, 'Please enter your full name.').max(80),
  email: z.string().trim().email('Please enter a valid email address.').max(254).transform((v) => v.toLowerCase()),
  mobile: z.string().trim().regex(/^\+?[0-9\s()-]{8,16}$/, 'Please enter a valid mobile number (8–16 digits).').transform((v) => v.replace(/[\s()-]/g, '')),
  organisation: z.string().trim().max(120).optional().default('')
}).strict();

export function validateRegistration(req, res, next) {
  const result = schema.safeParse(req.body);
  if (!result.success) return res.status(400).json({ message: result.error.issues[0].message, errors: result.error.issues.map((issue) => ({ field: issue.path[0], message: issue.message })) });
  req.validatedBody = result.data;
  next();
}
