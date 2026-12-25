import { hashPassword } from '../utils/password.js';
import { UserModel } from '../models/user.model.js';

/**
 * Bootstraps an administrator account ONLY when ADMIN_EMAIL and ADMIN_PASSWORD
 * (minimum 12 characters) are explicitly supplied via environment variables.
 * Never embeds hardcoded credentials in source control.
 */
export async function ensureAdminAccount() {
  if (UserModel.countAdmins() > 0) return;

  const email = String(process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const password = String(process.env.ADMIN_PASSWORD || '');
  const name = String(process.env.ADMIN_NAME || 'Administrator').trim();

  if (!email || password.length < 12) return;
  if (UserModel.existsByEmail(email)) return;

  const passwordHash = await hashPassword(password);
  UserModel.create({ email, passwordHash, name, role: 'admin' });
}
