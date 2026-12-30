import crypto from 'node:crypto';
import mongoose from 'mongoose';

const counterSchema = new mongoose.Schema({ _id: String, sequence: { type: Number, default: 0 } }, { versionKey: false });
const Counter = mongoose.models.Counter || mongoose.model('Counter', counterSchema);

export async function nextRegistrationId() {
  const counter = await Counter.findOneAndUpdate(
    { _id: 'utsav-registration' },
    { $inc: { sequence: 1 } },
    { new: true, upsert: true, setDefaultsOnInsert: true }
  );
  return `UTSAV-27-${String(counter.sequence).padStart(6, '0')}`;
}
export const createToken = () => crypto.randomBytes(32).toString('hex');
export const createRequestKey = () => crypto.randomUUID();
