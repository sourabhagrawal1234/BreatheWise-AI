import bcrypt from 'bcryptjs';
import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { User } from '../models/User.js';
import { UserProfile } from '../models/UserProfile.js';
import { recordAuditLog } from '../utils/auditLogger.js';

async function bootstrapAdmin() {
  const email = (process.env.ADMIN_BOOTSTRAP_EMAIL || '').trim().toLowerCase();
  const name = (process.env.ADMIN_BOOTSTRAP_NAME || 'BreatheWise Platform Admin').trim();
  const password = process.env.ADMIN_BOOTSTRAP_PASSWORD || '';

  if (!email || !password) {
    throw new Error(
      'Set ADMIN_BOOTSTRAP_EMAIL and ADMIN_BOOTSTRAP_PASSWORD in the environment before running bootstrapAdmin.'
    );
  }
  if (
    password.length < 12 ||
    !/[A-Z]/.test(password) ||
    !/[a-z]/.test(password) ||
    !/[0-9]/.test(password)
  ) {
    throw new Error(
      'ADMIN_BOOTSTRAP_PASSWORD must be at least 12 characters with uppercase, lowercase, and numeric characters.'
    );
  }

  const connected = await connectDatabase();
  if (!connected) {
    throw new Error('Could not connect to MongoDB. Verify MONGODB_URI.');
  }

  const existing = await User.findOne({ email });
  if (existing) {
    throw new Error('An account with ADMIN_BOOTSTRAP_EMAIL already exists. Aborting bootstrap without overwriting.');
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const admin = await User.create({
    name,
    email,
    passwordHash,
    role: 'admin',
    permissions: ['all'],
    status: 'active',
    emailVerified: true,
    acceptedTermsAt: new Date(),
  });

  await UserProfile.create({ userId: admin._id });

  await recordAuditLog({
    actor: admin,
    action: 'cli_admin_bootstrapped',
    resource: 'User',
    resourceId: admin._id,
    metadata: { email: admin.email },
  });

  console.log(`[Bootstrap] Admin account created successfully for ${admin.email} (id: ${admin._id})`);
}

bootstrapAdmin()
  .then(async () => {
    await disconnectDatabase();
    process.exit(0);
  })
  .catch(async (err) => {
    console.error('[Bootstrap] Failed:', err.message);
    await disconnectDatabase();
    process.exit(1);
  });
