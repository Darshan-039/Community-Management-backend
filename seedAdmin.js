require('dotenv').config();
const mongoose = require('mongoose');
const User     = require('./models/User');

const seed = async () => {
  await mongoose.connect(process.env.MONGODB_URI);
  console.log('✅ MongoDB connected');

  const email    = (process.env.ADMIN_EMAIL    || 'admin@community.com').toLowerCase().trim();
  const password = process.env.ADMIN_PASSWORD  || 'Admin@1234';
  const name     = process.env.ADMIN_NAME      || 'Administrator';

  let admin = await User.findOne({ email });

  if (admin) {
    admin.password = password;   // pre-save hook will hash it
    admin.role     = 'admin';
    admin.isActive = true;
    await admin.save();
    console.log(`🔄 Admin updated: ${email}`);
  } else {
    await User.create({ name, email, password, role: 'admin', isActive: true });
    console.log(`🎉 Admin created: ${email}`);
  }

  console.log(`🔑 Password: ${password}`);
  await mongoose.disconnect();
  process.exit(0);
};

seed().catch((err) => { console.error(err); process.exit(1); });
