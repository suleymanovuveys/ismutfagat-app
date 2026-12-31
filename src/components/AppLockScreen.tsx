import React, { useState } from 'react';
import { ArrowLeft, Eye, EyeOff, Lock, RotateCcw, ShieldCheck } from 'lucide-react';
import {
  disableAppLock,
  markAppLockPromptSeen,
  setAppLockPasscode,
  verifyAppLockPasscode,
} from '../lib/appLock';
import { QaimzekiLogo } from './QaimzekiLogo';

interface AppLockScreenProps {
  onUnlock: () => void;
}

export const AppLockScreen: React.FC<AppLockScreenProps> = ({ onUnlock }) => {
  const [code, setCode] = useState('');
  const [showCode, setShowCode] = useState(false);
  const [error, setError] = useState('');
  const [checking, setChecking] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim() || checking) return;
    setError('');
    setChecking(true);
    try {
      const ok = await verifyAppLockPasscode(code);
      if (ok) {
        onUnlock();
      } else {
        setError('Daxil edilən şifrə/kod yanlışdır. Yenidən cəhd edin.');
        setCode('');
      }
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[120] bg-[#0a0e17] text-white flex items-center justify-center p-5">
      <div className="w-full max-w-sm rounded-3xl bg-[#121826] border border-white/10 p-6 space-y-5 shadow-2xl">
        <div className="flex flex-col items-center text-center space-y-3">
          <QaimzekiLogo size={56} />
          <div className="w-11 h-11 rounded-2xl bg-[#2563eb]/15 border border-[#38bdf8]/30 flex items-center justify-center text-[#38bdf8]">
            <Lock className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <h1 className="font-display text-xl font-bold text-white">ismutfagat kilidlidir</h1>
            <p className="text-xs text-[#8b95a7] leading-relaxed">
              Daxil olmaq üçün təyin etdiyiniz istəyə bağlı şifrəni və ya kodu yazın.
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="relative">
            <input
              type={showCode ? 'text' : 'password'}
              value={code}
              onChange={(e) => {
                setCode(e.target.value);
                if (error) setError('');
              }}
              placeholder="Şifrə / kod"
              autoFocus
              maxLength={16}
              autoComplete="current-password"
              className="w-full min-h-[46px] pl-4 pr-11 rounded-2xl bg-[#0a0e17] border border-white/12 text-sm text-white tracking-widest placeholder:tracking-normal placeholder:text-[#6f7b91] focus:outline-none focus:border-[#38bdf8]"
            />
            <button
              type="button"
              onClick={() => setShowCode((v) => !v)}
              aria-label={showCode ? 'Kodu gizlət' : 'Kodu göstər'}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-[#8b95a7] hover:text-white cursor-pointer"
            >
              {showCode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>

          {error && (
            <p className="text-xs text-rose-300 bg-rose-500/10 border border-rose-500/25 rounded-xl px-3 py-2">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={checking || code.trim().length < 4}
            className="w-full min-h-[46px] rounded-2xl qz-blue-btn text-white text-sm font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-45"
          >
            <ShieldCheck className="w-4 h-4" />
            <span>{checking ? 'Yoxlanılır...' : 'Daxil ol'}</span>
          </button>
        </form>

        {!confirmReset ? (
          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            className="w-full text-center text-xs text-[#8b95a7] hover:text-white cursor-pointer pt-1"
          >
            Şifrəni unutmusunuz?
          </button>
        ) : (
          <div className="rounded-2xl bg-[#0a0e17] border border-white/10 p-3.5 space-y-2.5">
            <p className="text-[11px] text-[#cbd5e1] leading-relaxed">
              Yalnız bu cihazdakı istəyə bağlı giriş kilidini sıfırlayıb ismutfagat-a şifrəsiz daxil olmaq istəyirsiniz? Hesabınız və videolarınız silinmir.
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="flex-1 min-h-[36px] rounded-xl bg-white/[0.08] text-xs font-semibold text-white cursor-pointer"
              >
                Ləğv et
              </button>
              <button
                type="button"
                onClick={() => {
                  disableAppLock();
                  onUnlock();
                }}
                className="flex-1 min-h-[36px] rounded-xl bg-amber-500 text-[#0a0e17] text-xs font-bold flex items-center justify-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Kilidi aç</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

interface AppLockSetupPromptProps {
  onDone: (enabled: boolean) => void;
}

export const AppLockSetupPrompt: React.FC<AppLockSetupPromptProps> = ({ onDone }) => {
  const [step, setStep] = useState<'ask' | 'create'>('ask');
  const [pin, setPin] = useState('');
  const [pinConfirm, setPinConfirm] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSkip = () => {
    markAppLockPromptSeen();
    onDone(false);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    const cleanPin = pin.trim();
    const cleanConfirm = pinConfirm.trim();
    if (cleanPin.length < 4 || cleanPin.length > 16) {
      setError('Şifrə ən azı 4, maksimum 16 simvol olmalıdır.');
      return;
    }
    if (cleanPin !== cleanConfirm) {
      setError('Daxil etdiyiniz şifrələr uyğun gəlmir.');
      return;
    }
    setError('');
    setSaving(true);
    try {
      const res = await setAppLockPasscode(cleanPin);
      if (!res.ok) {
        setError(res.message || 'Şifrə saxlanıla bilmədi.');
        return;
      }
      markAppLockPromptSeen();
      onDone(true);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[115] bg-[#0a0e17]/95 backdrop-blur-sm text-white flex items-center justify-center p-5">
      <div className="w-full max-w-sm rounded-3xl bg-[#121826] border border-white/10 p-6 space-y-5 shadow-2xl">
        <div className="flex flex-col items-center text-center space-y-3">
          <QaimzekiLogo size={56} />
          <div className="w-11 h-11 rounded-2xl bg-[#2563eb]/15 border border-[#38bdf8]/30 flex items-center justify-center text-[#38bdf8]">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div className="space-y-1.5">
            <h2 className="font-display text-lg font-bold text-white">
              {step === 'ask'
                ? 'Proqrama şifrə qoymaq istəyirsiniz?'
                : 'İstəyə bağlı şifrə təyin edin'}
            </h2>
            <p className="text-xs text-[#8b95a7] leading-relaxed">
              {step === 'ask'
                ? 'Bu funksiya tam istəyə bağlıdır. Şifrə qoysanız, ismutfagat-ı hər dəfə açanda soruşacaq. İstəmirsinizsə keçib dərhal daxil ola bilərsiniz.'
                : '4–16 simvollu şifrə və ya PIN yazın. Sonra Ayarlar bölməsindən istənilən vaxt dəyişə və ya söndürə bilərsiniz.'}
            </p>
          </div>
        </div>

        {step === 'ask' ? (
          <div className="space-y-2.5">
            <button
              type="button"
              onClick={() => {
                setError('');
                setStep('create');
              }}
              className="w-full min-h-[46px] rounded-2xl qz-blue-btn text-white text-sm font-bold flex items-center justify-center gap-2 cursor-pointer"
            >
              <Lock className="w-4 h-4" />
              <span>Bəli, şifrə qoy</span>
            </button>
            <button
              type="button"
              onClick={handleSkip}
              className="w-full min-h-[44px] rounded-2xl bg-white/[0.06] hover:bg-white/[0.1] border border-white/10 text-sm font-semibold text-[#cbd5e1] cursor-pointer"
            >
              İstəmirəm, şifrəsiz daxil ol
            </button>
            <p className="text-[11px] text-center text-[#6f7b91] pt-1">
              İstənilən vaxt <span className="text-[#94a3b8]">Ayarlar → Proqram şifrəsi</span> bölməsindən aktiv edə bilərsiniz.
            </p>
          </div>
        ) : (
          <form onSubmit={handleSave} className="space-y-3">
            <div className="relative">
              <input
                type={showPin ? 'text' : 'password'}
                value={pin}
                onChange={(e) => {
                  setPin(e.target.value);
                  if (error) setError('');
                }}
                placeholder="Yeni şifrə (4–16 simvol)"
                autoFocus
                maxLength={16}
                autoComplete="new-password"
                className="w-full min-h-[44px] pl-4 pr-11 rounded-2xl bg-[#0a0e17] border border-white/12 text-sm text-white tracking-widest placeholder:tracking-normal placeholder:text-[#6f7b91] focus:outline-none focus:border-[#38bdf8]"
              />
              <button
                type="button"
                onClick={() => setShowPin((v) => !v)}
                aria-label={showPin ? 'Şifrəni gizlət' : 'Şifrəni göstər'}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#8b95a7] hover:text-white cursor-pointer"
              >
                {showPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>

            <input
              type={showPin ? 'text' : 'password'}
              value={pinConfirm}
              onChange={(e) => {
                setPinConfirm(e.target.value);
                if (error) setError('');
              }}
              placeholder="Şifrəni təkrar yazın"
              maxLength={16}
              autoComplete="new-password"
              className="w-full min-h-[44px] px-4 rounded-2xl bg-[#0a0e17] border border-white/12 text-sm text-white tracking-widest placeholder:tracking-normal placeholder:text-[#6f7b91] focus:outline-none focus:border-[#38bdf8]"
            />

            {error && (
              <p className="text-xs text-rose-300 bg-rose-500/10 border border-rose-500/25 rounded-xl px-3 py-2">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={saving || pin.trim().length < 4 || pinConfirm.trim().length < 4}
              className="w-full min-h-[46px] rounded-2xl qz-blue-btn text-white text-sm font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-45"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>{saving ? 'Saxlanılır...' : 'Şifrəni qoy və daxil ol'}</span>
            </button>

            <div className="flex items-center justify-between pt-1">
              <button
                type="button"
                onClick={() => {
                  setError('');
                  setStep('ask');
                }}
                className="text-xs text-[#8b95a7] hover:text-white flex items-center gap-1 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Geri</span>
              </button>
              <button
                type="button"
                onClick={handleSkip}
                className="text-xs text-[#8b95a7] hover:text-white cursor-pointer"
              >
                İstəmirəm, keç
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
