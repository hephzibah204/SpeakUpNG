'use client';

import { useState, useEffect, useCallback } from 'react';
import { getDeviceFingerprint } from '@/lib/device-fingerprint';

interface PollOption {
  text: string;
  votes: number;
}

interface Poll {
  id: string;
  question: string;
  options: PollOption[];
  total_votes: number;
  status: string;
  closes_at: string | null;
}

interface UnclaimedEvent {
  event_type: string;
  ref_id: string;
  amount_dosr: number;
}

interface Account {
  id: string;
  phone: string;
  name: string | null;
}

const DEVICE_HASH_RE = /^[0-9a-f]{64}$/i;

export default function PollsPage() {
  const [polls, setPolls] = useState<Poll[]>([]);
  const [loading, setLoading] = useState(true);
  const [myVotes, setMyVotes] = useState<Record<string, number>>({});
  const [anonId, setAnonId] = useState<string>('');
  const [deviceHash, setDeviceHash] = useState<string>('');
  const [unclaimed, setUnclaimed] = useState<UnclaimedEvent[]>([]);
  const [unclaimedTotal, setUnclaimedTotal] = useState(0);
  const [account, setAccount] = useState<Account | null>(null);
  const [dosrBalance, setDosrBalance] = useState<string | null>(null);
  const [authMode, setAuthMode] = useState<'register' | 'login'>('register');
  const [authName, setAuthName] = useState('');
  const [authPhone, setAuthPhone] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState('');
  const [claimBusy, setClaimBusy] = useState(false);
  const [claimMsg, setClaimMsg] = useState('');

  const refreshBalance = useCallback(async (hash: string) => {
    try {
      const res = await fetch('/api/dosr/balance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ device_hash: hash }),
      });
      const data = await res.json();
      if (typeof data.balance === 'string') setDosrBalance(data.balance);
    } catch {
      // balance is display-only
    }
  }, []);

  const refreshClaims = useCallback(async (hash: string) => {
    try {
      const res = await fetch('/api/dosr/claims', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ device_hash: hash }),
      });
      const data = await res.json();
      setUnclaimed(Array.isArray(data.events) ? data.events : []);
      setUnclaimedTotal(typeof data.unclaimed_total === 'number' ? data.unclaimed_total : 0);
      if (data.account) {
        setAccount(prev => prev ?? { id: data.account.id, phone: data.account.phone, name: null });
      }
    } catch {
      // claim panel is best-effort display
    }
  }, []);

  useEffect(() => {
    // Generate or load anon ID
    let id = localStorage.getItem('nr_anon_id');
    if (!id) {
      id = 'anon-' + Math.random().toString(36).substring(2, 15);
      localStorage.setItem('nr_anon_id', id);
    }
    setAnonId(id);

    // Load saved votes
    try {
      const saved = JSON.parse(localStorage.getItem('nr_poll_votes') || '{}');
      setMyVotes(saved);
    } catch {
      // ignore
    }

    fetch('/api/account/me')
      .then(res => res.json())
      .then(data => {
        if (data.account) setAccount(data.account);
      })
      .catch(() => {});

    // Device fingerprint = the device identity DOSR accrues on.
    // With it, fetch the unclaimed total for this device and the
    // DOSR balance (null → show nothing).
    getDeviceFingerprint()
      .then(hash => {
        if (!DEVICE_HASH_RE.test(hash)) return;
        setDeviceHash(hash);
        void refreshClaims(hash);
        void refreshBalance(hash);
      })
      .catch(() => {});

    fetch('/api/polls')
      .then(res => res.json())
      .then(data => {
        setPolls(data.polls || []);
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [refreshClaims, refreshBalance]);

  const doClaim = useCallback(async (hash: string) => {
    setClaimBusy(true);
    setClaimMsg('');
    try {
      const res = await fetch('/api/dosr/claim', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ device_hash: hash }),
      });
      const data = await res.json().catch(() => ({} as any));
      if (res.ok) {
        if (data.claimed_dosr > 0) {
          setClaimMsg(`Claimed ${data.claimed_dosr} DOSR to your account.`);
        } else if (data.remaining_dosr > 0) {
          setClaimMsg('Some DOSR could not be claimed yet. It stays saved on this device — try again later.');
        }
        if (typeof data.balance === 'string') setDosrBalance(data.balance);
        await refreshClaims(hash);
      } else if (data.error === 'phone_required') {
        setClaimMsg('Add your phone number below to claim your DOSR.');
      } else {
        setClaimMsg('Claim failed. Your DOSR is still saved on this device.');
      }
    } catch {
      setClaimMsg('Claim failed. Your DOSR is still saved on this device.');
    } finally {
      setClaimBusy(false);
    }
  }, [refreshClaims]);

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthBusy(true);
    setAuthError('');
    try {
      const res = await fetch(`/api/account/${authMode}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: authPhone,
          password: authPassword,
          ...(authMode === 'register' ? { name: authName } : {}),
        }),
      });
      const data = await res.json().catch(() => ({} as any));
      if (!res.ok) {
        setAuthError(data.error || 'Something went wrong. Try again.');
        return;
      }
      setAccount(data.account);
      setAuthPassword('');
      // An account that signs in with DOSR waiting claims it right away.
      if (deviceHash && unclaimedTotal > 0) {
        await doClaim(deviceHash);
      } else if (deviceHash) {
        await refreshBalance(deviceHash);
      }
    } catch {
      setAuthError('Something went wrong. Try again.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleVote = async (pollId: string, optionIndex: number) => {
    const previousOption = myVotes[pollId];
    if (previousOption === optionIndex) return; // already on this option

    try {
      const res = await fetch('/api/polls/vote', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          poll_id: pollId,
          anon_id: anonId,
          option_index: optionIndex,
          ...(deviceHash ? { device_hash: deviceHash } : {}),
        })
      });

      if (res.ok) {
        const data = await res.json().catch(() => ({} as any));

        const newVotes = { ...myVotes, [pollId]: optionIndex };
        setMyVotes(newVotes);
        localStorage.setItem('nr_poll_votes', JSON.stringify(newVotes));

        if (data.dosr_accrued && deviceHash) {
          void refreshClaims(deviceHash);
        }

        // Optimistically update poll data: a first vote increments
        // the option and the total; a change moves the count.
        setPolls(current => current.map(p => {
          if (p.id === pollId) {
            const newOptions = p.options.map(o => ({ ...o }));
            if (previousOption !== undefined) {
              newOptions[previousOption].votes = Math.max(0, newOptions[previousOption].votes - 1);
              newOptions[optionIndex].votes += 1;
              return { ...p, options: newOptions };
            }
            newOptions[optionIndex].votes += 1;
            return { ...p, options: newOptions, total_votes: p.total_votes + 1 };
          }
          return p;
        }));
      } else {
        alert('Failed to submit vote.');
      }
    } catch (err) {
      console.error(err);
      alert('Error submitting vote.');
    }
  };

  const unclaimedPollIds = new Set(
    unclaimed.filter(ev => ev.event_type === 'poll_vote').map(ev => ev.ref_id),
  );

  return (
    <div className="min-h-screen bg-[#141714] text-[#f8f7f2] font-sans pb-16">
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="mb-10 text-center sm:text-left border-b border-[#2c312a] pb-6">
          <h1 className="text-4xl font-extrabold font-display text-white mb-3">Citizen Polls</h1>
          <p className="text-lg text-[#6b7163]">
            Anonymous votes on key governance questions. Your voice, no login required.
          </p>
        </div>

        <div className="mb-10 bg-[#1d211b] border border-[#00b368]/40 rounded-xl p-6">
          <h2 className="text-2xl font-extrabold font-display text-white mb-2">Vote &amp; Earn</h2>
          <p className="text-[#a7ada0]">
            Vote in a poll and earn 5 DOSR. You can change your vote any time; DOSR is earned on your first vote in each poll.
            Create a free account to claim your DOSR.
          </p>

          {unclaimedTotal > 0 && (
            <div className="mt-4 bg-[#141714] border border-[#2c312a] rounded-lg p-4">
              <p className="font-bold text-white">
                You have {unclaimedTotal} DOSR to claim from this device.
              </p>
              {account ? (
                <button
                  type="button"
                  onClick={() => deviceHash && doClaim(deviceHash)}
                  disabled={claimBusy}
                  className="mt-3 px-5 py-2.5 bg-[#00b368] hover:bg-[#009e5c] disabled:opacity-50 text-white font-bold rounded-lg text-sm transition-all"
                >
                  {claimBusy ? 'Claiming…' : `Claim ${unclaimedTotal} DOSR`}
                </button>
              ) : (
                <p className="mt-2 text-sm text-[#a7ada0]">
                  Create a free account — or sign in — with your phone number to claim it.
                </p>
              )}
            </div>
          )}

          {!account && (
            <form onSubmit={handleAuth} className="mt-4 space-y-3">
              <div className="flex gap-2 text-sm font-bold">
                <button
                  type="button"
                  onClick={() => setAuthMode('register')}
                  className={`px-4 py-2 rounded-lg border ${authMode === 'register' ? 'border-[#00b368] text-[#00b368]' : 'border-[#2c312a] text-[#a7ada0]'}`}
                >
                  Create free account
                </button>
                <button
                  type="button"
                  onClick={() => setAuthMode('login')}
                  className={`px-4 py-2 rounded-lg border ${authMode === 'login' ? 'border-[#00b368] text-[#00b368]' : 'border-[#2c312a] text-[#a7ada0]'}`}
                >
                  Sign in
                </button>
              </div>
              {authMode === 'register' && (
                <input
                  type="text"
                  value={authName}
                  onChange={e => setAuthName(e.target.value)}
                  placeholder="Your name (optional)"
                  className="w-full bg-[#141714] border border-[#2c312a] rounded-lg px-4 py-2.5 text-white placeholder-[#6b7163]"
                />
              )}
              <input
                type="tel"
                required
                value={authPhone}
                onChange={e => setAuthPhone(e.target.value)}
                placeholder="Phone number"
                className="w-full bg-[#141714] border border-[#2c312a] rounded-lg px-4 py-2.5 text-white placeholder-[#6b7163]"
              />
              <input
                type="password"
                required
                value={authPassword}
                onChange={e => setAuthPassword(e.target.value)}
                placeholder="Password"
                className="w-full bg-[#141714] border border-[#2c312a] rounded-lg px-4 py-2.5 text-white placeholder-[#6b7163]"
              />
              {authError && <p className="text-sm font-bold text-red-400">{authError}</p>}
              <button
                type="submit"
                disabled={authBusy}
                className="px-5 py-2.5 bg-[#00b368] hover:bg-[#009e5c] disabled:opacity-50 text-white font-bold rounded-lg text-sm transition-all"
              >
                {authBusy ? 'Please wait…' : authMode === 'register' ? 'Create account' : 'Sign in'}
              </button>
            </form>
          )}

          {account && (
            <p className="mt-3 text-sm text-[#a7ada0]">
              Signed in as {account.phone}.{' '}
              <button
                type="button"
                className="font-bold text-[#00b368]"
                onClick={() => {
                  void fetch('/api/account/logout', { method: 'POST' }).then(() => {
                    setAccount(null);
                    setDosrBalance(null);
                  });
                }}
              >
                Sign out
              </button>
            </p>
          )}

          {claimMsg && <p className="mt-3 text-sm font-bold text-[#00b368]">{claimMsg}</p>}

          {dosrBalance !== null && (
            <p className="mt-3 text-sm font-bold text-[#00b368]">
              Your DOSR balance: {dosrBalance} DOSR
            </p>
          )}
        </div>

        {loading ? (
          <div className="text-center py-20">
            <div className="inline-block animate-spin rounded-full h-12 w-12 border-b-2 border-[#00b368]"></div>
            <p className="mt-4 text-[#6b7163] text-sm">Loading polls...</p>
          </div>
        ) : polls.length === 0 ? (
          <div className="text-center py-20 bg-[#1d211b] border border-[#2c312a] rounded-xl">
            <p className="text-[#6b7163] text-lg font-medium">No active polls at the moment.</p>
          </div>
        ) : (
          <div className="space-y-8">
            {polls.map(poll => {
              const votedOptionIndex = myVotes[poll.id];
              const hasVoted = votedOptionIndex !== undefined;

              const daysLeft = poll.closes_at
                ? Math.ceil((new Date(poll.closes_at).getTime() - Date.now()) / 86400000)
                : null;

              return (
                <div key={poll.id} className="bg-[#1d211b] border border-[#2c312a] rounded-xl p-6 shadow-2xl">
                  <div className="flex justify-between items-start mb-6 gap-4">
                    <h2 className="text-xl font-bold font-display text-white leading-snug">{poll.question}</h2>
                    {daysLeft !== null && daysLeft > 0 && (
                      <span className="text-xs font-bold text-zinc-400 bg-zinc-800 border border-[#2c312a] px-3 py-1 rounded-full whitespace-nowrap">
                        {daysLeft}d left
                      </span>
                    )}
                  </div>

                  <div className="space-y-3">
                    {poll.options.map((opt, i) => {
                      const percentage = poll.total_votes > 0
                        ? Math.round((opt.votes / poll.total_votes) * 100)
                        : 0;
                      const isMyVote = votedOptionIndex === i;

                      return (
                        <div
                          key={i}
                          onClick={() => handleVote(poll.id, i)}
                          className={`relative overflow-hidden rounded-lg border p-4 transition-all
                            ${isMyVote ? 'cursor-default border-[#2c312a]' : 'cursor-pointer border-[#2c312a] hover:border-[#00b368] hover:bg-[#232820]/40'}
                            ${isMyVote ? 'border-[#00b368] ring-1 ring-[#00b368]' : ''}
                          `}
                        >
                          {hasVoted && (
                            <div
                              className="absolute inset-y-0 left-0 bg-[#008751]/15 transition-all duration-1000 ease-out"
                              style={{ width: `${percentage}%` }}
                            />
                          )}
                          <div className="relative z-10 flex justify-between items-center text-sm font-semibold">
                            <span className={isMyVote ? 'text-[#00b368]' : 'text-zinc-200'}>
                              {isMyVote ? '✓ ' : ''}{opt.text}
                            </span>
                            {hasVoted && (
                              <span className="text-[#f8f7f2]">
                                {percentage}%
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="mt-6 flex justify-between items-center text-xs font-bold uppercase tracking-wider text-[#6b7163] pt-4 border-t border-[#2c312a]">
                    <span>{poll.total_votes.toLocaleString()} vote{poll.total_votes !== 1 ? 's' : ''}</span>
                    {unclaimedPollIds.has(poll.id) ? (
                      <span className="text-[#00b368]">+5 DOSR to claim</span>
                    ) : hasVoted ? (
                      <span className="text-[#00b368]">Voted ✓</span>
                    ) : (
                      <span className="text-[#00b368]">Vote now</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
