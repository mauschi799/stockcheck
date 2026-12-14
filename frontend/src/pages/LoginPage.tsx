import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { cn } from '../utils';
import { PackageSearch, Delete, X } from 'lucide-react';
import { authApi } from '../api';
import { useAuthStore } from '../store/authStore';
import { useBrandStore } from '../store/brandStore';

const PIN_LENGTH = 4;

// Auf diesem Gerät zuletzt angemeldete Benutzer (nur Name, nie die PIN)
type LetzterBenutzer = { username: string; name: string };
const LETZTE_KEY = 'stockcheck_letzte_benutzer';
const MAX_LETZTE = 6;
const ladeLetzte = (): LetzterBenutzer[] => {
  try {
    const l = JSON.parse(localStorage.getItem(LETZTE_KEY) || '[]');
    return Array.isArray(l) ? l.filter(b => b && typeof b.username === 'string').slice(0, MAX_LETZTE) : [];
  } catch { return []; }
};
const speichereLetzte = (l: LetzterBenutzer[]) => localStorage.setItem(LETZTE_KEY, JSON.stringify(l.slice(0, MAX_LETZTE)));
const initialen = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]?.toUpperCase()).join('') || '?';

export default function LoginPage() {
  const [username, setUsername] = useState('');
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [letzte, setLetzte] = useState<LetzterBenutzer[]>(ladeLetzte);
  const pinInputRef = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();
  const setAuth = useAuthStore(s => s.setAuth);
  const settings = useBrandStore(s => s.settings);

  const loginMutation = useMutation({
    mutationFn: ({ username, pin }: { username: string; pin: string }) =>
      authApi.login(username, pin),
    onSuccess: (data) => {
      const eintrag = { username: data.user.username, name: data.user.name || data.user.username };
      speichereLetzte([eintrag, ...ladeLetzte().filter(b => b.username !== eintrag.username)]);
      setAuth(data.user, data.token, data.permissions);
      navigate('/bestand');
    },
    onError: (err: any) => {
      setError(err.response?.data?.message || 'Anmeldung fehlgeschlagen');
      setPin('');
    }
  });

  const submitIfComplete = (value: string) => {
    if (value.length === PIN_LENGTH && username) {
      loginMutation.mutate({ username, pin: value });
    }
  };

  // Physische Tastatur / mobile Zifferntastatur (verstecktes Input-Feld)
  const handlePinChange = (raw: string) => {
    const digits = raw.replace(/\D/g, '').slice(0, PIN_LENGTH);
    setPin(digits);
    setError('');
    submitIfComplete(digits);
  };

  // On-screen Ziffernblock (Touch)
  const handlePinInput = (digit: string) => {
    if (pin.length >= PIN_LENGTH) return;
    const newPin = pin + digit;
    setPin(newPin);
    setError('');
    pinInputRef.current?.focus();
    submitIfComplete(newPin);
  };

  const waehle = (b: LetzterBenutzer) => {
    setUsername(b.username); setPin(''); setError('');
    pinInputRef.current?.focus();
  };
  const vergiss = (b: LetzterBenutzer) => {
    const rest = letzte.filter(x => x.username !== b.username);
    setLetzte(rest); speichereLetzte(rest);
    if (username === b.username) setUsername('');
  };

  const handleDelete = () => { setPin(p => p.slice(0, -1)); pinInputRef.current?.focus(); };
  const handleClear = () => { setPin(''); pinInputRef.current?.focus(); };

  const numKeys = ['1','2','3','4','5','6','7','8','9','','0','⌫'];

  return (
    <div className={cn('min-h-screen bg-gradient-to-br flex items-center justify-center p-4', settings.login.backgroundGradient)}>
      {/* Background pattern */}
      <div className="absolute inset-0 opacity-5">
        <div className="absolute inset-0" style={{
          backgroundImage: 'radial-gradient(circle at 2px 2px, white 1px, transparent 0)',
          backgroundSize: '40px 40px'
        }} />
      </div>

      <div className="relative w-full max-w-sm">
        {/* Logo */}
        <div className="text-center mb-8">
          {settings.logos.login ? (
            <img src={settings.logos.login} alt={settings.appName} className="h-16 w-auto mx-auto mb-4 object-contain" />
          ) : (
            <div className="inline-flex items-center justify-center w-16 h-16 bg-orange-500 rounded-2xl mb-4 shadow-lg shadow-orange-500/30">
              <PackageSearch className="w-8 h-8 text-white" />
            </div>
          )}
          <h1 className="text-2xl font-bold text-white tracking-tight">{settings.appName}</h1>
          <p className="text-slate-400 text-sm mt-1">{settings.login.tagline}</p>
        </div>

        <div className="bg-white rounded-2xl shadow-2xl p-6 animate-slide-in">
          {/* Zuletzt angemeldet: antippen statt Benutzername tippen */}
          {letzte.length > 0 && (
            <div className="mb-4">
              <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">Zuletzt angemeldet</div>
              <div className="grid grid-cols-2 gap-2">
                {letzte.map(b => (
                  <div key={b.username} className="relative">
                    <button
                      type="button"
                      onClick={() => waehle(b)}
                      className={cn('w-full flex items-center gap-2.5 pl-2.5 pr-8 py-2 rounded-xl border text-left transition-all active:scale-[0.98]',
                        username === b.username ? 'border-orange-400 bg-orange-50 ring-2 ring-orange-200' : 'border-slate-200 bg-slate-50 hover:border-orange-300')}
                    >
                      <span className={cn('w-8 h-8 shrink-0 rounded-full flex items-center justify-center text-xs font-bold',
                        username === b.username ? 'bg-orange-500 text-white' : 'bg-slate-200 text-slate-600')}>{initialen(b.name)}</span>
                      <span className="min-w-0">
                        <span className="block text-sm font-semibold text-slate-800 truncate">{b.name}</span>
                        <span className="block text-[11px] text-slate-400 truncate">{b.username}</span>
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => vergiss(b)}
                      aria-label={`${b.name} von diesem Gerät entfernen`}
                      title="Von diesem Gerät entfernen"
                      className="absolute right-0.5 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center rounded-lg text-slate-300 hover:text-slate-500"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Username */}
          <div className="mb-5">
            <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1.5">
              Benutzername
            </label>
            <input
              type="text"
              value={username}
              onChange={e => { setUsername(e.target.value.toLowerCase()); setError(''); }}
              onKeyDown={e => e.key === 'Enter' && pinInputRef.current?.focus()}
              placeholder={letzte.length ? 'oder Benutzername eingeben' : 'Benutzername eingeben'}
              className="w-full px-3 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-400 focus:border-transparent transition-all"
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              autoFocus={letzte.length === 0}
            />
          </div>

          {/* PIN display */}
          <div className="mb-5">
            <label htmlFor="pin-input" className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-3">
              PIN
            </label>
            <div className="relative">
              <div className="flex justify-center gap-3">
                {Array.from({ length: PIN_LENGTH }).map((_, i) => (
                  <div
                    key={i}
                    className={`pin-dot transition-all duration-150 ${i < pin.length ? 'filled scale-110' : ''}`}
                  />
                ))}
              </div>
              {/* Unsichtbares Eingabefeld: nimmt physische Tastatur & mobile Zifferntastatur entgegen */}
              <input
                id="pin-input"
                ref={pinInputRef}
                type="tel"
                inputMode="numeric"
                pattern="[0-9]*"
                autoComplete="off"
                maxLength={PIN_LENGTH}
                value={pin}
                onChange={e => handlePinChange(e.target.value)}
                disabled={loginMutation.isPending}
                aria-label="PIN"
                className="absolute inset-0 w-full h-full opacity-0 cursor-default"
              />
            </div>
          </div>

          {/* Error */}
          {error && (
            <div className="mb-4 px-3 py-2 bg-red-50 border border-red-200 rounded-lg text-sm text-red-600 text-center animate-fade-in">
              {error}
            </div>
          )}

          {/* PIN Pad */}
          <div className="grid grid-cols-3 gap-2">
            {numKeys.map((key, i) => {
              if (key === '') return <div key={i} />;
              if (key === '⌫') {
                return (
                  <button
                    key={i}
                    onClick={handleDelete}
                    className="flex items-center justify-center h-12 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 transition-all active:scale-95"
                  >
                    <Delete className="w-4 h-4" />
                  </button>
                );
              }
              return (
                <button
                  key={i}
                  id={`pin-${key}`}
                  onClick={() => handlePinInput(key)}
                  disabled={loginMutation.isPending}
                  className="h-12 rounded-xl bg-slate-50 hover:bg-orange-50 hover:text-orange-600 font-semibold text-lg text-slate-700 border border-slate-200 hover:border-orange-300 transition-all active:scale-95 disabled:opacity-50"
                >
                  {key}
                </button>
              );
            })}
          </div>

          {loginMutation.isPending && (
            <div className="mt-4 text-center text-sm text-slate-500 animate-pulse">
              Anmeldung läuft...
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
