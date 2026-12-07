import { useEffect, useState } from 'react';
import { KeyRound, Lock, Mail, X } from 'lucide-react';

interface PanitiaAuthStatus {
  configured: boolean;
  mode: 'env' | 'claimed' | 'unclaimed';
  hintEmail: string;
}

interface PanitiaAuthModalProps {
  open: boolean;
  onClose: () => void;
  authStatus: PanitiaAuthStatus;
  authBusy: boolean;
  onLoginWithPassword: (email: string, password: string) => Promise<void>;
  onClaimAccount: (email: string, password: string) => Promise<void>;
}

export function PanitiaAuthModal({
  open,
  onClose,
  authStatus,
  authBusy,
  onLoginWithPassword,
  onClaimAccount,
}: PanitiaAuthModalProps) {
  const [email, setEmail] = useState(authStatus.hintEmail || 'mochrafi76@gmail.com');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setEmail(authStatus.hintEmail || 'mochrafi76@gmail.com');
      setError(null);
    }
  }, [open, authStatus.hintEmail]);

  if (!open) return null;

  const isUnclaimed = authStatus.mode === 'unclaimed';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!email.trim() || !password) {
      setError('Masukkan username/email dan password panitia.');
      return;
    }
    try {
      if (isUnclaimed) {
        await onClaimAccount(email.trim(), password);
      } else {
        await onLoginWithPassword(email.trim(), password);
      }
      setPassword('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal masuk ke akun panitia.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="panitia-auth-title"
    >
      <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h3
              id="panitia-auth-title"
              className="text-lg font-bold text-slate-900 dark:text-slate-100"
            >
              Masuk Akun Panitia POPKOTA
            </h3>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Akses penuh untuk mengubah tampilan, informasi turnamen, hasil laga, dan statistik atlet.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog masuk panitia"
            className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {isUnclaimed && (
          <div className="p-3.5 rounded-lg bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900 text-xs text-blue-900 dark:text-blue-200 leading-relaxed">
            <strong>Aktivasi Pertama Kali:</strong> Masukkan email panitia (misal{' '}
            <span className="font-mono">mochrafi76@gmail.com</span>) dan password pilihan Anda untuk mengaktifkan akun panitia di server.
          </div>
        )}

        {error && (
          <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="panitia-email-input"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Username / Email Panitia
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="panitia-email-input"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="mochrafi76@gmail.com"
                autoComplete="username"
                className="w-full pl-9 pr-3 py-2.5 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="panitia-password-input"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
            >
              {isUnclaimed ? 'Buat Password Panitia' : 'Password'}
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="panitia-password-input"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Masukkan password panitia"
                autoComplete={isUnclaimed ? 'new-password' : 'current-password'}
                className="w-full pl-9 pr-3 py-2.5 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={authBusy}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-blue-700 text-white text-sm font-semibold rounded-lg hover:bg-blue-800 disabled:opacity-50 transition-colors"
          >
            <KeyRound className="w-4 h-4" />
            <span>
              {authBusy
                ? 'Memverifikasi...'
                : isUnclaimed
                ? 'Aktivasi & Masuk Panitia'
                : 'Masuk dengan Password'}
            </span>
          </button>
        </form>
      </div>
    </div>
  );
}
