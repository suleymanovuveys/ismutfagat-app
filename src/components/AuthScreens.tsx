import React, { useState } from 'react';
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  updateProfile,
} from 'firebase/auth';
import { ArrowLeft, Check, ExternalLink, Eye, EyeOff, Globe, KeyRound, Mail, ShieldCheck } from 'lucide-react';
import { auth, googleProvider } from '../lib/firebase';
import { type AppLang, t } from '../lib/i18n';
import { checkPasswordStrength } from '../lib/securityAudit';
import { recordLoginSecurityCheck } from '../lib/securityService';
import {
  loginWithRecoveryCode,
  type RecoverySessionInfo,
} from '../lib/accountRecoveryClient';
import {
  formatUmailPreview,
  loginUmail,
  registerUmail,
} from '../lib/umailClient';
import { QaimzekiLogo } from './QaimzekiLogo';
import { UmailLogo } from './UmailLogo';

type AuthStep = 'welcome' | 'umail' | 'login' | 'register' | 'reset' | 'recovery';

interface AuthScreensProps {
  lang: AppLang;
  onOpenLanguage: () => void;
  onSuccess: () => void;
  onRecoverySuccess?: (session: RecoverySessionInfo) => void;
  onClose?: () => void;
}

export const AuthScreens: React.FC<AuthScreensProps> = ({
  lang,
  onOpenLanguage,
  onSuccess,
  onRecoverySuccess,
  onClose,
}) => {
  const s = t(lang);
  const [step, setStep] = useState<AuthStep>('welcome');
  const [showPw, setShowPw] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [recoveryCode, setRecoveryCode] = useState('');
  const [agreed, setAgreed] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [umailMode, setUmailMode] = useState<'login' | 'register'>('login');
  const [umailHandle, setUmailHandle] = useState('');
  const [umailPassword, setUmailPassword] = useState('');
  const [umailName, setUmailName] = useState('');

  const pwStrength = password ? checkPasswordStrength(password) : null;

  const handleGoogle = async () => {
    setBusy(true);
    setNotice('');
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const check = await recordLoginSecurityCheck(cred.user);
      if (check.suspicious && check.warnings.length > 0) {
        setNotice(`Təhlükəsizlik xəbərdarlığı: ${check.warnings[0]}`);
      }
      onSuccess();
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      const msg = err instanceof Error ? err.message : '';
      if (
        code === 'auth/popup-blocked' ||
        code === 'auth/operation-not-supported-in-this-environment'
      ) {
        try {
          await signInWithRedirect(auth, googleProvider);
          return;
        } catch {
          setNotice('Mobil brauzerdə Google girişi açıla bilmədi. Zəhmət olmasa Chrome brauzerindən yoxlayın.');
        }
      } else {
        setNotice(
          msg.includes('popup-closed') || code === 'auth/popup-closed-by-user'
            ? 'Google pəncərəsi tamamlanmadan bağlandı.'
            : code === 'auth/unauthorized-domain'
              ? 'Bu domen Firebase Auth siyahısında təsdiqlənməyib. Zəhmət olmasa Firebase Console → Authentication → Settings → Authorized domains bölməsinə əlavə edin.'
              : 'Google ilə daxil olmaq alınmadı. Yenidən cəhd edin.'
        );
      }
    } finally {
      setBusy(false);
    }
  };

  const mapAuthError = (code: string): string => {
    switch (code) {
      case 'auth/email-already-in-use':
        return 'Bu e-poçt ünvanı ilə artıq hesab var. "Daxil ol" bölməsindən girin.';
      case 'auth/invalid-email':
        return 'Daxil edilən e-poçt ünvanı düzgün deyil.';
      case 'auth/weak-password':
        return 'Şifrə çox zəifdir. Daha güclü şifrə seçin (ən azı 6 simvol).';
      case 'auth/invalid-credential':
      case 'auth/wrong-password':
      case 'auth/user-not-found':
        return 'E-poçt və ya şifrə yanlışdır.';
      case 'auth/too-many-requests':
        return 'Çox cəhd edildi. Bir neçə dəqiqə gözləyib yenidən yoxlayın.';
      case 'auth/operation-not-allowed':
        return 'E-poçt/şifrə ilə giriş hələ aktiv edilməyib. İndi "Google ilə davam et" düyməsi ilə dərhal hesab aça bilərsiniz.';
      default:
        return 'Əməliyyat alınmadı. "Google ilə davam et" düyməsini sınayın və ya bir az sonra yenidən yoxlayın.';
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const cleanEmail = email.trim();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setNotice('Zəhmət olmasa düzgün e-poçt ünvanı yazın.');
      return;
    }

    if (step === 'reset') {
      setBusy(true);
      setNotice('');
      try {
        await sendPasswordResetEmail(auth, cleanEmail);
        setNotice('Əgər bu e-poçt qeydiyyatdadırsa, şifrə yeniləmə linki göndərildi.');
      } catch (err) {
        const code = (err as { code?: string })?.code || '';
        setNotice(
          code === 'auth/operation-not-allowed'
            ? 'Şifrə bərpası üçün Google Hesab Bərpası linkindən və ya bərpa kodundan istifadə edin.'
            : 'Məxfilik üçün e-poçtun mövcudluğu açıqlanmır. Google hesabı ilə daxil olmusunuzsa, aşağıdakı Google Hesab Bərpası linkindən istifadə edin.'
        );
      } finally {
        setBusy(false);
      }
      return;
    }

    if (step === 'register') {
      if (!agreed) {
        setNotice('Davam etmək üçün istifadə şərtlərini təsdiqləyin.');
        return;
      }
      if (!name.trim()) {
        setNotice('Zəhmət olmasa adınızı yazın.');
        return;
      }
      if (pwStrength && pwStrength.level !== 'safe') {
        setNotice(
          `Şifrə qaydası: təhlükəsizlik üçün ${pwStrength.missing.join(', ')} tələb olunur.`
        );
        return;
      }
      setBusy(true);
      setNotice('');
      try {
        const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
        await updateProfile(cred.user, {
          displayName: name.trim().slice(0, 60),
        });
        try {
          await sendEmailVerification(cred.user);
        } catch {
          // ignore email sending rate limit
        }
        setNotice(
          'Hesabınız yaradıldı! E-poçtunuza təsdiq linki göndərildi. Təsdiqlədikdən sonra video, şəkil və mesaj paylaşa biləcəksiniz.'
        );
        onSuccess();
      } catch (err) {
        const code = (err as { code?: string })?.code || '';
        setNotice(mapAuthError(code));
      } finally {
        setBusy(false);
      }
      return;
    }

    // Login with email & password
    if (!password) {
      setNotice('Zəhmət olmasa şifrənizi yazın.');
      return;
    }
    setBusy(true);
    setNotice('');
    try {
      const cred = await signInWithEmailAndPassword(auth, cleanEmail, password);
      await recordLoginSecurityCheck(cred.user);
      if (!cred.user.emailVerified) {
        try {
          await sendEmailVerification(cred.user);
        } catch {
          // ignore
        }
        setNotice(
          'Daxil oldunuz. Paylaşım və mesajlaşma üçün e-poçtunuzdakı təsdiq linkinə bir dəfə klikləyin.'
        );
      }
      onSuccess();
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      setNotice(mapAuthError(code));
    } finally {
      setBusy(false);
    }
  };

  const handleRecoverySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recoveryCode.trim()) {
      setNotice('Bərpa kodunu daxil edin (məs: 4821 KMRT).');
      return;
    }
    setBusy(true);
    setNotice('');
    const res = await loginWithRecoveryCode({
      email: email.trim(),
      code: recoveryCode,
    });
    setBusy(false);
    if (!res.ok) {
      setNotice(res.message);
      return;
    }
    if (onRecoverySuccess) {
      onRecoverySuccess(res.session);
    } else {
      onSuccess();
    }
  };

  const handleUmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const local = formatUmailPreview(umailHandle);
    if (local.length < 2) {
      setNotice('Umail adı ən azı 2 simvol olmalıdır (məs: uveys).');
      return;
    }
    if (umailPassword.length < 4) {
      setNotice('Şifrə ən azı 4 simvol olmalıdır.');
      return;
    }
    setBusy(true);
    setNotice('');
    const umail = `${local}@umail.com`;
    const res =
      umailMode === 'register'
        ? await registerUmail({
            umail,
            password: umailPassword,
            displayName: umailName.trim() || local,
          })
        : await loginUmail({
            umail,
            password: umailPassword,
          });
    setBusy(false);
    if (!res.ok) {
      setNotice(res.message);
      return;
    }
    if (onRecoverySuccess) {
      onRecoverySuccess(res.session);
    } else {
      onSuccess();
    }
  };

  if (step === 'welcome') {
    return (
      <div className="fixed inset-0 z-50 bg-[#0a0e17] text-[#f5f7fb] flex flex-col justify-between p-6 max-w-md mx-auto sm:my-6 sm:rounded-[28px] sm:border sm:border-white/10 overflow-hidden">
        {/* Ambient soft blue top glow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-16 left-1/2 -translate-x-1/2 w-64 h-64 rounded-full bg-[#0ea5e9]/18 blur-3xl"
        />

        <div className="relative flex items-center justify-between">
          {onClose ? (
            <button
              onClick={onClose}
              aria-label="Back"
              className="min-h-[40px] min-w-[40px] flex items-center justify-center text-[#9aa4b5] hover:text-white cursor-pointer"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
          ) : (
            <span />
          )}
          <button
            onClick={onOpenLanguage}
            className="min-h-[34px] px-3 rounded-full bg-[#151d2e] border border-white/10 text-xs font-medium text-[#d8e0ef] flex items-center gap-1.5 cursor-pointer"
          >
            <Globe className="w-3.5 h-3.5 text-[#38bdf8]" />
            <span>{lang.toUpperCase()}</span>
          </button>
        </div>

        <div className="relative flex flex-col items-center text-center gap-4 my-auto py-8">
          <QaimzekiLogo size={88} />
          <div className="space-y-1.5">
            <h1 className="font-display text-3xl font-bold tracking-tight text-white">ismutfagat</h1>
            <p className="text-sm text-[#8b95a7] max-w-[230px] leading-relaxed">{s.tagline}</p>
          </div>
        </div>

        <div className="relative space-y-2.5 pb-2">
          <button
            onClick={() => {
              setNotice('');
              setUmailMode('login');
              setStep('umail');
            }}
            className="w-full min-h-[48px] rounded-2xl qz-blue-btn text-white text-sm font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer"
          >
            <UmailLogo size={22} />
            <span>Umail ilə daxil ol (@umail.com)</span>
          </button>
          <button
            onClick={() => {
              setNotice('');
              setStep('login');
            }}
            className="w-full min-h-[46px] rounded-2xl bg-[#161e2e] border border-white/10 text-[#f5f7fb] text-sm font-semibold hover:bg-[#1e283d] transition-colors cursor-pointer"
          >
            E-poçt və şifrə ilə daxil ol
          </button>
          <button
            onClick={() => {
              setNotice('');
              setUmailMode('register');
              setStep('umail');
            }}
            className="w-full min-h-[46px] rounded-2xl bg-[#131a28] border border-white/10 text-[#dbe4f0] text-sm font-semibold hover:bg-[#1e283d] transition-colors cursor-pointer"
          >
            Yeni Umail yarat (kodsuz, sadə)
          </button>

          <div className="flex items-center gap-3 text-[11px] text-[#64748b] pt-1">
            <span className="h-px flex-1 bg-white/10" />
            <span>və ya (istəyə bağlı)</span>
            <span className="h-px flex-1 bg-white/10" />
          </div>

          <button
            type="button"
            onClick={handleGoogle}
            disabled={busy}
            className="w-full min-h-[46px] rounded-2xl bg-[#131a28] border border-white/12 text-white text-sm font-semibold hover:bg-[#1a2336] flex items-center justify-center gap-2.5 disabled:opacity-50 cursor-pointer"
          >
            <span className="w-5 h-5 rounded-full bg-white text-[#0f172a] font-bold text-xs flex items-center justify-center">
              G
            </span>
            <span>{busy ? '...' : s.continueGoogle}</span>
          </button>

          <p className="text-[11px] text-center text-[#6f7b91] pt-1 leading-relaxed">
            Google ilə giriş istəyə bağlıdır — istəyən e-poçt və şifrə ilə də daxil ola bilər.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 bg-[#0a0e17] text-[#f5f7fb] flex flex-col justify-between p-6 max-w-md mx-auto sm:my-6 sm:rounded-[28px] sm:border sm:border-white/10 overflow-y-auto">
      <div className="space-y-6">
        <button
          onClick={() => {
            setNotice('');
            setStep(step === 'reset' || step === 'recovery' ? 'login' : 'welcome');
          }}
          aria-label="Back"
          className="min-h-[40px] min-w-[40px] -ml-2 flex items-center justify-center text-[#cbd5e1] hover:text-white cursor-pointer"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>

        {step === 'umail' ? (
          <div className="space-y-5 pt-2">
            <div className="flex justify-center">
              <UmailLogo size={72} className="shadow-xl shadow-sky-500/20 rounded-[20px]" />
            </div>
            <div className="text-center space-y-1">
              <h1 className="font-display text-2xl font-bold text-white">Umail</h1>
              <p className="text-xs text-[#8b95a7] max-w-xs mx-auto">
                Sadə @umail.com və şifrə — təsdiq kodu yoxdur. Məktublar Ayarlar → Umail bölməsinə düşür.
              </p>
            </div>

            <div className="grid grid-cols-2 p-1 rounded-xl bg-[#131a28] border border-white/10">
              <button
                type="button"
                onClick={() => {
                  setNotice('');
                  setUmailMode('login');
                }}
                className={`min-h-[38px] rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  umailMode === 'login' ? 'bg-[#2563eb] text-white' : 'text-[#9aa4b5] hover:text-white'
                }`}
              >
                Daxil ol
              </button>
              <button
                type="button"
                onClick={() => {
                  setNotice('');
                  setUmailMode('register');
                }}
                className={`min-h-[38px] rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  umailMode === 'register' ? 'bg-[#2563eb] text-white' : 'text-[#9aa4b5] hover:text-white'
                }`}
              >
                Yeni Umail yarat
              </button>
            </div>

            <form onSubmit={handleUmailSubmit} className="space-y-4">
              {umailMode === 'register' && (
                <div className="space-y-1.5">
                  <label className="text-xs text-[#8b95a7]">Adınız (istəyə bağlı)</label>
                  <input
                    value={umailName}
                    onChange={(e) => setUmailName(e.target.value)}
                    placeholder="Məs: Uveys"
                    maxLength={60}
                    className="w-full min-h-[48px] px-4 rounded-xl bg-[#131a28] border border-white/10 text-sm text-white placeholder:text-[#64748b] focus:outline-none focus:border-[#38bdf8]"
                  />
                </div>
              )}

              <div className="space-y-1.5">
                <label className="text-xs text-[#8b95a7]">Umail ünvanı</label>
                <div className="flex items-center rounded-xl bg-[#131a28] border border-[#2f7cf6]/60 focus-within:border-[#38bdf8] overflow-hidden">
                  <input
                    required
                    value={umailHandle}
                    onChange={(e) => setUmailHandle(formatUmailPreview(e.target.value))}
                    placeholder="uveys"
                    autoCapitalize="none"
                    autoCorrect="off"
                    className="flex-1 min-w-0 min-h-[48px] px-4 bg-transparent text-sm text-white placeholder:text-[#64748b] focus:outline-none"
                  />
                  <span className="px-3.5 py-2 text-xs font-semibold text-[#38bdf8] bg-white/[0.04] border-l border-white/10 shrink-0">
                    @umail.com
                  </span>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs text-[#8b95a7]">Şifrə (sadə, min. 4 simvol)</label>
                <div className="relative">
                  <input
                    required
                    type={showPw ? 'text' : 'password'}
                    value={umailPassword}
                    onChange={(e) => setUmailPassword(e.target.value)}
                    placeholder="••••"
                    minLength={4}
                    maxLength={64}
                    className="w-full min-h-[48px] px-4 pr-11 rounded-xl bg-[#131a28] border border-white/10 text-sm text-white placeholder:text-[#64748b] focus:outline-none focus:border-[#38bdf8]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPw((v) => !v)}
                    aria-label="Toggle password"
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#8b95a7] hover:text-white cursor-pointer"
                  >
                    {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {notice && (
                <p className="text-xs text-rose-200 bg-rose-500/10 border border-rose-500/25 rounded-xl p-3 leading-relaxed">
                  {notice}
                </p>
              )}

              <button
                type="submit"
                disabled={busy}
                className="w-full min-h-[48px] rounded-2xl qz-blue-btn text-white text-sm font-semibold cursor-pointer disabled:opacity-50"
              >
                {busy
                  ? 'Gözləyin...'
                  : umailMode === 'register'
                    ? 'Umail yarat və daxil ol'
                    : 'Umail ilə daxil ol'}
              </button>
            </form>
          </div>
        ) : step === 'recovery' ? (
          <div className="space-y-5 pt-2">
            <div className="w-16 h-16 rounded-full bg-[#161e2e] border border-white/10 mx-auto flex items-center justify-center text-[#38bdf8]">
              <KeyRound className="w-7 h-7" />
            </div>
            <div className="text-center space-y-1.5">
              <h1 className="font-display text-2xl font-bold text-white">Kodla daxil ol</h1>
              <p className="text-sm text-[#8b95a7] max-w-xs mx-auto">
                Şifrəni unutdunuzsa və ya Gmail olmadan girmək istəyirsinizsə, 4 rəqəm və 4 hərfdən ibarət bərpa kodunuzu yazın.
              </p>
            </div>
            <form onSubmit={handleRecoverySubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs text-[#8b95a7]">Gmail / e-poçt (istəyə bağlı)</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="ad.soyad@gmail.com"
                  className="w-full min-h-[48px] px-4 rounded-xl bg-[#131a28] border border-white/10 text-sm text-white placeholder:text-[#64748b] focus:outline-none focus:border-[#38bdf8]"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs text-[#8b95a7]">Bərpa kodu (4 rəqəm + 4 hərf)</label>
                <input
                  required
                  value={recoveryCode}
                  onChange={(e) => setRecoveryCode(e.target.value.toUpperCase().slice(0, 12))}
                  placeholder="4821 KMRT"
                  autoComplete="one-time-code"
                  className="w-full min-h-[48px] px-4 rounded-xl bg-[#131a28] border border-[#2f7cf6]/60 font-mono text-base tracking-[0.14em] text-white placeholder:text-[#64748b] focus:outline-none focus:border-[#38bdf8]"
                />
              </div>
              {notice && (
                <p className="text-xs text-rose-200 bg-rose-500/10 border border-rose-500/25 rounded-xl p-3 leading-relaxed">
                  {notice}
                </p>
              )}
              <button
                type="submit"
                disabled={busy}
                className="w-full min-h-[48px] rounded-2xl qz-blue-btn text-white text-sm font-semibold cursor-pointer disabled:opacity-50"
              >
                {busy ? 'Yoxlanılır...' : 'Kodla daxil ol'}
              </button>
              <p className="text-[11px] text-center text-[#6f7b91]">
                Təhlükəsizlik üçün 5 səhv cəhddən sonra giriş 15 dəqiqəlik bloklanır.
              </p>
            </form>
          </div>
        ) : step === 'reset' ? (
          <div className="space-y-5 pt-4">
            <div className="w-16 h-16 rounded-full bg-[#161e2e] border border-white/10 mx-auto flex items-center justify-center text-[#e2e8f0]">
              <Mail className="w-7 h-7" />
            </div>
            <div className="text-center space-y-1.5">
              <h1 className="font-display text-2xl font-bold text-white">{s.resetTitle}</h1>
              <p className="text-sm text-[#8b95a7] max-w-xs mx-auto">{s.resetSub}</p>
            </div>
            <form onSubmit={handleEmailSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs text-[#8b95a7]">{s.email}</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="uveys@mail.com"
                  className="w-full min-h-[48px] px-4 rounded-xl bg-[#131a28] border border-[#2f7cf6]/60 text-sm text-white placeholder:text-[#64748b] focus:outline-none focus:border-[#38bdf8]"
                />
              </div>
              {notice && (
                <p className="text-xs text-[#cbd5e1] bg-[#161e2e] border border-white/10 rounded-xl p-3">
                  {notice}
                </p>
              )}
              <button
                type="submit"
                className="w-full min-h-[48px] rounded-2xl qz-blue-btn text-white text-sm font-semibold cursor-pointer"
              >
                {s.sendLink}
              </button>
              <button
                type="button"
                onClick={() => {
                  setNotice('');
                  setStep('recovery');
                }}
                className="w-full min-h-[46px] rounded-2xl bg-[#131a28] border border-[#2f7cf6]/45 text-white text-sm font-semibold flex items-center justify-center gap-2 hover:bg-[#1a2336] cursor-pointer"
              >
                <KeyRound className="w-4 h-4 text-[#38bdf8]" />
                <span>Kodla daxil ol</span>
              </button>
              <a
                href="https://accounts.google.com/signin/recovery"
                target="_blank"
                rel="noopener noreferrer"
                className="w-full min-h-[44px] rounded-2xl bg-[#131a28] border border-white/12 text-[#d8e0ef] text-xs font-semibold flex items-center justify-center gap-2 hover:bg-[#1a2336]"
              >
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
                <span>Google Hesab Bərpası</span>
                <ExternalLink className="w-3.5 h-3.5 text-[#8b95a7]" />
              </a>
            </form>
          </div>
        ) : step === 'login' ? (
          <div className="space-y-5">
            <div className="space-y-1">
              <h1 className="font-display text-2xl font-bold text-white">{s.welcomeBack}</h1>
              <p className="text-sm text-[#8b95a7]">{s.signInSubtitle}</p>
            </div>

            <form onSubmit={handleEmailSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs text-[#8b95a7]">{s.emailOrUsername}</label>
                <input
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="uveys@mail.com"
                  className="w-full min-h-[48px] px-4 rounded-xl bg-[#131a28] border border-[#2f7cf6]/60 text-sm text-white placeholder:text-[#64748b] focus:outline-none focus:border-[#38bdf8]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs text-[#8b95a7]">{s.password}</label>
                <div className="relative">
                  <input
                    type={showPw ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full min-h-[48px] px-4 pr-11 rounded-xl bg-[#131a28] border border-white/10 text-sm text-white placeholder:text-[#64748b] focus:outline-none focus:border-[#2f7cf6]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPw((v) => !v)}
                    aria-label="Toggle password"
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#8b95a7] hover:text-white cursor-pointer"
                  >
                    {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <div className="flex justify-end pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setNotice('');
                      setStep('reset');
                    }}
                    className="text-xs text-[#3b82f6] font-medium hover:underline cursor-pointer"
                  >
                    {s.forgotPassword}
                  </button>
                </div>
              </div>

              {notice && (
                <p className="text-xs text-[#cbd5e1] bg-[#161e2e] border border-white/10 rounded-xl p-3">
                  {notice}
                </p>
              )}

              <button
                type="submit"
                className="w-full min-h-[48px] rounded-2xl qz-blue-btn text-white text-sm font-semibold cursor-pointer"
              >
                {s.signIn}
              </button>
            </form>

            <button
              type="button"
              onClick={() => {
                setNotice('');
                setStep('recovery');
              }}
              className="w-full min-h-[46px] rounded-2xl bg-[#131a28] border border-[#2f7cf6]/45 text-white text-sm font-semibold flex items-center justify-center gap-2 hover:bg-[#1a2336] cursor-pointer"
            >
              <KeyRound className="w-4 h-4 text-[#38bdf8]" />
              <span>Kodla daxil ol</span>
            </button>

            <div className="flex items-center gap-3 text-xs text-[#64748b]">
              <span className="h-px flex-1 bg-white/10" />
              <span>{s.or}</span>
              <span className="h-px flex-1 bg-white/10" />
            </div>

            <button
              onClick={handleGoogle}
              disabled={busy}
              className="w-full min-h-[48px] rounded-2xl bg-[#131a28] border border-white/12 text-white text-sm font-semibold hover:bg-[#1a2336] flex items-center justify-center gap-2.5 disabled:opacity-50 cursor-pointer"
            >
              <span className="w-5 h-5 rounded-full bg-white text-[#0f172a] font-bold text-xs flex items-center justify-center">
                G
              </span>
              <span>{busy ? '...' : `${s.continueGoogle} (istəyə bağlı)`}</span>
            </button>
            <p className="text-[11px] text-center text-[#6f7b91]">
              Google düyməsi istəyə bağlıdır — yuxarıda e-poçt və şifrə ilə də daxil ola bilərsiniz.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="space-y-1">
              <h1 className="font-display text-2xl font-bold text-white">{s.createAccount}</h1>
              <p className="text-sm text-[#8b95a7]">{s.readyInSec}</p>
            </div>

            <form onSubmit={handleEmailSubmit} className="space-y-3.5">
              <div className="space-y-1">
                <label className="text-xs text-[#8b95a7]">{s.name}</label>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Uveys Suleymanov"
                  className="w-full min-h-[46px] px-4 rounded-xl bg-[#131a28] border border-white/10 text-sm text-white placeholder:text-[#64748b] focus:outline-none focus:border-[#2f7cf6]"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-[#8b95a7]">{s.username}</label>
                <div className="relative">
                  <input
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="@uveys"
                    className="w-full min-h-[46px] px-4 pr-10 rounded-xl bg-[#131a28] border border-white/10 text-sm text-white placeholder:text-[#64748b] focus:outline-none focus:border-[#2f7cf6]"
                  />
                  {username.length >= 2 && (
                    <Check className="w-4 h-4 text-emerald-400 absolute right-3 top-1/2 -translate-y-1/2" />
                  )}
                </div>
              </div>
              <div className="space-y-1">
                <label className="text-xs text-[#8b95a7]">{s.email}</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="uveys@mail.com"
                  className="w-full min-h-[46px] px-4 rounded-xl bg-[#131a28] border border-white/10 text-sm text-white placeholder:text-[#64748b] focus:outline-none focus:border-[#2f7cf6]"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-[#8b95a7]">{s.password}</label>
                <div className="relative">
                  <input
                    type={showPw ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full min-h-[46px] px-4 pr-11 rounded-xl bg-[#131a28] border border-white/10 text-sm text-white placeholder:text-[#64748b] focus:outline-none focus:border-[#2f7cf6]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPw((v) => !v)}
                    aria-label="Toggle password"
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#8b95a7] hover:text-white cursor-pointer"
                  >
                    {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {pwStrength && (
                  <p
                    className={`text-[11px] pt-0.5 ${
                      pwStrength.level === 'safe'
                        ? 'text-emerald-400'
                        : pwStrength.level === 'attention'
                          ? 'text-amber-400'
                          : 'text-rose-400'
                    }`}
                  >
                    {pwStrength.label} ({pwStrength.score}/5)
                    {pwStrength.missing.length > 0 ? ` — lazımdır: ${pwStrength.missing.join(', ')}` : ''}
                  </p>
                )}
              </div>

              <label className="flex items-center gap-2.5 text-xs text-[#9aa4b5] cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={agreed}
                  onChange={(e) => setAgreed(e.target.checked)}
                  className="accent-[#2563eb] w-4 h-4 rounded"
                />
                <span>{s.agreeTerms}</span>
              </label>

              {notice && (
                <p className="text-xs text-[#cbd5e1] bg-[#161e2e] border border-white/10 rounded-xl p-3">
                  {notice}
                </p>
              )}

              <button
                type="submit"
                className="w-full min-h-[48px] rounded-2xl qz-blue-btn text-white text-sm font-semibold cursor-pointer"
              >
                {s.register}
              </button>

              <button
                type="button"
                onClick={handleGoogle}
                disabled={busy}
                className="w-full min-h-[46px] rounded-2xl bg-[#131a28] border border-white/12 text-white text-sm font-medium hover:bg-[#1a2336] flex items-center justify-center gap-2 cursor-pointer"
              >
                <span className="w-5 h-5 rounded-full bg-white text-[#0f172a] font-bold text-xs flex items-center justify-center">
                  G
                </span>
                <span>{s.continueGoogle}</span>
              </button>
            </form>
          </div>
        )}
      </div>

      <div className="pt-6 text-center text-xs text-[#8b95a7]">
        {step === 'umail' ? (
          <button
            onClick={() => {
              setNotice('');
              setStep('welcome');
            }}
            className="text-[#3b82f6] font-medium hover:underline cursor-pointer"
          >
            ← Başqa giriş üsulu seç
          </button>
        ) : step === 'reset' || step === 'recovery' ? (
          <button
            onClick={() => {
              setNotice('');
              setStep('login');
            }}
            className="text-[#3b82f6] font-medium hover:underline cursor-pointer"
          >
            ← {s.backToLogin}
          </button>
        ) : step === 'login' ? (
          <>
            {s.noAccount}{' '}
            <button
              onClick={() => {
                setNotice('');
                setStep('register');
              }}
              className="text-[#3b82f6] font-semibold hover:underline cursor-pointer"
            >
              {s.register}
            </button>
          </>
        ) : (
          <>
            {s.haveAccount}{' '}
            <button
              onClick={() => {
                setNotice('');
                setStep('login');
              }}
              className="text-[#3b82f6] font-semibold hover:underline cursor-pointer"
            >
              {s.signIn}
            </button>
          </>
        )}
      </div>
    </div>
  );
};
