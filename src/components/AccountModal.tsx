import React, { useEffect, useState } from 'react';
import { KeyRound, ShieldCheck, UserCheck, UserPlus, Users, X } from 'lucide-react';
import { isSupabaseConfigured } from '../lib/supabase';
import {
  createStaffDirectlyByOwner,
  hasConfiguredStoreAuthCode,
  loadStaffAccounts,
  setStoreAuthCode,
  toggleStaffActiveByOwner,
  updateOwnProfile,
} from '../services/authService';
import { AuthSession, StaffAccount, UserRole } from '../types/erp';

interface AccountModalProps {
  isOpen: boolean;
  session: AuthSession;
  onClose: () => void;
  onSessionUpdated: (next: AuthSession) => void;
}

export const AccountModal: React.FC<AccountModalProps> = ({
  isOpen,
  session,
  onClose,
  onSessionUpdated,
}) => {
  const [tab, setTab] = useState<'profile' | 'staff'>('profile');
  const [displayName, setDisplayName] = useState(session.displayName);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');

  // Owner staff management
  const [accounts, setAccounts] = useState<StaffAccount[]>([]);
  const [storeCode, setStoreCode] = useState('');
  const [storeCodeConfigured, setStoreCodeConfigured] = useState(false);
  const [newStaffName, setNewStaffName] = useState('');
  const [newStaffUser, setNewStaffUser] = useState('');
  const [newStaffEmail, setNewStaffEmail] = useState('');
  const [newStaffRole, setNewStaffRole] = useState<UserRole>('kasir');
  const [newStaffPass, setNewStaffPass] = useState('');

  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setDisplayName(session.displayName);
    setCurrentPassword('');
    setNewPassword('');
    setMsg('');
    setErr('');
    setTab('profile');
    if (session.isDemo) {
      setAccounts([]);
      setStoreCode('');
      setStoreCodeConfigured(false);
      return;
    }
    setStoreCode('');
    setStoreCodeConfigured(hasConfiguredStoreAuthCode());
    if (session.role === 'pemilik') {
      void loadStaffAccounts().then(setAccounts);
    }
  }, [isOpen, session]);

  if (!isOpen) return null;

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    setMsg('');
    const res = await updateOwnProfile({
      username: session.username,
      displayName,
      currentPassword: newPassword ? currentPassword : undefined,
      newPassword: newPassword || undefined,
    });
    if (!res.ok || !res.session) {
      setErr(res.error || 'Gagal menyimpan profil.');
      return;
    }
    onSessionUpdated(res.session);
    setCurrentPassword('');
    setNewPassword('');
    setMsg('Profil dan kata sandi berhasil diperbarui.');
  };

  const handleAddStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    setMsg('');
    const res = await createStaffDirectlyByOwner({
      displayName: newStaffName,
      username: newStaffUser,
      email: newStaffEmail,
      role: newStaffRole,
      password: newStaffPass,
    });
    if (!res.ok || !res.accounts) {
      setErr(res.error || 'Gagal menambah akun staf.');
      return;
    }
    setAccounts(res.accounts);
    setNewStaffName('');
    setNewStaffUser('');
    setNewStaffEmail('');
    setNewStaffPass('');
    setMsg('Akun staf baru berhasil dibuat.');
  };

  const handleToggleStaff = async (id: string) => {
    setErr('');
    setMsg('');
    const res = await toggleStaffActiveByOwner(id, session.username);
    if (!res.ok || !res.accounts) {
      setErr(res.error || 'Gagal mengubah status akun.');
      return;
    }
    setAccounts(res.accounts);
  };

  const handleSaveStoreCode = async () => {
    setErr('');
    setMsg('');
    const res = await setStoreAuthCode(storeCode);
    if (!res.ok) {
      setErr(res.error || 'Gagal menyimpan Kode Otorisasi Toko.');
      return;
    }
    setStoreCode('');
    setStoreCodeConfigured(true);
    setMsg('Kode Otorisasi Toko berhasil diperbarui (disimpan dalam bentuk hash aman).');
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0b2317]/60 grid place-items-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Pengaturan Akun Staf"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-[540px] bg-white rounded-[16px] p-5 shadow-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-3">
          <div>
            <h3 className="m-0 text-[18px] font-extrabold text-[#12261d]">
              Akun &amp; Akses Staf Internal
            </h3>
            <p className="m-0 text-[12.5px] text-[#6c7673]">
              {session.displayName} (@{session.username}) · {session.email}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup pengaturan akun"
            className="p-1.5 rounded-lg hover:bg-[#f4f8f6] text-[#6c7673] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {session.isDemo ? (
          <div className="space-y-3">
            <div className="p-3.5 rounded-[12px] bg-[#fef3c7] border border-[#fde68a] text-[#92400e] text-[13px] space-y-1.5">
              <div className="font-extrabold">Akses Terbatas pada Mode Demo</div>
              <p className="m-0 leading-relaxed">
                Demi keamanan akun asli toko, Anda tidak dapat melihat daftar staf, mengubah kata
                sandi, maupun melihat Kode Otorisasi Toko dari sesi Demo.
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-full py-2.5 px-4 rounded-[10px] border border-[#dde8e3] font-bold text-[#12261d] cursor-pointer hover:bg-[#f4f8f6]"
            >
              Tutup
            </button>
          </div>
        ) : (
          <>
            {session.role === 'pemilik' && (
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-[10px] bg-[#f4f8f6] border border-[#dde8e3] mb-4">
                <button
                  type="button"
                  onClick={() => {
                    setTab('profile');
                    setErr('');
                    setMsg('');
                  }}
                  className={`py-2 px-3 rounded-[8px] text-[12.5px] font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                    tab === 'profile' ? 'bg-white text-[#0e4a38] shadow-xs' : 'text-[#6c7673]'
                  }`}
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  Profil &amp; Sandi
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTab('staff');
                    setErr('');
                    setMsg('');
                  }}
                  className={`py-2 px-3 rounded-[8px] text-[12.5px] font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                    tab === 'staff' ? 'bg-white text-[#0e4a38] shadow-xs' : 'text-[#6c7673]'
                  }`}
                >
                  <Users className="w-3.5 h-3.5" />
                  Kelola Akun Staf ({accounts.length})
                </button>
              </div>
            )}

            {msg && (
              <div className="mb-3 p-2.5 rounded-[10px] bg-[#e4f3ed] border border-[#7ecfb8] text-[#0e4a38] text-[12.5px] font-semibold">
                {msg}
              </div>
            )}
            {err && (
              <div
                role="alert"
                className="mb-3 p-2.5 rounded-[10px] bg-[#fef2f2] border border-[#fecaca] text-[#b91c1c] text-[12.5px] font-semibold"
              >
                {err}
              </div>
            )}

            {tab === 'profile' ? (
          <form onSubmit={handleSaveProfile} className="space-y-3">
            <div>
              <label
                htmlFor="acc-display-name"
                className="block text-[12px] font-semibold text-[#6c7673] mb-1"
              >
                Nama Tampilan Staf
              </label>
              <input
                id="acc-display-name"
                type="text"
                required
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full rounded-[10px] border border-[#dde8e3] px-3 py-2 text-[13.5px] outline-none focus:border-[#2f8060]"
              />
            </div>

            <div className="pt-2 border-t border-dashed border-[#dde8e3] space-y-2.5">
              <div className="text-[12px] font-bold text-[#12261d]">
                Ubah Kata Sandi (opsional)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label
                    htmlFor="acc-cur-pass"
                    className="block text-[11.5px] font-semibold text-[#6c7673] mb-1"
                  >
                    Sandi Saat Ini
                  </label>
                  <input
                    id="acc-cur-pass"
                    type="password"
                    placeholder="Kosongkan jika tidak ubah"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    className="w-full rounded-[9px] border border-[#dde8e3] px-3 py-2 text-[13px] outline-none focus:border-[#2f8060]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="acc-new-pass"
                    className="block text-[11.5px] font-semibold text-[#6c7673] mb-1"
                  >
                    Sandi Baru (min. 6)
                  </label>
                  <input
                    id="acc-new-pass"
                    type="password"
                    placeholder="Minimal 6 karakter"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="w-full rounded-[9px] border border-[#dde8e3] px-3 py-2 text-[13px] outline-none focus:border-[#2f8060]"
                  />
                </div>
              </div>
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 py-2.5 px-4 rounded-[10px] border border-[#dde8e3] font-bold text-[#12261d] cursor-pointer"
              >
                Tutup
              </button>
              <button
                type="submit"
                className="flex-1 py-2.5 px-4 rounded-[10px] font-bold text-white cursor-pointer hover:brightness-95"
                style={{ background: 'linear-gradient(135deg, #2a7a5a, #44a585)' }}
              >
                Simpan Profil
              </button>
            </div>
          </form>
        ) : (
          <div className="space-y-4">
            {/* Store Auth Code Setting */}
            <div className="p-3 rounded-[12px] bg-[#f4f8f6] border border-[#dde8e3] space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-[12.5px] font-bold text-[#0e4a38]">
                  <ShieldCheck className="w-4 h-4" />
                  Kode Otorisasi Pendaftaran Staf Baru
                </div>
                <span className="text-[11px] font-semibold text-[#6c7673]">
                  {storeCodeConfigured ? 'Sudah diatur' : 'Belum diatur'}
                </span>
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="Masukkan kode baru (min. 6 karakter)"
                  value={storeCode}
                  onChange={(e) => setStoreCode(e.target.value.toUpperCase())}
                  className="flex-1 rounded-[9px] border border-[#dde8e3] bg-white px-3 py-1.5 text-[13px] font-mono-num font-bold outline-none focus:border-[#2f8060]"
                />
                <button
                  type="button"
                  onClick={() => void handleSaveStoreCode()}
                  className="px-3 py-1.5 rounded-[9px] bg-[#e4f3ed] text-[#0e4a38] text-[12px] font-bold hover:bg-[#d2ece1] cursor-pointer whitespace-nowrap"
                >
                  Simpan Kode
                </button>
              </div>
            </div>

            {/* List Staff */}
            <div className="space-y-2 max-h-[200px] overflow-y-auto pr-1">
              {accounts.map((acc) => (
                <div
                  key={acc.id}
                  className="p-2.5 rounded-[10px] border border-[#dde8e3] flex items-center justify-between gap-2 text-[12.5px]"
                >
                  <div className="min-w-0">
                    <div className="font-bold text-[#12261d] truncate flex items-center gap-1.5">
                      <span>{acc.displayName}</span>
                      <span className="px-1.5 py-0.5 rounded bg-[#e4f3ed] text-[#0e4a38] text-[10.5px] font-bold uppercase">
                        {acc.role}
                      </span>
                    </div>
                    <div className="text-[11.5px] text-[#6c7673] truncate font-mono-num">
                      @{acc.username} · {acc.email}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={acc.username === session.username}
                    onClick={() => void handleToggleStaff(acc.id)}
                    className={`px-2.5 py-1 rounded-[8px] text-[11.5px] font-bold shrink-0 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                      acc.active
                        ? 'bg-[#e4f3ed] text-[#0e4a38]'
                        : 'bg-[#fef2f2] text-[#b91c1c]'
                    }`}
                  >
                    {acc.active ? 'Aktif' : 'Nonaktif'}
                  </button>
                </div>
              ))}
            </div>

            {/* Direct Add Staff Form (offline only) or Supabase OTP guidance */}
            {isSupabaseConfigured ? (
              <div className="p-3 rounded-[12px] border border-dashed border-[#7ecfb8] bg-[#f4f8f6] text-[12px] text-[#4c6158] leading-relaxed">
                Pada Mode Asli Supabase, staf baru mendaftar mandiri melalui menu{' '}
                <strong className="text-[#0e4a38]">Daftar Akun</strong> dengan verifikasi OTP email
                serta Kode Otorisasi Toko di atas.
              </div>
            ) : (
              <form
                onSubmit={handleAddStaff}
                className="p-3 rounded-[12px] border border-dashed border-[#7ecfb8] space-y-2"
              >
                <div className="text-[12.5px] font-bold text-[#0e4a38] flex items-center gap-1.5">
                  <UserPlus className="w-4 h-4" />
                  Tambah Akun Staf Langsung
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    required
                    placeholder="Nama Lengkap"
                    value={newStaffName}
                    onChange={(e) => setNewStaffName(e.target.value)}
                    className="rounded-[8px] border border-[#dde8e3] px-2.5 py-1.5 text-[12.5px] outline-none"
                  />
                  <input
                    type="text"
                    required
                    placeholder="Username"
                    value={newStaffUser}
                    onChange={(e) => setNewStaffUser(e.target.value)}
                    className="rounded-[8px] border border-[#dde8e3] px-2.5 py-1.5 text-[12.5px] outline-none"
                  />
                  <input
                    type="email"
                    required
                    placeholder="Email staf"
                    value={newStaffEmail}
                    onChange={(e) => setNewStaffEmail(e.target.value)}
                    className="rounded-[8px] border border-[#dde8e3] px-2.5 py-1.5 text-[12.5px] outline-none"
                  />
                  <select
                    value={newStaffRole}
                    onChange={(e) => setNewStaffRole(e.target.value as UserRole)}
                    className="rounded-[8px] border border-[#dde8e3] px-2.5 py-1.5 text-[12.5px] outline-none"
                  >
                    <option value="kasir">Kasir</option>
                    <option value="pemilik">Pemilik Toko</option>
                  </select>
                </div>
                <div className="flex gap-2">
                  <input
                    type="password"
                    required
                    placeholder="Kata sandi awal (min. 6)"
                    value={newStaffPass}
                    onChange={(e) => setNewStaffPass(e.target.value)}
                    className="flex-1 rounded-[8px] border border-[#dde8e3] px-2.5 py-1.5 text-[12.5px] outline-none"
                  />
                  <button
                    type="submit"
                    className="px-3.5 py-1.5 rounded-[8px] text-white font-bold text-[12px] inline-flex items-center gap-1 cursor-pointer hover:brightness-95 whitespace-nowrap"
                    style={{ background: 'linear-gradient(135deg, #2a7a5a, #44a585)' }}
                  >
                    <UserCheck className="w-3.5 h-3.5" />
                    Buat Akun
                  </button>
                </div>
              </form>
            )}
          </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};
