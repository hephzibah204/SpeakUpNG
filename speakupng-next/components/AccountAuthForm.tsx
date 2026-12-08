'use client';

import { useState } from 'react';

export interface AuthAccount {
  id: string;
  phone: string;
  name: string | null;
}

/**
 * The Evote user create-account / sign-in form — one component
 * shared by the /polls claim panel and the /dashboard guard, so
 * there is exactly one auth UI. On success it hands the account
 * to the caller, which decides what happens next (the polls
 * panel claims waiting DOSR; the dashboard loads its data).
 */
export function AccountAuthForm({
  onSignedIn,
}: {
  onSignedIn: (account: AuthAccount) => void | Promise<void>;
}) {
  const [mode, setMode] = useState<'register' | 'login'>('register');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const res = await fetch(`/api/account/${mode}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone,
          password,
          ...(mode === 'register' ? { name } : {}),
        }),
      });
      const data = await res.json().catch(() => ({} as any));
      if (!res.ok) {
        setError(data.error || 'Something went wrong. Try again.');
        return;
      }
      setPassword('');
      await onSignedIn(data.account);
    } catch {
      setError('Something went wrong. Try again.');
    } finally {
      setBusy(false);
    }
  };

  const inputCls =
    'w-full bg-[#141714] border border-[#2c312a] rounded-lg px-4 py-2.5 text-white placeholder-[#6b7163]';

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      <div className="flex gap-2 text-sm font-bold">
        <button
          type="button"
          onClick={() => setMode('register')}
          className={`px-4 py-2 rounded-lg border ${mode === 'register' ? 'border-[#00b368] text-[#00b368]' : 'border-[#2c312a] text-[#a7ada0]'}`}
        >
          Create free account
        </button>
        <button
          type="button"
          onClick={() => setMode('login')}
          className={`px-4 py-2 rounded-lg border ${mode === 'login' ? 'border-[#00b368] text-[#00b368]' : 'border-[#2c312a] text-[#a7ada0]'}`}
        >
          Sign in
        </button>
      </div>
      {mode === 'register' && (
        <input
          type="text"
          value={name}
          onChange={e => setName(e.target.value)}
          placeholder="Your name (optional)"
          className={inputCls}
        />
      )}
      <input
        type="tel"
        required
        value={phone}
        onChange={e => setPhone(e.target.value)}
        placeholder="Phone number"
        className={inputCls}
      />
      <input
        type="password"
        required
        value={password}
        onChange={e => setPassword(e.target.value)}
        placeholder="Password"
        className={inputCls}
      />
      {error && <p className="text-sm font-bold text-red-400">{error}</p>}
      <button
        type="submit"
        disabled={busy}
        className="px-5 py-2.5 bg-[#00b368] hover:bg-[#009e5c] disabled:opacity-50 text-white font-bold rounded-lg text-sm transition-all"
      >
        {busy ? 'Please wait…' : mode === 'register' ? 'Create account' : 'Sign in'}
      </button>
    </form>
  );
}
