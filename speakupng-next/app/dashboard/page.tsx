'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { getDeviceFingerprint } from '@/lib/device-fingerprint';
import { AccountAuthForm, type AuthAccount } from '@/components/AccountAuthForm';
import { DOSR_LAUNCH_LINE } from '@/lib/dosr/rules';

interface DashboardActivity {
  label: string;
  amountDosr: string;
  platform: string | null;
  at: string | null;
}

interface DashboardVoteOption {
  text: string;
  votes: number;
  pct: number;
  mine: boolean;
}

interface DashboardVote {
  pollId: string;
  question: string;
  status: 'open' | 'closed';
  closesAt: string | null;
  totalVotes: number;
  myOptionIndex: number;
  myOptionText: string | null;
  options: DashboardVoteOption[];
}

interface DashboardPayload {
  signedOut: false;
  account: {
    id: string;
    phone: string;
    name: string | null;
    memberSince: string;
    phoneLocked: boolean;
    phoneVerified: boolean;
  };
  dosr: {
    balance: string | null;
    unclaimedTotal: number;
    unclaimedCount: number;
    activity: DashboardActivity[];
  };
  votes: DashboardVote[];
}

const DEVICE_HASH_RE = /^[0-9a-f]{64}$/i;

const inputCls =
  'w-full bg-[#141714] border border-[#2c312a] rounded-lg px-4 py-2.5 text-white placeholder-[#6b7163]';
const cardCls = 'bg-[#1d211b] border border-[#2c312a] rounded-xl p-6';
const primaryBtn =
  'px-5 py-2.5 bg-[#00b368] hover:bg-[#009e5c] disabled:opacity-50 text-white font-bold rounded-lg text-sm transition-all';

function formatDate(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric' });
}

function signedAmount(amountDosr: string): string {
  return amountDosr.startsWith('-') ? amountDosr : `+${amountDosr}`;
}

export default function DashboardPage() {
  const [phase, setPhase] = useState<'loading' | 'signed-out' | 'ready' | 'error'>('loading');
  const [data, setData] = useState<DashboardPayload | null>(null);
  const [deviceHash, setDeviceHash] = useState('');
  const [anonId, setAnonId] = useState('');

  const [claimBusy, setClaimBusy] = useState(false);
  const [verifyCode, setVerifyCode] = useState('');
  const [codeSent, setCodeSent] = useState(false);
  const [claimMsg, setClaimMsg] = useState('');

  const [nameInput, setNameInput] = useState('');
  const [nameBusy, setNameBusy] = useState(false);
  const [nameMsg, setNameMsg] = useState('');

  const [phoneInput, setPhoneInput] = useState('');
  const [phoneBusy, setPhoneBusy] = useState(false);
  const [phoneMsg, setPhoneMsg] = useState('');

  const [currentPw, setCurrentPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [pwBusy, setPwBusy] = useState(false);
  const [pwMsg, setPwMsg] = useState('');
  const [pwError, setPwError] = useState('');

  const load = useCallback(async (hash: string, anon: string) => {
    try {
      const res = await fetch('/api/dashboard', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ device_hash: hash, anon_id: anon }),
      });
      if (res.status === 401) {
        setPhase('signed-out');
        return;
      }
      if (!res.ok) throw new Error('dashboard failed');
      const payload = (await res.json()) as DashboardPayload;
      setData(payload);
      setNameInput(payload.account.name ?? '');
      setPhoneInput(payload.account.phone);
      setPhase('ready');
    } catch {
      setPhase('error');
    }
  }, []);

  useEffect(() => {
    let id = localStorage.getItem('nr_anon_id');
    if (!id) {
      id = 'anon-' + Math.random().toString(36).substring(2, 15);
      localStorage.setItem('nr_anon_id', id);
    }
    setAnonId(id);
    getDeviceFingerprint()
      .then(hash => {
        const valid = DEVICE_HASH_RE.test(hash) ? hash : '';
        setDeviceHash(valid);
        void load(valid, id as string);
      })
      .catch(() => {
        setDeviceHash('');
        void load('', id as string);
      });
  }, [load]);

  const handleSignedIn = useCallback(
    async () => {
      setPhase('loading');
      await load(deviceHash, anonId);
    },
    [load, deviceHash, anonId],
  );

  const sendVerifyCode = async () => {
    setClaimBusy(true);
    setClaimMsg('');
    try {
      const res = await fetch('/api/dosr/claim/request-code', { method: 'POST' });
      const result = await res.json().catch(() => ({} as any));
      if (res.ok) {
        setCodeSent(true);
        setClaimMsg('We sent a 6-digit code to your phone number. Enter it below to claim.');
      } else {
        setClaimMsg(result.error || 'Could not send the code. Please try again.');
      }
    } catch {
      setClaimMsg('Could not send the code. Please try again.');
    } finally {
      setClaimBusy(false);
    }
  };

  const doClaim = async () => {
    if (!deviceHash) return;
    setClaimBusy(true);
    setClaimMsg('');
    try {
      const res = await fetch('/api/dosr/claim', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ device_hash: deviceHash, verification_code: verifyCode.trim() }),
      });
      const result = await res.json().catch(() => ({} as any));
      if (res.ok) {
        setClaimMsg(
          result.claimed_dosr > 0
            ? `Claimed ${result.claimed_dosr} DOSR to your account.`
            : 'Some DOSR could not be claimed yet. It stays saved on this device — try again later.',
        );
        await load(deviceHash, anonId);
      } else {
        setClaimMsg(result.message || 'Claim failed. Your DOSR is still saved on this device.');
      }
    } catch {
      setClaimMsg('Claim failed. Your DOSR is still saved on this device.');
    } finally {
      setClaimBusy(false);
    }
  };

  const saveName = async (e: React.FormEvent) => {
    e.preventDefault();
    setNameBusy(true);
    setNameMsg('');
    try {
      const res = await fetch('/api/account/name', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: nameInput }),
      });
      const result = await res.json().catch(() => ({} as any));
      if (!res.ok) {
        setNameMsg(result.error || 'Could not save your name.');
        return;
      }
      setData(prev =>
        prev ? { ...prev, account: { ...prev.account, name: result.account.name } } : prev,
      );
      setNameMsg('Name saved.');
    } catch {
      setNameMsg('Could not save your name.');
    } finally {
      setNameBusy(false);
    }
  };

  const savePhone = async (e: React.FormEvent) => {
    e.preventDefault();
    setPhoneBusy(true);
    setPhoneMsg('');
    try {
      const res = await fetch('/api/account/phone', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: phoneInput }),
      });
      const result = await res.json().catch(() => ({} as any));
      if (!res.ok) {
        setPhoneMsg(result.error || 'Could not save the phone number.');
        return;
      }
      setData(prev =>
        prev ? { ...prev, account: { ...prev.account, phone: result.account.phone } } : prev,
      );
      setPhoneMsg('Phone number saved.');
    } catch {
      setPhoneMsg('Could not save the phone number.');
    } finally {
      setPhoneBusy(false);
    }
  };

  const changePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwBusy(true);
    setPwMsg('');
    setPwError('');
    try {
      const res = await fetch('/api/account/password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ current_password: currentPw, new_password: newPw }),
      });
      const result = await res.json().catch(() => ({} as any));
      if (!res.ok) {
        setPwError(result.error || 'Could not change your password.');
        return;
      }
      setCurrentPw('');
      setNewPw('');
      setPwMsg('Password changed. Other devices have been signed out.');
    } catch {
      setPwError('Could not change your password.');
    } finally {
      setPwBusy(false);
    }
  };

  const signOut = async () => {
    await fetch('/api/account/logout', { method: 'POST' }).catch(() => {});
    setData(null);
    setPhase('signed-out');
  };

  return (
    <div className="min-h-screen bg-[#141714] text-[#f8f7f2] font-sans pb-16">
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="mb-10 border-b border-[#2c312a] pb-6">
          <h1 className="text-4xl font-extrabold font-display text-white mb-3">Your Dashboard</h1>
          <p className="text-lg text-[#6b7163]">Your account, your DOSR and your votes.</p>
        </div>

        {phase === 'loading' && (
          <div className="text-center py-20">
            <div className="inline-block animate-spin rounded-full h-12 w-12 border-b-2 border-[#00b368]"></div>
            <p className="mt-4 text-[#6b7163] text-sm">Loading your dashboard...</p>
          </div>
        )}

        {phase === 'error' && (
          <div className={`${cardCls} text-center`}>
            <p className="text-[#a7ada0] mb-4">We could not load your dashboard.</p>
            <button type="button" className={primaryBtn} onClick={() => { setPhase('loading'); void load(deviceHash, anonId); }}>
              Try again
            </button>
          </div>
        )}

        {phase === 'signed-out' && (
          <div className={`${cardCls} border-[#00b368]/40`}>
            <h2 className="text-2xl font-extrabold font-display text-white mb-2">Sign in to see your dashboard</h2>
            <p className="text-[#a7ada0] mb-4">
              Create a free account — or sign in — with your phone number. Your DOSR, your claimed
              prizes and your votes live here.
            </p>
            <AccountAuthForm onSignedIn={handleSignedIn} />
          </div>
        )}

        {phase === 'ready' && data && (
          <div className="space-y-8">
            {/* Account summary */}
            <div className={cardCls}>
              <div className="flex flex-wrap justify-between items-start gap-4">
                <div>
                  <h2 className="text-2xl font-extrabold font-display text-white">
                    {data.account.name || 'Evote account'}
                  </h2>
                  <p className="text-[#a7ada0] mt-1">{data.account.phone}</p>
                  <p className="text-sm text-[#6b7163] mt-1">
                    Member since {formatDate(data.account.memberSince)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={signOut}
                  className="px-4 py-2 rounded-lg border border-[#2c312a] text-[#a7ada0] font-bold text-sm hover:border-[#00b368] hover:text-[#00b368] transition-all"
                >
                  Sign out
                </button>
              </div>
            </div>

            {/* DOSR */}
            <div className={`${cardCls} border-[#00b368]/40`}>
              <h2 className="text-2xl font-extrabold font-display text-white mb-4">Your DOSR</h2>

              <p className="mb-5 rounded-lg border border-[#00b368]/40 bg-[#00b368]/10 px-4 py-3 font-semibold text-[#00b368]">
                {DOSR_LAUNCH_LINE}
              </p>

              {data.dosr.balance !== null ? (
                <p className="text-lg">
                  <span className="text-3xl font-extrabold text-[#00b368]">{data.dosr.balance}</span>{' '}
                  <span className="font-bold text-white">DOSR</span>
                  <span className="block text-sm text-[#6b7163] mt-1">Your DOSR balance</span>
                </p>
              ) : (
                <p className="text-[#a7ada0]">
                  No DOSR in your account yet. Vote in a poll, then claim the DOSR it earns here.
                </p>
              )}

              {data.dosr.unclaimedTotal > 0 && (
                <div className="mt-5 bg-[#141714] border border-[#2c312a] rounded-lg p-4">
                  <p className="font-bold text-white">
                    You have {data.dosr.unclaimedTotal} DOSR to claim from this device.
                  </p>
                  {!data.account.phoneVerified && (
                    <div className="mt-3">
                      <p className="text-sm text-[#a7ada0]">
                        First, prove this phone number is yours — we send a 6-digit code to it.
                        Your DOSR is credited to this number.
                      </p>
                      {!codeSent ? (
                        <button type="button" onClick={sendVerifyCode} disabled={claimBusy} className={`mt-3 ${primaryBtn}`}>
                          {claimBusy ? 'Sending…' : 'Send code to my phone'}
                        </button>
                      ) : (
                        <input
                          value={verifyCode}
                          onChange={(e) => setVerifyCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                          inputMode="numeric"
                          autoComplete="one-time-code"
                          placeholder="6-digit code"
                          className={`${inputCls} mt-3 max-w-[220px] tracking-[0.3em]`}
                        />
                      )}
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={doClaim}
                    disabled={claimBusy || !deviceHash || (!data.account.phoneVerified && verifyCode.length !== 6)}
                    className={`mt-3 ${primaryBtn}`}
                  >
                    {claimBusy ? 'Claiming…' : `Claim ${data.dosr.unclaimedTotal} DOSR`}
                  </button>
                </div>
              )}
              {claimMsg && <p className="mt-3 text-sm font-bold text-[#00b368]">{claimMsg}</p>}

              <h3 className="mt-6 mb-3 text-sm font-bold uppercase tracking-wider text-[#6b7163]">
                DOSR activity
              </h3>
              {data.dosr.activity.length === 0 ? (
                <p className="text-[#a7ada0]">No DOSR activity yet.</p>
              ) : (
                <ul className="divide-y divide-[#2c312a]">
                  {data.dosr.activity.slice(0, 10).map((entry, i) => (
                    <li key={i} className="py-3 flex items-center justify-between gap-4">
                      <div>
                        <p className="font-semibold text-zinc-100">{entry.label}</p>
                        <p className="text-xs text-[#6b7163]">
                          {formatDate(entry.at)}
                          {entry.platform ? ` · via ${entry.platform}` : ''}
                        </p>
                      </div>
                      <span className="font-bold text-[#00b368] whitespace-nowrap">
                        {signedAmount(entry.amountDosr)} DOSR
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* My votes */}
            <div className={cardCls}>
              <h2 className="text-2xl font-extrabold font-display text-white mb-2">My votes</h2>
              <p className="text-sm text-[#6b7163] mb-5">Polls you have voted in on this device.</p>
              {data.votes.length === 0 ? (
                <div>
                  <p className="text-[#a7ada0] mb-4">You have not voted in any polls on this device yet.</p>
                  <Link href="/polls" className={primaryBtn}>
                    Browse polls
                  </Link>
                </div>
              ) : (
                <div className="space-y-6">
                  {data.votes.map(vote => (
                    <div key={vote.pollId} className="border border-[#2c312a] rounded-lg p-4">
                      <div className="flex justify-between items-start gap-4 mb-4">
                        <h3 className="font-bold text-white leading-snug">{vote.question}</h3>
                        <span
                          className={`text-xs font-bold px-3 py-1 rounded-full whitespace-nowrap border ${
                            vote.status === 'open'
                              ? 'text-[#00b368] border-[#00b368]/50'
                              : 'text-zinc-400 bg-zinc-800 border-[#2c312a]'
                          }`}
                        >
                          {vote.status === 'open' ? 'Open' : 'Closed'}
                        </span>
                      </div>
                      <div className="space-y-2">
                        {vote.options.map((opt, i) => (
                          <div
                            key={i}
                            className={`relative overflow-hidden rounded-lg border p-3 ${
                              opt.mine ? 'border-[#00b368] ring-1 ring-[#00b368]' : 'border-[#2c312a]'
                            }`}
                          >
                            <div
                              className="absolute inset-y-0 left-0 bg-[#008751]/15"
                              style={{ width: `${opt.pct}%` }}
                            />
                            <div className="relative z-10 flex justify-between items-center text-sm font-semibold">
                              <span className={opt.mine ? 'text-[#00b368]' : 'text-zinc-200'}>
                                {opt.mine ? '✓ ' : ''}{opt.text}
                              </span>
                              <span className="text-[#f8f7f2]">{opt.pct}%</span>
                            </div>
                          </div>
                        ))}
                      </div>
                      <p className="mt-4 text-xs font-bold uppercase tracking-wider text-[#6b7163]">
                        {vote.totalVotes.toLocaleString()} vote{vote.totalVotes !== 1 ? 's' : ''}
                        {vote.myOptionText ? ` · You voted: ${vote.myOptionText}` : ''}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Account settings */}
            <div className={cardCls}>
              <h2 className="text-2xl font-extrabold font-display text-white mb-5">Account settings</h2>

              <form onSubmit={saveName} className="space-y-3 mb-8">
                <label className="block text-sm font-bold text-[#a7ada0]">Your name</label>
                <input
                  type="text"
                  value={nameInput}
                  onChange={e => setNameInput(e.target.value)}
                  placeholder="Your name (optional)"
                  className={inputCls}
                />
                {nameMsg && <p className="text-sm font-bold text-[#00b368]">{nameMsg}</p>}
                <button type="submit" disabled={nameBusy} className={primaryBtn}>
                  {nameBusy ? 'Saving…' : 'Save name'}
                </button>
              </form>

              <div className="mb-8">
                <label className="block text-sm font-bold text-[#a7ada0] mb-3">Phone number</label>
                {data.account.phoneLocked ? (
                  <div>
                    <p className="font-bold text-white">{data.account.phone}</p>
                    <p className="text-sm text-[#a7ada0] mt-2">
                      This phone number is linked to your DOSR and can&apos;t be changed here. Your
                      DOSR is tied to this number.
                    </p>
                  </div>
                ) : (
                  <form onSubmit={savePhone} className="space-y-3">
                    <input
                      type="tel"
                      value={phoneInput}
                      onChange={e => setPhoneInput(e.target.value)}
                      placeholder="Phone number"
                      className={inputCls}
                    />
                    {phoneMsg && <p className="text-sm font-bold text-[#00b368]">{phoneMsg}</p>}
                    <button type="submit" disabled={phoneBusy} className={primaryBtn}>
                      {phoneBusy ? 'Saving…' : 'Save phone number'}
                    </button>
                  </form>
                )}
              </div>

              <form onSubmit={changePassword} className="space-y-3">
                <label className="block text-sm font-bold text-[#a7ada0]">Change password</label>
                <input
                  type="password"
                  value={currentPw}
                  onChange={e => setCurrentPw(e.target.value)}
                  placeholder="Current password"
                  required
                  className={inputCls}
                />
                <input
                  type="password"
                  value={newPw}
                  onChange={e => setNewPw(e.target.value)}
                  placeholder="New password (at least 6 characters)"
                  required
                  className={inputCls}
                />
                {pwError && <p className="text-sm font-bold text-red-400">{pwError}</p>}
                {pwMsg && <p className="text-sm font-bold text-[#00b368]">{pwMsg}</p>}
                <button type="submit" disabled={pwBusy} className={primaryBtn}>
                  {pwBusy ? 'Changing…' : 'Change password'}
                </button>
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
