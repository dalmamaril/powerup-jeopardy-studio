import React from 'react';
import { PHONE_SESSION_KEY, POWER_DEFS, POWER_KEYS } from '../../constants/powers';
import { ToastList } from '../common/CommonUI';
import type { PowerId, ToastMessage } from '../../types/trivia';

export interface PhoneState {
  roomCode: string;
  connected: boolean;
  reconnecting: boolean;
  selectedPlayerId: string | null;
  snapshot: any;
  localSubmittedAnswer: string;
  localWager: number;
}

export function PhoneControllerView({
  phoneState,
  setPhoneState,
  connectPhoneToRoom,
  sendPhonePayload,
  toasts,
  addToast
}: {
  phoneState: PhoneState;
  setPhoneState: React.Dispatch<React.SetStateAction<PhoneState>>;
  connectPhoneToRoom: (code: string, preservedPlayerId?: string | null) => void;
  sendPhonePayload: (payload: Record<string, any>) => void;
  toasts: ToastMessage[];
  addToast: (msg: string, type?: ToastMessage['type']) => void;
}) {
  const snap = phoneState.snapshot;

  if (!phoneState.connected || !snap) {
    return (
      <div className="min-h-screen bg-[#090d16] text-slate-100 flex items-center justify-center p-4">
        <ToastList toasts={toasts} />
        <div className="w-full max-w-sm bg-slate-900 border border-slate-800 rounded-3xl p-6 space-y-5 shadow-2xl">
          <div className="text-center">
            <div className="text-3xl mb-2">📱</div>
            <h1 className="text-xl font-black text-white">Player Phone Controller</h1>
            <p className="text-xs text-slate-400 mt-1">
              {phoneState.reconnecting && phoneState.roomCode
                ? `Reconnecting to Room ${phoneState.roomCode}...`
                : 'Enter the 4-letter Room Code shown on the Host screen'}
            </p>
          </div>
          {phoneState.reconnecting && phoneState.roomCode && (
            <div className="px-3.5 py-2.5 rounded-xl bg-amber-500/15 border border-amber-500/40 text-amber-200 text-xs font-bold text-center animate-pulse">
              🔄 Connection dropped — auto-rejoining your seat...
            </div>
          )}
          <input
            type="text"
            maxLength={4}
            value={phoneState.roomCode}
            onChange={(e) =>
              setPhoneState((prev) => ({ ...prev, roomCode: e.target.value.toUpperCase() }))
            }
            placeholder="ABCD"
            className="w-full bg-slate-950 border-2 border-indigo-500/60 rounded-2xl px-4 py-3 text-center font-mono text-2xl font-black uppercase tracking-widest text-white focus:outline-none"
          />
          <button
            onClick={() => connectPhoneToRoom(phoneState.roomCode, phoneState.selectedPlayerId)}
            className="w-full py-3.5 rounded-2xl bg-indigo-600 hover:bg-indigo-500 text-white font-black text-sm shadow-lg"
          >
            {phoneState.reconnecting && phoneState.roomCode ? 'Reconnect Now →' : 'Join Room →'}
          </button>
        </div>
      </div>
    );
  }

  if (
    !phoneState.selectedPlayerId ||
    !snap.players.some((p: any) => p.id === phoneState.selectedPlayerId)
  ) {
    return (
      <div className="min-h-screen bg-[#090d16] text-slate-100 flex items-center justify-center p-4">
        <ToastList toasts={toasts} />
        <div className="w-full max-w-sm bg-slate-900 border border-slate-800 rounded-3xl p-6 space-y-4 shadow-2xl">
          <div className="text-center">
            <span className="px-2.5 py-0.5 rounded bg-indigo-500/20 text-indigo-300 font-mono text-xs font-bold">
              ROOM {phoneState.roomCode}
            </span>
            <h2 className="text-xl font-black text-white mt-2">Select Your Name</h2>
          </div>
          <div className="space-y-2">
            {snap.players.map((p: any) => (
              <button
                key={p.id}
                onClick={() => {
                  try {
                    sessionStorage.setItem(
                      PHONE_SESSION_KEY,
                      JSON.stringify({ roomCode: phoneState.roomCode, selectedPlayerId: p.id })
                    );
                  } catch {}
                  setPhoneState((prev) => ({ ...prev, selectedPlayerId: p.id }));
                }}
                className="w-full py-3.5 px-4 rounded-2xl bg-slate-950 hover:bg-indigo-600/25 border border-slate-800 hover:border-indigo-400 text-left font-extrabold text-white flex items-center justify-between transition"
              >
                <span>{p.name}</span>
                <span className="text-xs text-amber-400">{p.score} pts</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  const me = snap.players.find((p: any) => p.id === phoneState.selectedPlayerId);
  const isPre = snap.phase === 'pre_answer';
  const isAnswering = snap.phase === 'answering';
  const allowedPowers: PowerId[] =
    snap.isFinalWager || snap.isDailyDouble
      ? []
      : POWER_KEYS.filter((k) => {
          if ((me.powers[k] || 0) <= 0) return false;
          if (isPre) return k === 'double' || k === 'freeze' || k === 'shield';
          if (isAnswering) return k === 'copy' || k === 'swap' || k === 'shield';
          return false;
        });
  const maxFinalWager = me.score <= 0 ? snap.finalZeroCap || 1000 : me.score;

  const togglePhonePower = (powerId: PowerId) => {
    const already = (me.armedPowersList || []).some((ap: any) => ap.powerId === powerId);
    if (already) {
      sendPhonePayload({ type: 'DISARM_POWER', playerId: me.id, powerId });
      return;
    }
    const others = snap.players.filter((p: any) => p.id !== me.id);
    let targets: string[] = [];
    if ((powerId === 'freeze' || powerId === 'copy') && others[0]) targets = [others[0].id];
    if (powerId === 'swap' && snap.players.length >= 2)
      targets = [snap.players[0].id, snap.players[1].id];
    sendPhonePayload({ type: 'ARM_POWER', playerId: me.id, powerId, targets });
  };

  const togglePhoneTarget = (powerId: PowerId, targetId: string) => {
    const armed = (me.armedPowersList || []).find((ap: any) => ap.powerId === powerId);
    if (!armed) return;
    const maxT = powerId === 'swap' ? 2 : 1;
    let t = [...(armed.targets || [])];
    if (t.includes(targetId)) t = t.filter((id) => id !== targetId);
    else {
      if (t.length >= maxT) t.shift();
      t.push(targetId);
    }
    sendPhonePayload({ type: 'ARM_POWER', playerId: me.id, powerId, targets: t });
  };

  return (
    <div className="min-h-screen bg-[#090d16] text-slate-100 max-w-md mx-auto p-4 flex flex-col justify-between gap-4">
      <ToastList toasts={toasts} />
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex items-center justify-between">
        <div>
          <div className="text-xs text-slate-400 flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-400" />
            <span>Room {phoneState.roomCode}</span>
          </div>
          <div className="text-lg font-black text-white">{me.name}</div>
        </div>
        <div className="text-right">
          <div className="text-xl font-black text-amber-400">{me.score} pts</div>
          <button
            onClick={() => {
              try {
                sessionStorage.setItem(
                  PHONE_SESSION_KEY,
                  JSON.stringify({ roomCode: phoneState.roomCode, selectedPlayerId: null })
                );
              } catch {}
              setPhoneState((prev) => ({ ...prev, selectedPlayerId: null }));
            }}
            className="text-[11px] text-slate-400 underline"
          >
            Switch Player
          </button>
        </div>
      </div>

      <div className="bg-slate-900 border border-slate-800 rounded-3xl p-5 space-y-4 flex-1">
        <div className="text-xs font-black uppercase tracking-wider text-indigo-300">
          Current Phase: {snap.phase.replace('_', ' ')}
        </div>

        {isAnswering ? (
          <div className="space-y-3">
            <div className="p-3.5 rounded-2xl bg-slate-950 border border-slate-800 text-sm text-white font-semibold">
              {snap.clueText}
            </div>

            {snap.isFinalWager && (
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-purple-300">
                  Secret Wager (0 – {maxFinalWager}):
                </label>
                <input
                  type="number"
                  min={0}
                  max={maxFinalWager}
                  value={phoneState.localWager}
                  onChange={(e) => {
                    const val = Number(e.target.value) || 0;
                    setPhoneState((prev) => ({ ...prev, localWager: val }));
                    sendPhonePayload({ type: 'SUBMIT_WAGER', playerId: me.id, wager: val });
                  }}
                  className="w-full bg-slate-950 border border-purple-500/50 rounded-xl px-3 py-2.5 text-base font-black text-amber-400"
                />
              </div>
            )}

            <div className="space-y-2">
              <label className="text-xs font-bold text-slate-300">Your Answer:</label>
              <input
                type="text"
                value={phoneState.localSubmittedAnswer}
                onChange={(e) =>
                  setPhoneState((prev) => ({ ...prev, localSubmittedAnswer: e.target.value }))
                }
                placeholder="Type your answer..."
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-3 text-sm text-white focus:outline-none focus:border-emerald-400"
              />
              <button
                onClick={() => {
                  sendPhonePayload({
                    type: 'SUBMIT_ANSWER',
                    playerId: me.id,
                    answer: phoneState.localSubmittedAnswer.trim()
                  });
                  addToast('Answer locked in!', 'success');
                }}
                className="w-full py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-sm shadow transition"
              >
                {me.hasAnswered ? '✓ Update Locked Answer' : 'Lock In Answer'}
              </button>
            </div>
          </div>
        ) : (
          <div className="text-center py-4 text-xs text-slate-400">
            Watch the Host screen! Controls will appear here when a round or question starts.
          </div>
        )}

        {allowedPowers.length > 0 && (
          <div className="pt-3 border-t border-slate-800 space-y-2.5">
            <div className="text-xs font-bold text-amber-300">
              🕵️ Secretly Arm Powers (Stack multiple at once!):
            </div>
            <div className="grid grid-cols-1 gap-2">
              {allowedPowers.map((k) => {
                const def = POWER_DEFS[k];
                const isArmed = (me.armedPowersList || []).some((ap: any) => ap.powerId === k);
                return (
                  <button
                    key={k}
                    onClick={() => togglePhonePower(k)}
                    className={`p-3 rounded-xl border text-left flex items-center justify-between transition ${
                      isArmed
                        ? 'bg-amber-500 text-slate-950 border-amber-300 font-black'
                        : 'bg-slate-950 border-slate-800 text-white'
                    }`}
                  >
                    <span>
                      {def.icon} {def.name} ({me.powers[k]} left)
                    </span>
                    <span className="text-xs">{isArmed ? 'ARMED ✓' : 'Tap to Arm'}</span>
                  </button>
                );
              })}
              {me.hasArmedPower && (
                <button
                  onClick={() => sendPhonePayload({ type: 'DISARM_POWER', playerId: me.id })}
                  className="py-2 rounded-xl bg-rose-950 text-rose-300 text-xs font-bold"
                >
                  Clear All Armed Powers
                </button>
              )}
            </div>

            {(me.armedPowersList || [])
              .filter(
                (ap: any) =>
                  ap.powerId === 'freeze' || ap.powerId === 'copy' || ap.powerId === 'swap'
              )
              .map((ap: any) => {
                const pLabel =
                  ap.powerId === 'freeze'
                    ? '❄️ Freeze Target'
                    : ap.powerId === 'copy'
                    ? '📋 Copy Target'
                    : '🔄 Swap Pair (Pick 2)';
                return (
                  <div
                    key={ap.powerId}
                    className="bg-slate-950 border border-slate-800 rounded-xl p-3 space-y-2"
                  >
                    <div className="text-xs font-bold text-slate-400">{pLabel}:</div>
                    <div className="flex flex-wrap gap-1.5">
                      {snap.players
                        .filter((x: any) => ap.powerId === 'swap' || x.id !== me.id)
                        .map((cand: any) => {
                          const sel = (ap.targets || []).includes(cand.id);
                          return (
                            <button
                              key={cand.id}
                              onClick={() => togglePhoneTarget(ap.powerId, cand.id)}
                              className={`px-3 py-1.5 rounded-lg text-xs font-bold border ${
                                sel
                                  ? 'bg-indigo-600 border-indigo-400 text-white'
                                  : 'bg-slate-900 border-slate-700 text-slate-300'
                              }`}
                            >
                              {sel ? '✓ ' : ''}
                              {cand.name}
                            </button>
                          );
                        })}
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
