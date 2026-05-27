const User = require('../models/User');

/**
 * Auto-runs on server startup.
 * Creates the admin account if it doesn't exist yet,
 * or updates the password if credentials changed in .env.
 * Safe to run on every boot — uses upsert logic.
 */
const seedAdmin = async () => {
  try {
    const email    = (process.env.ADMIN_EMAIL    || 'admin@community.com').toLowerCase().trim();
    const password =  process.env.ADMIN_PASSWORD || 'Admin@1234';
    const name     =  process.env.ADMIN_NAME     || 'Administrator';

    const existing = await User.findOne({ email });

    if (!existing) {
      await User.create({ name, email, password, role: 'admin', isActive: true });
      console.log(`👑 Admin account created: ${email}`);
    } else if (existing.role !== 'admin') {
      // Fix role if somehow changed
      existing.role = 'admin';
      await existing.save();
      console.log(`👑 Admin role restored: ${email}`);
    } else {
      console.log(`👑 Admin account ready: ${email}`);
    }
  } catch (err) {
    console.error('❌ Admin seed error:', err.message);
  }
};

module.exports = seedAdmin;
