import mongoose from 'mongoose';

const attendanceSchema = new mongoose.Schema({
  registration: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Registration',
    required: true,
    unique: true,
    index: true
  },
  registrationId: { type: String, required: true, unique: true },
  scannedBy: { type: String, required: true, trim: true },
  markedAt: { type: Date, default: Date.now, required: true }
});

export default mongoose.model('Attendance', attendanceSchema);
