// Creates local test accounts rider1..rider5@mail.com (password 12345)
import 'dotenv/config';
import bcrypt from 'bcrypt';
import mongoose from 'mongoose';
import { User } from './models.js';

if (process.env.NODE_ENV === 'production') { console.error('Test accounts are not allowed in production.'); process.exit(1); }
await mongoose.connect(process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/ridesync');
const passwordHash = await bcrypt.hash('12345', 12);
for (let i = 1; i <= 5; i++) {
  await User.updateOne({ email: `rider${i}@mail.com` }, { name: `Rider ${i}`, passwordHash }, { upsert: true, runValidators: true });
  console.log(`rider${i}@mail.com ready`);
}
await mongoose.disconnect();
