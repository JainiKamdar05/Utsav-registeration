import mongoose from 'mongoose';

const registrationSchema = new mongoose.Schema({
  registrationId: { type: String, required: true, unique: true, index: true },
  requestKey: { type: String, required: true, unique: true, index: true },
  fullName: { type: String, required: true, trim: true, maxlength: 80 },
  email: { type: String, required: true, lowercase: true, trim: true, maxlength: 254, index: true },
  countryCode: { type: String, required: true, default: '+91', enum: ['+91', '+1', '+44', '+971', '+65', '+61'] },
  mobile: { type: String, required: true, trim: true, index: true },
  organisation: { type: String, default: '', trim: true, maxlength: 120 },
  qrToken: { type: String, required: true, unique: true, select: false },
  qrImageUrl: { type: String, default: null },
  qrPublicId: { type: String, default: null },
  qrStatus: { type: String, enum: ['pending', 'generated', 'failed'], default: 'pending' },
  emailStatus: { type: String, enum: ['pending', 'sent', 'failed'], default: 'pending' },
  emailAttempts: { type: Number, default: 0 },
  emailLastError: { type: String, default: null },
  registeredAt: { type: Date, default: Date.now }
}, { timestamps: true });

// Duplicate policy for this prototype: both email and mobile are unique.
registrationSchema.index({ email: 1 }, { unique: true });
registrationSchema.index({ countryCode: 1, mobile: 1 }, { unique: true });
registrationSchema.index({ emailStatus: 1, qrStatus: 1 });

export default mongoose.model('Registration', registrationSchema);
