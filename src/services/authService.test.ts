import test from 'node:test';
import assert from 'node:assert/strict';

function installMemoryLocalStorage() {
  const store = new Map<string, string>();
  const mockStorage: Storage = {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
  Object.defineProperty(globalThis, 'localStorage', {
    value: mockStorage,
    configurable: true,
    writable: true,
  });
  return mockStorage;
}

installMemoryLocalStorage();

import type { SupabaseClient } from '@supabase/supabase-js';
import {
  authenticateStaff,
  hasConfiguredStoreAuthCode,
  loadStaffAccounts,
  registerStaffWithOtp,
  requestEmailOtp,
  resetPasswordWithOtp,
  setStoreAuthCode,
  verifyStoreAuthCode,
} from './authService';

function createMockSupabaseClient(validOtp = '654321') {
  let storedPassword = '';
  let storedEmail = '';
  let storedMeta: Record<string, unknown> = {};
  const calls: string[] = [];

  const mock = {
    auth: {
      async signInWithOtp({ email }: { email: string }) {
        calls.push(`signInWithOtp:${email}`);
        storedEmail = email;
        return { data: {}, error: null };
      },
      async verifyOtp({ email, token }: { email: string; token: string }) {
        calls.push(`verifyOtp:${email}:${token}`);
        if (token !== validOtp) {
          return { data: {}, error: { message: 'Token has expired or is invalid' } };
        }
        return { data: { user: { email } }, error: null };
      },
      async updateUser({
        password,
        data,
      }: {
        password?: string;
        data?: Record<string, unknown>;
      }) {
        calls.push('updateUser');
        if (password) storedPassword = password;
        if (data) storedMeta = { ...storedMeta, ...data };
        return { data: { user: { email: storedEmail, user_metadata: storedMeta } }, error: null };
      },
      async signInWithPassword({ email, password }: { email: string; password: string }) {
        calls.push(`signInWithPassword:${email}`);
        if (email === storedEmail && password === storedPassword) {
          return {
            data: { user: { email, user_metadata: storedMeta } },
            error: null,
          };
        }
        return { data: { user: null }, error: { message: 'Invalid login credentials' } };
      },
    },
    from() {
      return {
        insert: async () => ({ error: null }),
        update: () => ({ eq: async () => ({ error: null }) }),
      };
    },
    _calls: calls,
  };

  return mock as unknown as SupabaseClient & { _calls: string[] };
}

test('no hardcoded default staff accounts or store auth code are seeded in Mode Asli', async () => {
  localStorage.clear();
  const accounts = await loadStaffAccounts();
  assert.equal(accounts.length, 0);
  assert.equal(hasConfiguredStoreAuthCode(), false);

  const loginAttempt = await authenticateStaff('kasir', 'kasir123', null);
  assert.equal(loginAttempt.ok, false);
});

test('requestEmailOtp requires Supabase when not configured and dispatches via signInWithOtp when configured', async () => {
  localStorage.clear();
  const unconfigured = await requestEmailOtp(
    { email: 'staf@pratamaoutdoor.id', purpose: 'register' },
    null
  );
  assert.equal(unconfigured.ok, false);
  assert.match(unconfigured.error || '', /Supabase belum terhubung/i);

  const mockClient = createMockSupabaseClient('123456');
  const sent = await requestEmailOtp(
    { email: 'staf@pratamaoutdoor.id', purpose: 'register' },
    mockClient
  );
  assert.equal(sent.ok, true);
  assert.equal(sent.data?.mode, 'supabase_email');
  assert.deepEqual(mockClient._calls, ['signInWithOtp:staf@pratamaoutdoor.id']);
});

test('owner bootstrap sets hashed store auth code and subsequent kasir registration verifies it with Supabase OTP', async () => {
  localStorage.clear();
  const mockClient = createMockSupabaseClient('654321');

  // Kasir cannot register before an owner establishes the store authorization code
  const kasirTooEarly = await registerStaffWithOtp(
    {
      displayName: 'Rini Kasir',
      username: 'rini.kasir',
      email: 'rini@pratamaoutdoor.id',
      role: 'kasir',
      password: 'password123',
      storeAuthCode: 'RAHASIA1',
      otpCode: '654321',
    },
    mockClient
  );
  assert.equal(kasirTooEarly.ok, false);

  // First owner registers and establishes initial Store Auth Code
  await requestEmailOtp(
    { email: 'owner@pratamaoutdoor.id', purpose: 'register' },
    mockClient
  );
  const ownerReg = await registerStaffWithOtp(
    {
      displayName: 'Pemilik Utama',
      username: 'owner.utama',
      email: 'owner@pratamaoutdoor.id',
      role: 'pemilik',
      password: 'ownerpassword',
      storeAuthCode: 'TOKO-AMAN-99',
      otpCode: '654321',
    },
    mockClient
  );
  assert.equal(ownerReg.ok, true);
  assert.equal(hasConfiguredStoreAuthCode(), true);
  assert.equal(await verifyStoreAuthCode('TOKO-AMAN-99'), true);
  assert.equal(await verifyStoreAuthCode('WRONG-CODE'), false);

  // Update store auth code via owner setting
  await setStoreAuthCode('KODE-BARU-77');
  assert.equal(await verifyStoreAuthCode('KODE-BARU-77'), true);

  // Kasir registers using new store code + OTP
  await requestEmailOtp(
    { email: 'rini@pratamaoutdoor.id', purpose: 'register' },
    mockClient
  );
  const okReg = await registerStaffWithOtp(
    {
      displayName: 'Rini Kasir',
      username: 'rini.kasir',
      email: 'rini@pratamaoutdoor.id',
      role: 'kasir',
      password: 'password123',
      storeAuthCode: 'KODE-BARU-77',
      otpCode: '654321',
    },
    mockClient
  );
  assert.equal(okReg.ok, true);
  assert.equal(okReg.session?.username, 'rini.kasir');

  const okReset = await resetPasswordWithOtp(
    {
      email: 'rini@pratamaoutdoor.id',
      otpCode: '654321',
      newPassword: 'newpassword99',
    },
    mockClient
  );
  assert.equal(okReset.ok, true);

  // Cross-device login via Supabase Auth
  localStorage.clear();
  const crossDeviceLogin = await authenticateStaff(
    'rini@pratamaoutdoor.id',
    'newpassword99',
    mockClient
  );
  assert.equal(crossDeviceLogin.ok, true);
  assert.equal(crossDeviceLogin.session?.username, 'rini.kasir');
});
