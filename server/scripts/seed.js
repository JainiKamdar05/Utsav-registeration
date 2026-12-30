import 'dotenv/config';
import mongoose from 'mongoose';
import Registration from '../src/models/Registration.js';
import { nextRegistrationId, createToken } from '../src/utils/registrationId.js';

const samples = [
  ['Aarav Mehta','aarav.demo@example.com','9000000001','Demo Design Studio'],
  ['Ananya Iyer','ananya.demo@example.com','9000000002',''],
  ['Kabir Shah','kabir.demo@example.com','9000000003','Northstar Labs'],
  ['Diya Nair','diya.demo@example.com','9000000004',''],
  ['Reyansh Patel','reyansh.demo@example.com','9000000005','Patel Creative'],
  ['Meera Kulkarni','meera.demo@example.com','9000000006',''],
  ['Vivaan Rao','vivaan.demo@example.com','9000000007','Blue Kite Media'],
  ['Sara Khan','sara.demo@example.com','9000000008',''],
  ['Arjun Desai','arjun.demo@example.com','9000000009','Desai & Co.'],
  ['Ishita Bose','ishita.demo@example.com','9000000010',''],
];

try {
  await mongoose.connect(process.env.MONGODB_URI);
  for (const [fullName, email, mobile, organisation] of samples) {
    const exists = await Registration.findOne({ email });
    if (exists) { console.log(`Skipped existing sample: ${email}`); continue; }
    const registrationId = await nextRegistrationId();
    await Registration.create({ registrationId, requestKey: `seed-${email}`, fullName, email, mobile, organisation, qrToken: createToken(), qrStatus: 'pending', emailStatus: 'pending' });
    console.log(`Created ${registrationId}: ${email}`);
  }
  console.log('10 sample records seeded. These are dummy database records; no emails or QR images were generated.');
} catch (error) { console.error(error); process.exitCode = 1; }
finally { await mongoose.disconnect(); }
