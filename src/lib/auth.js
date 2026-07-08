import { cookies } from 'next/headers';
import crypto from 'crypto';

const COOKIE = 'lucev_admin';

function expected() {
  return crypto
    .createHmac('sha256', process.env.ADMIN_PASSWORD || 'degistir-beni')
    .update('lucev-admin-session')
    .digest('hex');
}

export async function isAdmin() {
  const jar = await cookies();
  return jar.get(COOKIE)?.value === expected();
}

export async function login(password) {
  if (password !== (process.env.ADMIN_PASSWORD || 'degistir-beni')) return false;
  const jar = await cookies();
  jar.set(COOKIE, expected(), { httpOnly: true, sameSite: 'lax', maxAge: 60 * 60 * 12, path: '/' });
  return true;
}

export async function logout() {
  const jar = await cookies();
  jar.delete(COOKIE);
}
