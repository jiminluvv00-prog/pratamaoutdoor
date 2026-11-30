import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Mail,
  ShieldCheck,
  Tent,
  UserPlus,
} from 'lucide-react';
import {
  authenticateStaff,
  OtpDispatchResult,
  registerStaffWithOtp,
  requestEmailOtp,
  resetPasswordWithOtp,
} from '../services/authService';
import { AuthSession, UserRole } from '../types/erp';
import { soundFx } from '../utils/soundFx';
import { GearImage } from './GearImage';

interface LoginScreenProps {
  onLogin: (session: AuthSession) => void;
}

type AuthPanelMode = 'login' | 'register' | 'reset';

const HERO_THUMBNAILS = [
  { src: '/images/gear/item-1.jpg', alt: 'Tenda LWY Compass 4P' },
  { src: '/images/gear/item-2.jpg', alt: 'Tenda Ultra Light 2P' },
  { src: '/images/gear/item-4.jpg', alt: 'Kompor Bunga' },
  { src: '/images/gear/item-14.jpg', alt: 'Lampu Tenda Bulat Mini' },
];

export const LoginScreen: React.FC<LoginScreenProps> = ({ onLogin }) => {
  const [mode, setMode] = useState<AuthPanelMode>('login');

  // Login state
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Register state
  const [regName, setRegName] = useState('');
  const [regUsername, setRegUsername] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regRole, setRegRole] = useState<UserRole>('kasir');
  const [regPassword, setRegPassword] = useState('');
  const [regStoreCode, setRegStoreCode] = useState('');
  const [regOtp, setRegOtp] = useState('');

  // Reset password state
  const [resetEmail, setResetEmail] = useState('');
  const [resetOtp, setResetOtp] = useState('');
  const [resetNewPass, setResetNewPass] = useState('');

  // OTP state
  const [otpDispatch, setOtpDispatch] = useState<OtpDispatchResult | null>(null);
  const [cooldownSec, setCooldownSec] = useState(0);

  // Feedback state
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [shaking, setShaking] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!otpDispatch) {
      setCooldownSec(0);
      return;
    }
    const tick = () => {
      const rem = Math.max(0, Math.ceil((otpDispatch.cooldownUntil - Date.now()) / 1000));
      setCooldownSec(rem);
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [otpDispatch]);

  const triggerError = (msg: string) => {
    soundFx.play('err');
    setError(msg);
    setSuccessMsg('');
    setShaking(false);
    requestAnimationFrame(() => setShaking(true));
  };

  const switchMode = (next: AuthPanelMode) => {
    soundFx.play('tap');
    setMode(next);
    setError('');
    setSuccessMsg('');
    setOtpDispatch(null);
    setRegOtp('');
    setResetOtp('');
  };

  const attemptLogin = async (userInput: string, passInput: string) => {
    setBusy(true);
    const res = await authenticateStaff(userInput, passInput);
    setBusy(false);
    if (!res.ok || !res.session) {
      triggerError(res.error || 'Gagal masuk.');
      return;
    }
    setError('');
    soundFx.play('login');
    onLogin(res.session);
  };

  const handleLoginSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void attemptLogin(username, password);
  };

  const quickLogin = (role: UserRole) => {
    setError('');
    soundFx.play('login');
    onLogin(
      role === 'kasir'
        ? {
            username: 'demo-kasir',
            role: 'kasir',
            displayName: 'Kasir (Demo)',
            email: 'demo-kasir@simulasi.local',
            isDemo: true,
          }
        : {
            username: 'demo-pemilik',
            role: 'pemilik',
            displayName: 'Pemilik (Demo)',
            email: 'demo-pemilik@simulasi.local',
            isDemo: true,
          }
    );
  };

  const handleSendOtp = async (purpose: 'register' | 'reset') => {
    const targetEmail = purpose === 'register' ? regEmail : resetEmail;
    setBusy(true);
    const res = await requestEmailOtp({
      email: targetEmail,
      purpose,
      recipientName: regName,
    });
    setBusy(false);
    if (!res.ok || !res.data) {
      triggerError(res.error || 'Gagal mengirim OTP.');
      return;
    }
    soundFx.play('pop');
    setError('');
    setOtpDispatch(res.data);
    setSuccessMsg(
      res.data.mode === 'supabase_email'
        ? `Kode OTP 6 digit dikirim ke ${res.data.email}.`
        : `Kode OTP 6 digit telah dibuat untuk ${res.data.email}.`
    );
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const res = await registerStaffWithOtp({
      displayName: regName,
      username: regUsername,
      email: regEmail,
      role: regRole,
      password: regPassword,
      storeAuthCode: regStoreCode,
      otpCode: regOtp,
    });
    setBusy(false);
    if (!res.ok || !res.session) {
      triggerError(res.error || 'Pendaftaran gagal.');
      return;
    }
    setError('');
    soundFx.play('login');
    onLogin(res.session);
  };

  const handleResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const res = await resetPasswordWithOtp({
      email: resetEmail,
      otpCode: resetOtp,
      newPassword: resetNewPass,
    });
    setBusy(false);
    if (!res.ok) {
      triggerError(res.error || 'Reset kata sandi gagal.');
      return;
    }
    soundFx.play('pop');
    setMode('login');
    setUsername(resetEmail);
    setPassword('');
    setOtpDispatch(null);
    setResetOtp('');
    setResetNewPass('');
    setError('');
    setSuccessMsg('Kata sandi berhasil diperbarui. Silakan masuk menggunakan sandi baru.');
  };

  return (
    <div className="fixed inset-0 z-50 grid grid-cols-1 md:grid-cols-[1.05fr_1fr] bg-white overflow-y-auto">
      {/* Left Brand & Showcase Panel */}
      <div
        className="text-white p-6 md:p-12 flex flex-col justify-between gap-6"
        style={{
          background:
            'radial-gradient(circle at 20% 15%, rgba(126,207,184,.35), transparent 45%), radial-gradient(circle at 85% 90%, rgba(28,133,136,.45), transparent 50%), linear-gradient(150deg, #153d26, #0e4a38 55%, #2f8060)',
        }}
      >
        <div className="flex items-center gap-2.5 font-extrabold text-[17px] tracking-wide">
          <div className="w-9 h-9 rounded-[10px] bg-white text-[#0e4a38] grid place-items-center shrink-0">
            <Tent className="w-5 h-5" />
          </div>
          <span>PRATAMA OUTDOOR</span>
        </div>

        <div className="my-auto py-4">
          <h1
            className="font-extrabold leading-[1.15] text-[26px] md:text-[38px] mb-3 max-w-[14em]"
            style={{ textWrap: 'balance' }}
          >
            Sewa alat outdoor, tertata rapi.
          </h1>
          <p className="text-[#d5eee5] text-[14px] md:text-[15px] max-w-[32em] leading-relaxed">
            SewaGriya ERP · sistem POS kasir, verifikasi QR serah terima/pengembalian,
            rekomendasi paket AI, dan riwayat transaksi untuk staf @sewaalatoudoormanado.
          </p>
        </div>

        <div className="hidden md:grid grid-cols-4 gap-3">
          {HERO_THUMBNAILS.map((item, idx) => (
            <GearImage
              key={item.src}
              src={item.src}
              alt={item.alt}
              className={`w-full aspect-square object-cover rounded-2xl border-2 border-white/25 bg-[#082917] ${
                idx % 2 === 1 ? 'animate-float-slow-delay' : 'animate-float-slow'
              }`}
            />
          ))}
        </div>
      </div>

      {/* Right Auth Card */}
      <div className="grid place-items-center p-6 md:p-10 bg-white overflow-y-auto">
        <div className={`w-full max-w-[400px] ${shaking ? 'animate-shake' : ''}`}>
          {/* Auth Mode Switcher */}
          <div className="grid grid-cols-3 gap-1 p-1 rounded-[10px] bg-[#f4f8f6] border border-[#dde8e3] mb-5">
            <button
              type="button"
              onClick={() => switchMode('login')}
              className={`py-2 px-2 rounded-[8px] text-[12.5px] font-bold transition cursor-pointer ${
                mode === 'login'
                  ? 'bg-white text-[#0e4a38] shadow-xs'
                  : 'text-[#6c7673] hover:text-[#12261d]'
              }`}
            >
              Masuk
            </button>
            <button
              type="button"
              onClick={() => switchMode('register')}
              className={`py-2 px-2 rounded-[8px] text-[12.5px] font-bold transition cursor-pointer inline-flex items-center justify-center gap-1 ${
                mode === 'register'
                  ? 'bg-white text-[#0e4a38] shadow-xs'
                  : 'text-[#6c7673] hover:text-[#12261d]'
              }`}
            >
              <UserPlus className="w-3.5 h-3.5" />
              Daftar Akun
            </button>
            <button
              type="button"
              onClick={() => switchMode('reset')}
              className={`py-2 px-2 rounded-[8px] text-[12.5px] font-bold transition cursor-pointer inline-flex items-center justify-center gap-1 ${
                mode === 'reset'
                  ? 'bg-white text-[#0e4a38] shadow-xs'
                  : 'text-[#6c7673] hover:text-[#12261d]'
              }`}
            >
              <KeyRound className="w-3.5 h-3.5" />
              Lupa Sandi
            </button>
          </div>

          {successMsg && (
            <div
              role="status"
              className="mb-3.5 p-2.5 rounded-[10px] bg-[#e4f3ed] border border-[#7ecfb8] text-[#0e4a38] text-[12.5px] font-semibold flex items-start gap-2"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{successMsg}</span>
            </div>
          )}

          {mode === 'login' && (
            <>
              <h2 className="text-[22px] font-extrabold text-[#12261d] m-0">Masuk Sistem Toko</h2>
              <p className="text-[#6c7673] text-[13.5px] mt-1 mb-4">
                Gunakan akun staf internal Pratama Outdoor Manado (Kasir / Pemilik).
              </p>

              <form onSubmit={handleLoginSubmit} className="space-y-3.5">
                <div>
                  <label
                    htmlFor="login-username"
                    className="block text-[12px] font-semibold text-[#6c7673] mb-1.5"
                  >
                    Username atau Email
                  </label>
                  <input
                    id="login-username"
                    type="text"
                    autoComplete="username"
                    placeholder="kasir / pemilik"
                    value={username}
                    onChange={(e) => {
                      soundFx.play('key');
                      setUsername(e.target.value);
                    }}
                    className="w-full rounded-[10px] border border-[#dde8e3] bg-white px-3 py-2.5 text-[14px] text-[#12261d] outline-none focus:border-[#2f8060] focus:ring-3 focus:ring-[#e4f3ed]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="login-password"
                    className="block text-[12px] font-semibold text-[#6c7673] mb-1.5"
                  >
                    Kata sandi
                  </label>
                  <div className="relative">
                    <input
                      id="login-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      placeholder="••••••••"
                      value={password}
                      onChange={(e) => {
                        soundFx.play('key');
                        setPassword(e.target.value);
                      }}
                      className="w-full rounded-[10px] border border-[#dde8e3] bg-white px-3 py-2.5 pr-16 text-[14px] text-[#12261d] outline-none focus:border-[#2f8060] focus:ring-3 focus:ring-[#e4f3ed]"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        soundFx.play('tap');
                        setShowPassword((prev) => !prev);
                      }}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 px-2 py-1 text-[12px] font-semibold text-[#6c7673] hover:text-[#12261d] inline-flex items-center gap-1 cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      {showPassword ? 'Tutup' : 'Lihat'}
                    </button>
                  </div>
                </div>

                {error && (
                  <p role="alert" className="text-[12.5px] font-semibold text-[#b91c1c] m-0">
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-2.5 px-4 rounded-[10px] font-bold text-white cursor-pointer transition hover:brightness-95 disabled:opacity-60"
                  style={{ background: 'linear-gradient(135deg, #2a7a5a, #44a585)' }}
                >
                  Masuk
                </button>
              </form>

              <div className="mt-5 pt-4 border-t border-dashed border-[#dde8e3]">
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="text-[11.5px] font-bold uppercase tracking-wider text-[#92400e]">
                    Masuk Demo (Simulasi Terpisah)
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => quickLogin('kasir')}
                    className="py-2 px-3 rounded-[10px] bg-[#fef3c7] border border-[#fde68a] text-[#92400e] font-bold text-[12.5px] hover:brightness-95 transition cursor-pointer whitespace-nowrap"
                  >
                    Demo Kasir
                  </button>
                  <button
                    type="button"
                    onClick={() => quickLogin('pemilik')}
                    className="py-2 px-3 rounded-[10px] bg-[#f4f8f6] border border-[#dde8e3] text-[#12261d] font-bold text-[12.5px] hover:bg-[#e4f3ed] transition cursor-pointer whitespace-nowrap"
                  >
                    Demo Pemilik
                  </button>
                </div>
                <p className="text-[11px] text-[#6c7673] mt-2 mb-0 leading-relaxed">
                  Mode Demo berjalan terpisah di memori sementara dan tidak menyentuh data asli toko.
                </p>
              </div>
            </>
          )}

          {mode === 'register' && (
            <>
              <h2 className="text-[20px] font-extrabold text-[#12261d] m-0">
                Daftar Akun Staf Baru
              </h2>
              <p className="text-[#6c7673] text-[13px] mt-1 mb-3.5">
                Wajib verifikasi kode OTP email 6-digit dan Kode Otorisasi Toko (default:{' '}
                <span className="font-mono-num font-bold text-[#0e4a38]">PRATAMA-MANADO</span>).
              </p>

              <form onSubmit={handleRegisterSubmit} className="space-y-2.5">
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label
                      htmlFor="reg-name"
                      className="block text-[11.5px] font-semibold text-[#6c7673] mb-1"
                    >
                      Nama Lengkap
                    </label>
                    <input
                      id="reg-name"
                      type="text"
                      required
                      placeholder="mis. Rini Kasir"
                      value={regName}
                      onChange={(e) => setRegName(e.target.value)}
                      className="w-full rounded-[9px] border border-[#dde8e3] px-2.5 py-2 text-[13px] outline-none focus:border-[#2f8060]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="reg-username"
                      className="block text-[11.5px] font-semibold text-[#6c7673] mb-1"
                    >
                      Username Login
                    </label>
                    <input
                      id="reg-username"
                      type="text"
                      required
                      placeholder="mis. rini.kasir"
                      value={regUsername}
                      onChange={(e) => setRegUsername(e.target.value)}
                      className="w-full rounded-[9px] border border-[#dde8e3] px-2.5 py-2 text-[13px] outline-none focus:border-[#2f8060]"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="reg-email"
                    className="block text-[11.5px] font-semibold text-[#6c7673] mb-1"
                  >
                    Email Aktif (Untuk Kode OTP)
                  </label>
                  <div className="flex gap-1.5">
                    <input
                      id="reg-email"
                      type="email"
                      required
                      placeholder="nama@email.com"
                      value={regEmail}
                      onChange={(e) => setRegEmail(e.target.value)}
                      className="flex-1 rounded-[9px] border border-[#dde8e3] px-2.5 py-2 text-[13px] outline-none focus:border-[#2f8060]"
                    />
                    <button
                      type="button"
                      disabled={busy || cooldownSec > 0}
                      onClick={() => void handleSendOtp('register')}
                      className="px-3 py-2 rounded-[9px] bg-[#e4f3ed] text-[#0e4a38] font-bold text-[12px] inline-flex items-center gap-1 hover:bg-[#d2ece1] disabled:opacity-60 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Mail className="w-3.5 h-3.5" />
                      {cooldownSec > 0 ? `${cooldownSec}d` : otpDispatch ? 'Kirim Ulang' : 'Kirim OTP'}
                    </button>
                  </div>
                </div>

                {otpDispatch?.mode === 'local_inbox' && otpDispatch.purpose === 'register' && (
                  <div className="p-2.5 rounded-[10px] bg-[#f4f8f6] border border-[#7ecfb8] text-[12px]">
                    <div className="font-bold text-[#0e4a38] flex items-center gap-1.5">
                      <Mail className="w-3.5 h-3.5" />
                      Kotak Masuk Email OTP (Simulasi Lokal / Non-SMTP)
                    </div>
                    <p className="text-[#6c7673] mt-0.5 mb-1">
                      Subjek: <span className="text-[#12261d]">{otpDispatch.subject}</span>
                    </p>
                    <div className="font-mono-num font-extrabold text-[16px] tracking-[0.2em] text-[#0e4a38]">
                      {otpDispatch.previewCode}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label
                      htmlFor="reg-otp"
                      className="block text-[11.5px] font-semibold text-[#6c7673] mb-1"
                    >
                      Kode OTP (6 Digit)
                    </label>
                    <input
                      id="reg-otp"
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      required
                      placeholder="123456"
                      value={regOtp}
                      onChange={(e) => setRegOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      className="w-full rounded-[9px] border border-[#dde8e3] px-2.5 py-2 text-[13px] font-mono-num tracking-widest outline-none focus:border-[#2f8060]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="reg-role"
                      className="block text-[11.5px] font-semibold text-[#6c7673] mb-1"
                    >
                      Peran Staf
                    </label>
                    <select
                      id="reg-role"
                      value={regRole}
                      onChange={(e) => setRegRole(e.target.value as UserRole)}
                      className="w-full rounded-[9px] border border-[#dde8e3] px-2.5 py-2 text-[13px] outline-none focus:border-[#2f8060]"
                    >
                      <option value="kasir">Kasir</option>
                      <option value="pemilik">Pemilik Toko</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label
                      htmlFor="reg-pass"
                      className="block text-[11.5px] font-semibold text-[#6c7673] mb-1"
                    >
                      Kata Sandi (min. 6)
                    </label>
                    <input
                      id="reg-pass"
                      type="password"
                      required
                      placeholder="••••••"
                      value={regPassword}
                      onChange={(e) => setRegPassword(e.target.value)}
                      className="w-full rounded-[9px] border border-[#dde8e3] px-2.5 py-2 text-[13px] outline-none focus:border-[#2f8060]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="reg-store-code"
                      className="block text-[11.5px] font-semibold text-[#6c7673] mb-1"
                    >
                      Kode Otorisasi Toko
                    </label>
                    <input
                      id="reg-store-code"
                      type="text"
                      required
                      placeholder="PRATAMA-MANADO"
                      value={regStoreCode}
                      onChange={(e) => setRegStoreCode(e.target.value)}
                      className="w-full rounded-[9px] border border-[#dde8e3] px-2.5 py-2 text-[13px] font-mono-num outline-none focus:border-[#2f8060]"
                    />
                  </div>
                </div>

                {error && (
                  <p role="alert" className="text-[12.5px] font-semibold text-[#b91c1c] m-0">
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-2.5 px-4 rounded-[10px] font-bold text-white cursor-pointer transition hover:brightness-95 disabled:opacity-60 inline-flex items-center justify-center gap-1.5"
                  style={{ background: 'linear-gradient(135deg, #2a7a5a, #44a585)' }}
                >
                  <ShieldCheck className="w-4 h-4" />
                  Verifikasi OTP &amp; Buat Akun
                </button>
              </form>
            </>
          )}

          {mode === 'reset' && (
            <>
              <h2 className="text-[20px] font-extrabold text-[#12261d] m-0">
                Reset Kata Sandi via OTP
              </h2>
              <p className="text-[#6c7673] text-[13px] mt-1 mb-3.5">
                Masukkan email akun staf terdaftar untuk menerima kode OTP verifikasi.
              </p>

              <form onSubmit={handleResetSubmit} className="space-y-3">
                <div>
                  <label
                    htmlFor="reset-email"
                    className="block text-[12px] font-semibold text-[#6c7673] mb-1"
                  >
                    Email Akun Terdaftar
                  </label>
                  <div className="flex gap-1.5">
                    <input
                      id="reset-email"
                      type="email"
                      required
                      placeholder="kasir@pratamaoutdoor.id"
                      value={resetEmail}
                      onChange={(e) => setResetEmail(e.target.value)}
                      className="flex-1 rounded-[9px] border border-[#dde8e3] px-2.5 py-2 text-[13px] outline-none focus:border-[#2f8060]"
                    />
                    <button
                      type="button"
                      disabled={busy || cooldownSec > 0}
                      onClick={() => void handleSendOtp('reset')}
                      className="px-3 py-2 rounded-[9px] bg-[#e4f3ed] text-[#0e4a38] font-bold text-[12px] inline-flex items-center gap-1 hover:bg-[#d2ece1] disabled:opacity-60 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Mail className="w-3.5 h-3.5" />
                      {cooldownSec > 0 ? `${cooldownSec}d` : otpDispatch ? 'Kirim Ulang' : 'Kirim OTP'}
                    </button>
                  </div>
                </div>

                {otpDispatch?.mode === 'local_inbox' && otpDispatch.purpose === 'reset' && (
                  <div className="p-2.5 rounded-[10px] bg-[#f4f8f6] border border-[#7ecfb8] text-[12px]">
                    <div className="font-bold text-[#0e4a38]">Kotak Masuk Email OTP</div>
                    <div className="font-mono-num font-extrabold text-[16px] tracking-[0.2em] text-[#0e4a38] mt-1">
                      {otpDispatch.previewCode}
                    </div>
                  </div>
                )}

                <div>
                  <label
                    htmlFor="reset-otp"
                    className="block text-[12px] font-semibold text-[#6c7673] mb-1"
                  >
                    Kode OTP (6 Digit)
                  </label>
                  <input
                    id="reset-otp"
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    required
                    placeholder="123456"
                    value={resetOtp}
                    onChange={(e) => setResetOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    className="w-full rounded-[9px] border border-[#dde8e3] px-2.5 py-2 text-[13px] font-mono-num tracking-widest outline-none focus:border-[#2f8060]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="reset-new-pass"
                    className="block text-[12px] font-semibold text-[#6c7673] mb-1"
                  >
                    Kata Sandi Baru (min. 6 karakter)
                  </label>
                  <input
                    id="reset-new-pass"
                    type="password"
                    required
                    placeholder="••••••"
                    value={resetNewPass}
                    onChange={(e) => setResetNewPass(e.target.value)}
                    className="w-full rounded-[9px] border border-[#dde8e3] px-2.5 py-2 text-[13px] outline-none focus:border-[#2f8060]"
                  />
                </div>

                {error && (
                  <p role="alert" className="text-[12.5px] font-semibold text-[#b91c1c] m-0">
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-2.5 px-4 rounded-[10px] font-bold text-white cursor-pointer transition hover:brightness-95 disabled:opacity-60"
                  style={{ background: 'linear-gradient(135deg, #2a7a5a, #44a585)' }}
                >
                  Simpan Kata Sandi Baru
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
