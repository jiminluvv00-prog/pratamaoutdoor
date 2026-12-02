import { isSupabaseConfigured, supabaseClient } from '../lib/supabase';
import { AuthSession, StaffAccount, UserRole } from '../types/erp';

const STAFF_STORAGE_KEY = 'sewagriya_staff_accounts_v1';
const STORE_AUTH_CODE_HASH_KEY = 'sewagriya_store_auth_code_hash_v1';
const DB_STORE_CODE_KEY = 'store_auth_code_hash';

export interface OtpDispatchResult {
  email: string;
  purpose: 'register' | 'reset';
  mode: 'supabase_email';
  expiresAt: number;
  cooldownUntil: number;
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
  let h = 2166136261;
  for (let i = 0; i < normalized.length; i += 1) {
    h ^= normalized.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `fnv-${(h >>> 0).toString(16)}`;
}

export async function loadStaffAccounts(): Promise<StaffAccount[]> {
  try {
    const raw = localStorage.getItem(STAFF_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as StaffAccount[];
      if (Array.isArray(parsed)) {
        return parsed;
      }
    }
  } catch {
    // Ignore storage error
  }
  return [];
}

export function saveStaffAccounts(accounts: StaffAccount[]): void {
  try {
    localStorage.setItem(STAFF_STORAGE_KEY, JSON.stringify(accounts));
  } catch {
    // Ignore quota errors
  }
}

export function hasConfiguredStoreAuthCode(): boolean {
  try {
    return Boolean(localStorage.getItem(STORE_AUTH_CODE_HASH_KEY));
  } catch {
    return false;
  }
}

function getLocalStoreAuthCodeHash(): string | null {
  try {
    return localStorage.getItem(STORE_AUTH_CODE_HASH_KEY);
  } catch {
    return null;
  }
}

async function fetchGlobalStoreAuthCodeHash(
  clientOverride?: typeof supabaseClient
): Promise<string | null> {
  const activeClient =
    clientOverride !== undefined
      ? clientOverride
      : isSupabaseConfigured
      ? supabaseClient
      : null;

  if (activeClient) {
    try {
      const { data, error } = await activeClient
        .from('store_settings')
        .select('value')
        .eq('key', DB_STORE_CODE_KEY)
        .maybeSingle();

      if (!error && data?.value) {
        try {
          localStorage.setItem(STORE_AUTH_CODE_HASH_KEY, data.value);
        } catch {
          // Ignore storage error
        }
        return data.value;
      }
    } catch {
      // Fallback to localStorage
    }
  }

  return getLocalStoreAuthCodeHash();
}

export async function setStoreAuthCode(
  nextCode: string,
  clientOverride?: typeof supabaseClient
): Promise<{ ok: boolean; error?: string }> {
  const cleaned = nextCode.trim().toUpperCase();
  if (cleaned.length < 6) {
    return { ok: false, error: 'Kode Otorisasi Toko minimal 6 karakter.' };
  }
  const hashed = await hashSecret(cleaned);

  const activeClient =
    clientOverride !== undefined
      ? clientOverride
      : isSupabaseConfigured
      ? supabaseClient
      : null;

  if (activeClient) {
    try {
      const { error } = await activeClient.from('store_settings').upsert({
        key: DB_STORE_CODE_KEY,
        value: hashed,
        updated_at: new Date().toISOString(),
      });
      if (error) {
        return {
          ok: false,
          error: `Gagal menyimpan Kode Otorisasi Toko ke database: ${error.message}`,
        };
      }
    } catch {
      return {
        ok: false,
        error: 'Gagal menghubungi Supabase saat menyimpan Kode Otorisasi Toko.',
      };
    }
  }

  try {
    localStorage.setItem(STORE_AUTH_CODE_HASH_KEY, hashed);
    return { ok: true };
  } catch {
    return { ok: false, error: 'Gagal menyimpan Kode Otorisasi Toko.' };
  }
}

export async function verifyStoreAuthCode(
  inputCode: string,
  clientOverride?: typeof supabaseClient
): Promise<boolean> {
  const storedHash = await fetchGlobalStoreAuthCodeHash(clientOverride);
  if (!storedHash) return false;
  const candidateHash = await hashSecret(inputCode.trim().toUpperCase());
  return candidateHash === storedHash;
}

export async function signOutStaffSession(
  clientOverride?: typeof supabaseClient
): Promise<void> {
  const activeClient =
    clientOverride !== undefined
      ? clientOverride
      : isSupabaseConfigured
      ? supabaseClient
      : null;
  if (!activeClient) return;
  try {
    await activeClient.auth.signOut();
  } catch {
    // Ignore sign-out errors
  }
}

export async function authenticateStaff(
  identifierInput: string,
  passwordInput: string,
  clientOverride?: typeof supabaseClient
): Promise<{ ok: boolean; session?: AuthSession; error?: string }> {
  const identifier = identifierInput.trim().toLowerCase();
  if (!identifier || !passwordInput) {
    return { ok: false, error: 'Masukkan email/username dan kata sandi.' };
  }

  const accounts = await loadStaffAccounts();
  const matched = accounts.find(
    (acc) =>
      acc.username.toLowerCase() === identifier || acc.email.toLowerCase() === identifier
  );

  if (matched && !matched.active) {
    return { ok: false, error: 'Akun ini sedang dinonaktifkan oleh Pemilik Toko.' };
  }

  const activeClient =
    clientOverride !== undefined
      ? clientOverride
      : isSupabaseConfigured
      ? supabaseClient
      : null;

  if (activeClient) {
    const emailToUse = identifier.includes('@') ? identifier : matched?.email?.toLowerCase() || '';
    if (!emailToUse) {
      return {
        ok: false,
        error: 'Gunakan alamat email akun staf yang terdaftar di Supabase Auth.',
      };
    }

    try {
      const { data, error } = await activeClient.auth.signInWithPassword({
        email: emailToUse,
        password: passwordInput,
      });
      if (error || !data.user) {
        return {
          ok: false,
          error: 'Email atau kata sandi salah, atau akun belum diverifikasi.',
        };
      }

      const meta = (data.user.user_metadata || {}) as Record<string, unknown>;
      const role: UserRole = meta.role === 'pemilik' ? 'pemilik' : matched?.role || 'kasir';
      const username =
        typeof meta.username === 'string' && meta.username.trim()
          ? meta.username.trim().toLowerCase()
          : matched?.username || emailToUse.split('@')[0];
      const displayName =
        typeof meta.display_name === 'string' && meta.display_name.trim()
          ? meta.display_name.trim()
          : matched?.displayName || username;

      const passwordHash = await hashSecret(passwordInput);
      const syncedAccount: StaffAccount = {
        id: matched?.id || `staff-${Date.now()}`,
        username,
        email: emailToUse,
        displayName,
        role,
        passwordHash,
        active: true,
        emailVerified: true,
        createdAt: matched?.createdAt || new Date().toISOString(),
      };
      const updated = matched
        ? accounts.map((a) => (a.id === matched.id ? syncedAccount : a))
        : [...accounts, syncedAccount];
      saveStaffAccounts(updated);

      return {
        ok: true,
        session: {
          username: syncedAccount.username,
          role: syncedAccount.role,
          displayName: syncedAccount.displayName,
          email: syncedAccount.email,
        },
      };
    } catch {
      return {
        ok: false,
        error: 'Gagal menghubungi Supabase Auth. Periksa koneksi internet Anda.',
      };
    }
  }

  if (!matched) {
    return {
      ok: false,
      error:
        accounts.length === 0
          ? 'Belum ada akun terdaftar pada Mode Asli. Gunakan Mode Demo untuk simulasi, atau hubungkan Supabase untuk mendaftar staf.'
          : 'Akun tidak ditemukan. Periksa username/email atau daftar terlebih dahulu.',
    };
  }

  const inputHash = await hashSecret(passwordInput);
  if (matched.passwordHash === inputHash) {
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

  return { ok: false, error: 'Kata sandi salah.' };
}

function mapSupabaseOtpError(message: string, purpose: 'register' | 'reset'): string {
  const lower = message.toLowerCase();
  if (lower.includes('rate limit') || lower.includes('security purposes') || lower.includes('seconds')) {
    return 'Terlalu sering meminta kode OTP. Tunggu 1 menit sebelum mengirim ulang.';
  }
  if (lower.includes('signups not allowed') || lower.includes('user not found')) {
    return 'Email belum terdaftar di Supabase Auth. Silakan daftar akun terlebih dahulu.';
  }
  if (lower.includes('error sending') || lower.includes('smtp') || lower.includes('confirmation')) {
    return 'Supabase gagal mengirim email OTP. Pastikan Email Provider aktif dan template OTP ({{ .Token }}) sudah diatur di dashboard Supabase.';
  }
  if (lower.includes('expired') || lower.includes('invalid') || lower.includes('token')) {
    return 'Kode OTP tidak cocok atau sudah kedaluwarsa. Periksa kembali kode OTP di email Anda.';
  }
  return message || (purpose === 'register' ? 'Gagal mengirim OTP pendaftaran.' : 'Gagal mengirim OTP reset sandi.');
}

export async function requestEmailOtp(
  params: {
    email: string;
    purpose: 'register' | 'reset';
    recipientName?: string;
  },
  clientOverride?: typeof supabaseClient
): Promise<{ ok: boolean; data?: OtpDispatchResult; error?: string }> {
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

  const activeClient =
    clientOverride !== undefined
      ? clientOverride
      : isSupabaseConfigured
      ? supabaseClient
      : null;

  if (!activeClient) {
    return {
      ok: false,
      error:
        'Supabase belum terhubung. Isi VITE_SUPABASE_URL dan VITE_SUPABASE_ANON_KEY di pengaturan Environment Variables agar OTP terkirim ke email.',
    };
  }

  try {
    const { error } = await activeClient.auth.signInWithOtp({
      email,
      options: {
        shouldCreateUser: params.purpose === 'register' || Boolean(existingByEmail),
      },
    });
    if (error) {
      return {
        ok: false,
        error: mapSupabaseOtpError(error.message, params.purpose),
      };
    }

    const now = Date.now();
    return {
      ok: true,
      data: {
        email,
        purpose: params.purpose,
        mode: 'supabase_email',
        expiresAt: now + 5 * 60 * 1000,
        cooldownUntil: now + 60 * 1000,
      },
    };
  } catch {
    return {
      ok: false,
      error: 'Gagal menghubungi layanan Supabase Auth. Periksa koneksi internet Anda.',
    };
  }
}

async function verifyOtpWithSupabase(
  params: {
    email: string;
    purpose: 'register' | 'reset';
    otpCode: string;
  },
  clientOverride?: typeof supabaseClient
): Promise<{ ok: boolean; error?: string }> {
  const email = params.email.trim().toLowerCase();
  const token = params.otpCode.replace(/\s+/g, '');
  if (!/^\d{6,8}$/.test(token)) {
    return { ok: false, error: 'Masukkan 8 digit kode OTP numerik dari email Anda.' };
  }

  const activeClient =
    clientOverride !== undefined
      ? clientOverride
      : isSupabaseConfigured
      ? supabaseClient
      : null;

  if (!activeClient) {
    return {
      ok: false,
      error:
        'Supabase belum terhubung. Isi VITE_SUPABASE_URL dan VITE_SUPABASE_ANON_KEY terlebih dahulu.',
    };
  }

  try {
    const { error } = await activeClient.auth.verifyOtp({
      email,
      token,
      type: 'email',
    });
    if (error) {
      return {
        ok: false,
        error: mapSupabaseOtpError(error.message, params.purpose),
      };
    }
    return { ok: true };
  } catch {
    return {
      ok: false,
      error: 'Gagal memverifikasi kode OTP dengan Supabase.',
    };
  }
}

export async function registerStaffWithOtp(
  params: {
    displayName: string;
    username: string;
    email: string;
    role: UserRole;
    password: string;
    storeAuthCode: string;
    otpCode: string;
    otpMode?: 'supabase_email';
  },
  clientOverride?: typeof supabaseClient
): Promise<{ ok: boolean; session?: AuthSession; account?: StaffAccount; error?: string }> {
  const accounts = await loadStaffAccounts();
  const cleanedStoreCode = params.storeAuthCode.trim().toUpperCase();

  const activeClient =
    clientOverride !== undefined
      ? clientOverride
      : isSupabaseConfigured
      ? supabaseClient
      : null;

  const existingGlobalHash = await fetchGlobalStoreAuthCodeHash(activeClient);

  if (existingGlobalHash) {
    const candidateHash = await hashSecret(cleanedStoreCode);
    if (candidateHash !== existingGlobalHash) {
      return {
        ok: false,
        error: 'Kode Otorisasi Toko salah. Minta kode internal kepada Pemilik Toko.',
      };
    }
  } else {
    if (params.role !== 'pemilik') {
      return {
        ok: false,
        error:
          'Kode Otorisasi Toko belum ditetapkan. Daftarkan akun Pemilik Toko terlebih dahulu untuk membuat kode toko.',
      };
    }
    if (cleanedStoreCode.length < 6) {
      return {
        ok: false,
        error: 'Tetapkan Kode Otorisasi Toko awal minimal 6 karakter untuk toko Anda.',
      };
    }
  }

  const username = params.username.trim().toLowerCase();
  const email = params.email.trim().toLowerCase();
  if (!params.displayName.trim()) {
    return { ok: false, error: 'Isi nama lengkap staf terlebih dahulu.' };
  }
  if (!/^[a-z0-9._-]{3,24}$/.test(username)) {
    return {
      ok: false,
      error: 'Username minimal 3 karakter (huruf kecil, angka, titik, atau garis bawah).',
    };
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { ok: false, error: 'Format alamat email tidak valid.' };
  }
  if (params.password.length < 6) {
    return { ok: false, error: 'Kata sandi minimal 6 karakter.' };
  }

  if (accounts.some((a) => a.username.toLowerCase() === username)) {
    return { ok: false, error: 'Username sudah dipakai. Gunakan username lain.' };
  }
  if (accounts.some((a) => a.email.toLowerCase() === email)) {
    return { ok: false, error: 'Email sudah terdaftar.' };
  }

  const otpCheck = await verifyOtpWithSupabase(
    {
      email,
      purpose: 'register',
      otpCode: params.otpCode,
    },
    activeClient
  );
  if (!otpCheck.ok) {
    return { ok: false, error: otpCheck.error };
  }

  if (activeClient) {
    const { error: updateAuthErr } = await activeClient.auth.updateUser({
      password: params.password,
      data: {
        username,
        role: params.role,
        display_name: params.displayName.trim(),
      },
    });
    if (updateAuthErr) {
      return {
        ok: false,
        error: `Gagal menyimpan kata sandi ke Supabase Auth: ${updateAuthErr.message}`,
      };
    }
  }

  if (!existingGlobalHash && params.role === 'pemilik') {
    const saveCodeRes = await setStoreAuthCode(cleanedStoreCode, activeClient);
    if (!saveCodeRes.ok) {
      return { ok: false, error: saveCodeRes.error };
    }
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

  if (activeClient) {
    const { error: userRowErr } = await activeClient.from('users').insert({
      username: account.username,
      password_hash: account.passwordHash,
      role: account.role,
      full_name: account.displayName,
    });
    if (userRowErr) {
      return {
        ok: false,
        error: `Akun Auth berhasil diverifikasi, namun gagal mencatat profil staf ke tabel users (${userRowErr.message}).`,
      };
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

export async function resetPasswordWithOtp(
  params: {
    email: string;
    otpCode: string;
    newPassword: string;
    otpMode?: 'supabase_email';
  },
  clientOverride?: typeof supabaseClient
): Promise<{ ok: boolean; error?: string }> {
  const email = params.email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { ok: false, error: 'Format alamat email tidak valid.' };
  }
  if (params.newPassword.length < 6) {
    return { ok: false, error: 'Kata sandi baru minimal 6 karakter.' };
  }

  const activeClient =
    clientOverride !== undefined
      ? clientOverride
      : isSupabaseConfigured
      ? supabaseClient
      : null;

  const otpCheck = await verifyOtpWithSupabase(
    {
      email,
      purpose: 'reset',
      otpCode: params.otpCode,
    },
    activeClient
  );
  if (!otpCheck.ok) {
    return { ok: false, error: otpCheck.error };
  }

  if (activeClient) {
    const { error: updateErr } = await activeClient.auth.updateUser({
      password: params.newPassword,
    });
    if (updateErr) {
      return {
        ok: false,
        error: `Gagal memperbarui kata sandi di Supabase Auth: ${updateErr.message}`,
      };
    }
  }

  const accounts = await loadStaffAccounts();
  const idx = accounts.findIndex((a) => a.email.toLowerCase() === email);
  const nextHash = await hashSecret(params.newPassword);
  if (idx !== -1) {
    const updated = [...accounts];
    updated[idx] = { ...updated[idx], passwordHash: nextHash };
    saveStaffAccounts(updated);

    if (activeClient) {
      const { error: rowErr } = await activeClient
        .from('users')
        .update({ password_hash: nextHash })
        .eq('username', updated[idx].username);
      if (rowErr) {
        return {
          ok: false,
          error: `Kata sandi Auth diperbarui, namun tabel users gagal disinkronkan (${rowErr.message}).`,
        };
      }
    }
  }

  return { ok: true };
}

export async function updateOwnProfile(
  params: {
    username: string;
    displayName: string;
    currentPassword?: string;
    newPassword?: string;
  },
  clientOverride?: typeof supabaseClient
): Promise<{ ok: boolean; session?: AuthSession; error?: string }> {
  const accounts = await loadStaffAccounts();
  const idx = accounts.findIndex((a) => a.username === params.username);
  if (idx === -1) return { ok: false, error: 'Akun tidak ditemukan.' };

  const target = accounts[idx];
  let nextHash = target.passwordHash;
  const nextDisplayName = params.displayName.trim() || target.displayName;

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

  const activeClient =
    clientOverride !== undefined
      ? clientOverride
      : isSupabaseConfigured
      ? supabaseClient
      : null;

  if (activeClient) {
    const payload: { password?: string; data: { display_name: string } } = {
      data: { display_name: nextDisplayName },
    };
    if (params.newPassword && params.newPassword.trim().length > 0) {
      payload.password = params.newPassword;
    }
    const { error: authErr } = await activeClient.auth.updateUser(payload);
    if (authErr) {
      return {
        ok: false,
        error: `Gagal memperbarui profil di Supabase Auth: ${authErr.message}`,
      };
    }
  }

  const nextAccount: StaffAccount = {
    ...target,
    displayName: nextDisplayName,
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
  if (isSupabaseConfigured) {
    return {
      ok: false,
      error:
        'Pada Mode Asli Supabase, minta staf baru mendaftar lewat menu "Daftar Akun" menggunakan Kode Otorisasi Toko dan OTP email.',
    };
  }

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
