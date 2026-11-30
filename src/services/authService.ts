import { isSupabaseConfigured, supabaseClient } from '../lib/supabase';
import { AuthSession, StaffAccount, UserRole } from '../types/erp';

const STAFF_STORAGE_KEY = 'sewagriya_staff_accounts_v1';
const STORE_AUTH_CODE_KEY = 'sewagriya_store_auth_code_v1';
const OTP_CHALLENGE_KEY = 'sewagriya_pending_otp_v1';

const DEFAULT_STORE_AUTH_CODE = 'PRATAMA-MANADO';

export interface OtpDispatchResult {
  email: string;
  purpose: 'register' | 'reset';
  mode: 'supabase_email' | 'local_inbox';
  expiresAt: number;
  cooldownUntil: number;
  previewCode?: string;
  subject: string;
  bodyText: string;
}

interface StoredOtpChallenge {
  email: string;
  purpose: 'register' | 'reset';
  codeHash: string;
  expiresAt: number;
  cooldownUntil: number;
  mode: 'supabase_email' | 'local_inbox';
}

export async function hashSecret(value: string): Promise<string> {
  const normalized = value.trim();
  if (typeof globalThis !== 'undefined' && globalThis.crypto?.subtle) {
    const data = new TextEncoder().encode(normalized);
    const digest = await globalThis.crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Deterministic fallback for non-secure contexts
  let h = 2166136261;
  for (let i = 0; i < normalized.length; i += 1) {
    h ^= normalized.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `fnv-${(h >>> 0).toString(16)}`;
}

async function createSeedStaffAccounts(): Promise<StaffAccount[]> {
  const [kasirHash, pemilikHash] = await Promise.all([
    hashSecret('kasir123'),
    hashSecret('pemilik123'),
  ]);
  const now = new Date().toISOString();
  return [
    {
      id: 'staff-kasir-default',
      username: 'kasir',
      email: 'kasir@pratamaoutdoor.id',
      displayName: 'Kasir Toko',
      role: 'kasir',
      passwordHash: kasirHash,
      active: true,
      emailVerified: true,
      createdAt: now,
    },
    {
      id: 'staff-pemilik-default',
      username: 'pemilik',
      email: 'pemilik@pratamaoutdoor.id',
      displayName: 'Pemilik Toko',
      role: 'pemilik',
      passwordHash: pemilikHash,
      active: true,
      emailVerified: true,
      createdAt: now,
    },
  ];
}

export async function loadStaffAccounts(): Promise<StaffAccount[]> {
  try {
    const raw = localStorage.getItem(STAFF_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as StaffAccount[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    }
  } catch {
    // Ignore storage error
  }
  const seeded = await createSeedStaffAccounts();
  saveStaffAccounts(seeded);
  return seeded;
}

export function saveStaffAccounts(accounts: StaffAccount[]): void {
  try {
    localStorage.setItem(STAFF_STORAGE_KEY, JSON.stringify(accounts));
  } catch {
    // Ignore quota errors
  }
}

export function getStoreAuthCode(): string {
  try {
    return localStorage.getItem(STORE_AUTH_CODE_KEY) || DEFAULT_STORE_AUTH_CODE;
  } catch {
    return DEFAULT_STORE_AUTH_CODE;
  }
}

export function setStoreAuthCode(nextCode: string): string {
  const cleaned = nextCode.trim().toUpperCase() || DEFAULT_STORE_AUTH_CODE;
  try {
    localStorage.setItem(STORE_AUTH_CODE_KEY, cleaned);
  } catch {
    // Ignore
  }
  return cleaned;
}

export async function authenticateStaff(
  identifierInput: string,
  passwordInput: string
): Promise<{ ok: boolean; session?: AuthSession; error?: string }> {
  const identifier = identifierInput.trim().toLowerCase();
  if (!identifier || !passwordInput) {
    return { ok: false, error: 'Masukkan username/email dan kata sandi.' };
  }

  const accounts = await loadStaffAccounts();
  const matched = accounts.find(
    (acc) =>
      acc.username.toLowerCase() === identifier || acc.email.toLowerCase() === identifier
  );

  if (!matched) {
    return { ok: false, error: 'Akun tidak ditemukan. Periksa username/email atau daftar terlebih dahulu.' };
  }
  if (!matched.active) {
    return { ok: false, error: 'Akun ini sedang dinonaktifkan oleh Pemilik Toko.' };
  }

  const inputHash = await hashSecret(passwordInput);
  if (matched.passwordHash !== inputHash) {
    return { ok: false, error: 'Kata sandi salah.' };
  }

  return {
    ok: true,
    session: {
      username: matched.username,
      role: matched.role,
      displayName: matched.displayName,
      email: matched.email,
    },
  };
}

function generateSixDigitOtp(): string {
  if (typeof globalThis !== 'undefined' && globalThis.crypto?.getRandomValues) {
    const arr = new Uint32Array(1);
    globalThis.crypto.getRandomValues(arr);
    return String(100000 + (arr[0] % 900000));
  }
  return String(Math.floor(100000 + Math.random() * 900000));
}

export async function requestEmailOtp(params: {
  email: string;
  purpose: 'register' | 'reset';
  recipientName?: string;
}): Promise<{ ok: boolean; data?: OtpDispatchResult; error?: string }> {
  const email = params.email.trim().toLowerCase();
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(email)) {
    return { ok: false, error: 'Format alamat email tidak valid.' };
  }

  const accounts = await loadStaffAccounts();
  const existingByEmail = accounts.find((a) => a.email.toLowerCase() === email);

  if (params.purpose === 'register' && existingByEmail) {
    return { ok: false, error: 'Email tersebut sudah terdaftar di sistem toko.' };
  }
  if (params.purpose === 'reset' && !existingByEmail) {
    return { ok: false, error: 'Email belum terdaftar di sistem toko.' };
  }

  const now = Date.now();
  try {
    const prevRaw = sessionStorage.getItem(OTP_CHALLENGE_KEY);
    if (prevRaw) {
      const prev = JSON.parse(prevRaw) as StoredOtpChallenge;
      if (prev.email === email && prev.purpose === params.purpose && prev.cooldownUntil > now) {
        const waitSec = Math.ceil((prev.cooldownUntil - now) / 1000);
        return { ok: false, error: `Tunggu ${waitSec} detik sebelum mengirim ulang kode OTP.` };
      }
    }
  } catch {
    // Ignore
  }

  const expiresAt = now + 5 * 60 * 1000;
  const cooldownUntil = now + 45 * 1000;

  if (isSupabaseConfigured && supabaseClient) {
    try {
      const { error } = await supabaseClient.auth.signInWithOtp({
        email,
        options: { shouldCreateUser: params.purpose === 'register' },
      });
      if (!error) {
        const challenge: StoredOtpChallenge = {
          email,
          purpose: params.purpose,
          codeHash: '',
          expiresAt,
          cooldownUntil,
          mode: 'supabase_email',
        };
        sessionStorage.setItem(OTP_CHALLENGE_KEY, JSON.stringify(challenge));
        return {
          ok: true,
          data: {
            email,
            purpose: params.purpose,
            mode: 'supabase_email',
            expiresAt,
            cooldownUntil,
            subject: 'Kode Verifikasi OTP – SewaGriya ERP',
            bodyText: `Kode OTP 6 digit telah dikirimkan ke ${email} melalui layanan Supabase Auth.`,
          },
        };
      }
    } catch {
      // Fall through to local OTP inbox if Supabase email rate-limited or unconfigured
    }
  }

  const otpCode = generateSixDigitOtp();
  const codeHash = await hashSecret(`${email}:${params.purpose}:${otpCode}`);
  const challenge: StoredOtpChallenge = {
    email,
    purpose: params.purpose,
    codeHash,
    expiresAt,
    cooldownUntil,
    mode: 'local_inbox',
  };
  try {
    sessionStorage.setItem(OTP_CHALLENGE_KEY, JSON.stringify(challenge));
  } catch {
    // Ignore
  }

  const greetingName = params.recipientName?.trim() || existingByEmail?.displayName || 'Staf Toko';
  return {
    ok: true,
    data: {
      email,
      purpose: params.purpose,
      mode: 'local_inbox',
      expiresAt,
      cooldownUntil,
      previewCode: otpCode,
      subject: `[Pratama Outdoor Manado] Kode OTP ${
        params.purpose === 'register' ? 'Pendaftaran Akun' : 'Reset Kata Sandi'
      }`,
      bodyText: `Halo ${greetingName}, gunakan kode verifikasi 6 digit berikut untuk melanjutkan: ${otpCode} (berlaku 5 menit).`,
    },
  };
}

async function verifyStoredOtp(
  emailInput: string,
  purpose: 'register' | 'reset',
  otpInput: string
): Promise<{ ok: boolean; error?: string }> {
  const email = emailInput.trim().toLowerCase();
  const token = otpInput.replace(/\s+/g, '');
  if (!/^\d{6}$/.test(token)) {
    return { ok: false, error: 'Masukkan 6 digit kode OTP numerik.' };
  }

  let challenge: StoredOtpChallenge | null = null;
  try {
    const raw = sessionStorage.getItem(OTP_CHALLENGE_KEY);
    if (raw) challenge = JSON.parse(raw) as StoredOtpChallenge;
  } catch {
    challenge = null;
  }

  if (!challenge || challenge.email !== email || challenge.purpose !== purpose) {
    return { ok: false, error: 'Belum ada permintaan OTP aktif untuk email ini. Klik Kirim OTP dulu.' };
  }
  if (Date.now() > challenge.expiresAt) {
    return { ok: false, error: 'Kode OTP sudah kedaluwarsa. Silakan kirim ulang kode baru.' };
  }

  if (challenge.mode === 'supabase_email' && isSupabaseConfigured && supabaseClient) {
    const { error } = await supabaseClient.auth.verifyOtp({
      email,
      token,
      type: 'email',
    });
    if (error) {
      return { ok: false, error: 'Kode OTP tidak cocok atau sudah kedaluwarsa.' };
    }
    sessionStorage.removeItem(OTP_CHALLENGE_KEY);
    return { ok: true };
  }

  const expectedHash = await hashSecret(`${email}:${purpose}:${token}`);
  if (challenge.codeHash !== expectedHash) {
    return { ok: false, error: 'Kode OTP tidak sesuai. Periksa kembali kotak masuk email Anda.' };
  }
  sessionStorage.removeItem(OTP_CHALLENGE_KEY);
  return { ok: true };
}

export async function registerStaffWithOtp(params: {
  displayName: string;
  username: string;
  email: string;
  role: UserRole;
  password: string;
  storeAuthCode: string;
  otpCode: string;
}): Promise<{ ok: boolean; session?: AuthSession; account?: StaffAccount; error?: string }> {
  const expectedStoreCode = getStoreAuthCode();
  if (params.storeAuthCode.trim().toUpperCase() !== expectedStoreCode) {
    return {
      ok: false,
      error: 'Kode Otorisasi Toko salah. Minta kode internal kepada Pemilik Toko.',
    };
  }

  const username = params.username.trim().toLowerCase();
  const email = params.email.trim().toLowerCase();
  if (!/^[a-z0-9._-]{3,24}$/.test(username)) {
    return {
      ok: false,
      error: 'Username minimal 3 karakter (huruf kecil, angka, titik, atau garis bawah).',
    };
  }
  if (!params.displayName.trim()) {
    return { ok: false, error: 'Isi nama lengkap staf terlebih dahulu.' };
  }
  if (params.password.length < 6) {
    return { ok: false, error: 'Kata sandi minimal 6 karakter.' };
  }

  const accounts = await loadStaffAccounts();
  if (accounts.some((a) => a.username.toLowerCase() === username)) {
    return { ok: false, error: 'Username sudah dipakai. Gunakan username lain.' };
  }
  if (accounts.some((a) => a.email.toLowerCase() === email)) {
    return { ok: false, error: 'Email sudah terdaftar.' };
  }

  const otpCheck = await verifyStoredOtp(email, 'register', params.otpCode);
  if (!otpCheck.ok) {
    return { ok: false, error: otpCheck.error };
  }

  const passwordHash = await hashSecret(params.password);
  const account: StaffAccount = {
    id: `staff-${Date.now()}`,
    username,
    email,
    displayName: params.displayName.trim(),
    role: params.role,
    passwordHash,
    active: true,
    emailVerified: true,
    createdAt: new Date().toISOString(),
  };

  const next = [...accounts, account];
  saveStaffAccounts(next);

  if (isSupabaseConfigured && supabaseClient) {
    try {
      await supabaseClient.from('users').insert({
        username: account.username,
        password_hash: account.passwordHash,
        role: account.role,
        full_name: account.displayName,
      });
    } catch {
      // Local account already saved
    }
  }

  return {
    ok: true,
    account,
    session: {
      username: account.username,
      role: account.role,
      displayName: account.displayName,
      email: account.email,
    },
  };
}

export async function resetPasswordWithOtp(params: {
  email: string;
  otpCode: string;
  newPassword: string;
}): Promise<{ ok: boolean; error?: string }> {
  const email = params.email.trim().toLowerCase();
  if (params.newPassword.length < 6) {
    return { ok: false, error: 'Kata sandi baru minimal 6 karakter.' };
  }

  const otpCheck = await verifyStoredOtp(email, 'reset', params.otpCode);
  if (!otpCheck.ok) {
    return { ok: false, error: otpCheck.error };
  }

  const accounts = await loadStaffAccounts();
  const idx = accounts.findIndex((a) => a.email.toLowerCase() === email);
  if (idx === -1) {
    return { ok: false, error: 'Akun tidak ditemukan.' };
  }

  const nextHash = await hashSecret(params.newPassword);
  const updated = [...accounts];
  updated[idx] = { ...updated[idx], passwordHash: nextHash };
  saveStaffAccounts(updated);
  return { ok: true };
}

export async function updateOwnProfile(params: {
  username: string;
  displayName: string;
  currentPassword?: string;
  newPassword?: string;
}): Promise<{ ok: boolean; session?: AuthSession; error?: string }> {
  const accounts = await loadStaffAccounts();
  const idx = accounts.findIndex((a) => a.username === params.username);
  if (idx === -1) return { ok: false, error: 'Akun tidak ditemukan.' };

  const target = accounts[idx];
  let nextHash = target.passwordHash;

  if (params.newPassword && params.newPassword.trim().length > 0) {
    if (params.newPassword.length < 6) {
      return { ok: false, error: 'Kata sandi baru minimal 6 karakter.' };
    }
    const curHash = await hashSecret(params.currentPassword || '');
    if (curHash !== target.passwordHash) {
      return { ok: false, error: 'Kata sandi saat ini tidak cocok.' };
    }
    nextHash = await hashSecret(params.newPassword);
  }

  const nextAccount: StaffAccount = {
    ...target,
    displayName: params.displayName.trim() || target.displayName,
    passwordHash: nextHash,
  };
  const updated = [...accounts];
  updated[idx] = nextAccount;
  saveStaffAccounts(updated);

  return {
    ok: true,
    session: {
      username: nextAccount.username,
      role: nextAccount.role,
      displayName: nextAccount.displayName,
      email: nextAccount.email,
    },
  };
}

export async function createStaffDirectlyByOwner(params: {
  displayName: string;
  username: string;
  email: string;
  role: UserRole;
  password: string;
}): Promise<{ ok: boolean; accounts?: StaffAccount[]; error?: string }> {
  const username = params.username.trim().toLowerCase();
  const email = params.email.trim().toLowerCase();
  if (!/^[a-z0-9._-]{3,24}$/.test(username)) {
    return { ok: false, error: 'Username minimal 3 karakter (huruf kecil/angka).' };
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { ok: false, error: 'Format email tidak valid.' };
  }
  if (params.password.length < 6) {
    return { ok: false, error: 'Kata sandi minimal 6 karakter.' };
  }

  const accounts = await loadStaffAccounts();
  if (accounts.some((a) => a.username.toLowerCase() === username || a.email.toLowerCase() === email)) {
    return { ok: false, error: 'Username atau email sudah digunakan.' };
  }

  const passwordHash = await hashSecret(params.password);
  const next: StaffAccount[] = [
    ...accounts,
    {
      id: `staff-${Date.now()}`,
      username,
      email,
      displayName: params.displayName.trim() || username,
      role: params.role,
      passwordHash,
      active: true,
      emailVerified: true,
      createdAt: new Date().toISOString(),
    },
  ];
  saveStaffAccounts(next);
  return { ok: true, accounts: next };
}

export async function toggleStaffActiveByOwner(
  staffId: string,
  actingUsername: string
): Promise<{ ok: boolean; accounts?: StaffAccount[]; error?: string }> {
  const accounts = await loadStaffAccounts();
  const target = accounts.find((a) => a.id === staffId);
  if (!target) return { ok: false, error: 'Akun tidak ditemukan.' };
  if (target.username === actingUsername) {
    return { ok: false, error: 'Tidak dapat menonaktifkan akun yang sedang dipakai login.' };
  }
  const updated = accounts.map((a) =>
    a.id === staffId ? { ...a, active: !a.active } : a
  );
  saveStaffAccounts(updated);
  return { ok: true, accounts: updated };
}
