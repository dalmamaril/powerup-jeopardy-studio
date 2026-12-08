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
            onChange={(e) => setPhoneState((prev) => ({ ...prev, roomCode: e.target.value.toUpperCase() }))}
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

  if (!phoneState.selectedPlayerId || !snap.players.some((p: any) => p.id === phoneState.selectedPlayerId)) {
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
            {snap.players.map((p: any) => {
              const isTaken = !!p.claimed;
              return (
                <button
                  key={p.id}
                  disabled={isTaken}
                  onClick={() => {
                    if (isTaken) {
                      addToast(`${p.name} is already claimed by another device!`, 'warning');
                      return;
                    }
                    try {
                      sessionStorage.setItem(PHONE_SESSION_KEY, JSON.stringify({ roomCode: phoneState.roomCode, selectedPlayerId: p.id }));
                    } catch {}
                    setPhoneState((prev) => ({ ...prev, selectedPlayerId: p.id }));
                    sendPhonePayload({ type: 'CLAIM_PLAYER', playerId: p.id });
                  }}
                  className={`w-full py-3.5 px-4 rounded-2xl border text-left font-extrabold flex items-center justify-between transition ${
                    isTaken
                      ? 'bg-slate-950/50 border-slate-800/60 text-slate-500 cursor-not-allowed opacity-60'
                      : 'bg-slate-950 hover:bg-indigo-600/25 border-slate-800 hover:border-indigo-400 text-white'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <span>{p.name}</span>
                    {isTaken && (
                      <span className="px-2 py-0.5 rounded bg-rose-500/15 border border-rose-500/30 text-rose-300 text-[10px] font-black uppercase">
                        TAKEN 🔒
                      </span>
                    )}
                  </span>
                  <span className="text-xs text-amber-400">{p.score} pts</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  const me = snap.players.find((p: any) => p.id === phoneState.selectedPlayerId);
  const isPre = snap.phase === 'pre_answer';
  const isAnswering = snap.phase === 'answering';
  const isReveal = snap.phase === 'reveal';
  const isClueActive = isPre || isAnswering || isReveal;
  const isWhiteboard = snap.answerInputMode === 'whiteboard';
  const canModifyPowers = isPre || isAnswering;
  const armedList: Array<{ powerId: PowerId; targets: string[]; locked?: boolean }> = isClueActive
    ? me.armedPowersList || []
    : [];
  const hasClearablePowers = canModifyPowers && armedList.some((ap) => !ap.locked);

  const configuredQuantities: Record<PowerId, number> = snap.powerQuantities || {
    double: 0,
    freeze: 0,
    copy: 0,
    swap: 0,
    shield: 0
  };

  // Show only powers configured (> 0) for this game; hide any set to 0 in Settings
  const visiblePowers: PowerId[] = POWER_KEYS.filter(
    (k) => (configuredQuantities[k] ?? 0) > 0 || (me.powers?.[k] ?? 0) > 0
  );

  const getPowerAvailability = (k: PowerId): { available: boolean; reason: string } => {
    if (isReveal) return { available: false, reason: 'Reveal Phase' };
    const alreadyLocked = armedList.some((ap) => ap.powerId === k && ap.locked);
    if (alreadyLocked) return { available: false, reason: 'LOCKED IN 🔒' };
    const remaining = me.powers?.[k] ?? 0;
    if (remaining <= 0) return { available: false, reason: '0 Left' };
    if (snap.isFinalWager) return { available: false, reason: 'Final Wager' };
    if (snap.isDailyDouble) return { available: false, reason: 'Daily Double' };
    if (isPre) {
      if (k === 'double' || k === 'freeze' || k === 'shield') {
        return { available: true, reason: 'Tap to Arm' };
      }
      return { available: false, reason: 'Answering Only' };
    }
    if (isAnswering) {
      if (k === 'copy' || k === 'swap' || k === 'shield') {
        return { available: true, reason: 'Tap to Arm' };
      }
      return { available: false, reason: 'Pre-Answer Only' };
    }
    return { available: false, reason: 'Between Clues' };
  };
  const maxFinalWager = me.score <= 0 ? snap.finalZeroCap || 1000 : me.score;

  const togglePhonePower = (powerId: PowerId) => {
    if (!canModifyPowers) return;
    const existing = armedList.find((ap) => ap.powerId === powerId);
    if (existing) {
      if (existing.locked) {
        addToast(`${POWER_DEFS[powerId].name} was locked in before the question and cannot be canceled!`, 'warning');
        return;
      }
      sendPhonePayload({ type: 'DISARM_POWER', playerId: me.id, powerId });
      return;
    }
    const others = snap.players.filter((p: any) => p.id !== me.id);
    let targets: string[] = [];
    if ((powerId === 'freeze' || powerId === 'copy') && others[0]) targets = [others[0].id];
    if (powerId === 'swap' && snap.players.length >= 2) targets = [snap.players[0].id, snap.players[1].id];
    sendPhonePayload({ type: 'ARM_POWER', playerId: me.id, powerId, targets });
  };

  const togglePhoneTarget = (powerId: PowerId, targetId: string) => {
    const armed = armedList.find((ap) => ap.powerId === powerId);
    if (!armed || armed.locked) return;
    const maxT = powerId === 'swap' ? 2 : 1;
    let t = [...(armed.targets || [])];
    if (t.includes(targetId)) {
      t = t.filter((id) => id !== targetId);
    } else {
      if (t.length >= maxT) t.shift();
      t.push(targetId);
    }
    if (powerId === 'swap' && t.length === 1) {
      addToast('⚠️ Select 2 players for Answer Swap!', 'warning');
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
              sendPhonePayload({ type: 'RELEASE_PLAYER', playerId: me.id });
              try {
                sessionStorage.setItem(PHONE_SESSION_KEY, JSON.stringify({ roomCode: phoneState.roomCode, selectedPlayerId: null }));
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
                <label className="text-xs font-bold text-purple-300">Secret Wager (0 – {maxFinalWager}):</label>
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

            {isWhiteboard ? (
              <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-center space-y-1.5">
                <div className="text-2xl">📝</div>
                <div className="text-sm font-black text-amber-300">Whiteboard / Verbal Mode Active</div>
                <p className="text-xs text-slate-300">
                  Write your answer on your whiteboard! You can still arm Copy, Swap, or Shield below.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-300">Your Answer:</label>
                <input
                  type="text"
                  value={phoneState.localSubmittedAnswer}
                  onChange={(e) => setPhoneState((prev) => ({ ...prev, localSubmittedAnswer: e.target.value }))}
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
            )}
          </div>
        ) : (
          <div className="text-center py-4 text-xs text-slate-400">
            Watch the Host screen! Controls will appear here when a round or question starts.
          </div>
        )}

        {visiblePowers.length > 0 && (
          <div className="pt-3 border-t border-slate-800 space-y-2.5">
            <div className="text-xs font-bold text-amber-300">
              {isPre || isAnswering
                ? '🕵️ Secretly Arm Powers (Stack multiple at once!):'
                : '⚡ Your Power Inventory (Strategize Ahead):'}
            </div>
            <div className="grid grid-cols-1 gap-2">
              {visiblePowers.map((k) => {
                const def = POWER_DEFS[k];
                const armedObj = armedList.find((ap) => ap.powerId === k);
                const isArmed = !!armedObj;
                const isLocked = !!armedObj?.locked || (isArmed && isReveal);
                const remaining = me.powers?.[k] ?? 0;
                const { available, reason } = getPowerAvailability(k);
                const isDisabled = !isLocked && !isArmed && !available;
                return (
                  <button
                    key={k}
                    type="button"
                    disabled={isDisabled || isLocked}
                    onClick={() => {
                      if (!canModifyPowers || (!available && !isArmed)) return;
                      togglePhonePower(k);
                    }}
                    className={`p-3 rounded-xl border text-left flex items-center justify-between transition ${
                      isLocked
                        ? 'bg-amber-500/85 text-slate-950 border-amber-300 font-black opacity-90 cursor-not-allowed'
                        : isArmed
                        ? 'bg-amber-500 text-slate-950 border-amber-300 font-black'
                        : isDisabled
                        ? 'bg-slate-950/40 border-slate-800/60 text-slate-500 opacity-55 cursor-not-allowed'
                        : 'bg-slate-950 hover:border-amber-500/60 border-slate-800 text-white'
                    }`}
                  >
                    <span>
                      {def.icon} {def.name} ({remaining} left)
                    </span>
                    <span className="text-xs font-semibold">
                      {isArmed && isReveal ? 'USED 🔒' : isLocked ? 'LOCKED IN 🔒' : isArmed ? 'ARMED ✓' : reason}
                    </span>
                  </button>
                );
              })}
              {hasClearablePowers && (
                <button
                  onClick={() => sendPhonePayload({ type: 'DISARM_POWER', playerId: me.id })}
                  className="py-2 rounded-xl bg-rose-950 text-rose-300 text-xs font-bold"
                >
                  Clear All Armed Powers
                </button>
              )}
            </div>

            {canModifyPowers && armedList
              .filter((ap) => !ap.locked && (ap.powerId === 'freeze' || ap.powerId === 'copy' || ap.powerId === 'swap'))
              .map((ap) => {
                const isInvalidSwap = ap.powerId === 'swap' && (ap.targets || []).length !== 2;
                const pLabel = ap.powerId === 'freeze' ? '❄️ Freeze Target' : ap.powerId === 'copy' ? '📋 Copy Target' : '🔄 Swap Pair (Pick 2)';
                return (
                  <div
                    key={ap.powerId}
                    className={`bg-slate-950 border rounded-xl p-3 space-y-2 ${
                      isInvalidSwap ? 'border-amber-500/80' : 'border-slate-800'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-400">{pLabel}:</span>
                      {isInvalidSwap && (
                        <span className="text-[11px] font-bold text-amber-400 animate-pulse">
                          ⚠️ Pick 2 players!
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {snap.players
                        .filter((x: any) => ap.powerId === 'swap' || x.id !== me.id)
                        .map((cand: any) => {
                          const sel = (ap.targets || []).includes(cand.id);
                          return (
                            <button
                              key={cand.id}
                              onClick={() => togglePhoneTarget(ap.powerId, cand.id)}
                              className={`px-3 py-1.5 rounded-lg text-xs font-bold border ${sel ? 'bg-indigo-600 border-indigo-400 text-white' : 'bg-slate-900 border-slate-700 text-slate-300'}`}
                            >
                              {sel ? '✓ ' : ''}{cand.name}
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

export function HostCompanionView({
  hostState,
  setHostState,
  connectHostToRoom,
  sendHostAction,
  toasts
}: {
  hostState: {
    roomCode: string;
    hostPin: string;
    connected: boolean;
    authenticated: boolean;
    authError: string;
    reconnecting: boolean;
    snapshot: any;
  };
  setHostState: React.Dispatch<React.SetStateAction<{
    roomCode: string;
    hostPin: string;
    connected: boolean;
    authenticated: boolean;
    authError: string;
    reconnecting: boolean;
    snapshot: any;
  }>>;
  connectHostToRoom: (code: string, pin: string) => void;
  sendHostAction: (payload: Record<string, any>) => void;
  toasts: ToastMessage[];
}) {
  const snap = hostState.snapshot;

  if (!hostState.connected || !hostState.authenticated || !snap) {
    return (
      <div className="min-h-screen bg-[#090d16] text-slate-100 flex items-center justify-center p-4">
        <ToastList toasts={toasts} />
        <div className="w-full max-w-sm bg-slate-900 border border-amber-500/40 rounded-3xl p-6 space-y-5 shadow-2xl">
          <div className="text-center">
            <div className="text-3xl mb-2">🔐</div>
            <h1 className="text-xl font-black text-white">Host Private Tracker</h1>
            <p className="text-xs text-slate-400 mt-1">
              {hostState.reconnecting && hostState.roomCode
                ? `Verifying Room ${hostState.roomCode}...`
                : 'Enter the 4-letter Room Code and 4-digit Host PIN'}
            </p>
          </div>
          {hostState.authError && (
            <div className="px-3.5 py-2.5 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-200 text-xs font-bold text-center">
              {hostState.authError}
            </div>
          )}
          <div className="space-y-3">
            <div>
              <label className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                Room Code
              </label>
              <input
                type="text"
                maxLength={4}
                value={hostState.roomCode}
                onChange={(e) =>
                  setHostState((prev) => ({
                    ...prev,
                    roomCode: e.target.value.toUpperCase(),
                    authError: ''
                  }))
                }
                placeholder="ABCD"
                className="w-full bg-slate-950 border-2 border-slate-700 focus:border-amber-500 rounded-2xl px-4 py-2.5 text-center font-mono text-xl font-black uppercase tracking-widest text-white focus:outline-none"
              />
            </div>
            <div>
              <label className="text-[11px] font-bold uppercase tracking-wider text-amber-300 block mb-1">
                Host Secret PIN
              </label>
              <input
                type="password"
                inputMode="numeric"
                maxLength={4}
                value={hostState.hostPin}
                onChange={(e) =>
                  setHostState((prev) => ({
                    ...prev,
                    hostPin: e.target.value.replace(/\D/g, '').slice(0, 4),
                    authError: ''
                  }))
                }
                placeholder="••••"
                className="w-full bg-slate-950 border-2 border-amber-500/60 rounded-2xl px-4 py-2.5 text-center font-mono text-2xl font-black tracking-widest text-amber-300 focus:outline-none"
              />
            </div>
          </div>
          <button
            onClick={() => connectHostToRoom(hostState.roomCode, hostState.hostPin)}
            className="w-full py-3.5 rounded-2xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-sm shadow-lg"
          >
            Unlock Host View →
          </button>
        </div>
      </div>
    );
  }

  const hostData = snap.hostSecrets;

  return (
    <div className="min-h-screen bg-[#090d16] text-slate-100 max-w-2xl mx-auto p-4 sm:p-6 space-y-4">
      <ToastList toasts={toasts} />
      <div className="bg-slate-900 border border-amber-500/40 rounded-2xl p-4 flex items-center justify-between gap-3">
        <div>
          <div className="text-xs text-amber-300 font-bold flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-400" />
            <span>HOST PRIVATE SCREEN • ROOM {hostState.roomCode}</span>
          </div>
          <div className="text-base font-black text-white mt-0.5">
            Phase: {snap.phase.replace('_', ' ').toUpperCase()}
          </div>
        </div>
        <div className="flex items-center gap-2">
          {snap.phase === 'pre_answer' && (
            <button
              onClick={() => sendHostAction({ type: 'HOST_ADVANCE_TO_ANSWERING' })}
              className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black shadow"
            >
              Show Question →
            </button>
          )}
          {snap.phase === 'answering' && (
            <button
              onClick={() => sendHostAction({ type: 'HOST_LOCK_AND_REVEAL' })}
              className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black shadow"
            >
              Lock &amp; Reveal →
            </button>
          )}
        </div>
      </div>

      {hostData && (snap.phase === 'pre_answer' || snap.phase === 'answering' || snap.phase === 'reveal') ? (
        <div className="bg-slate-900 border border-slate-800 rounded-3xl p-5 space-y-4">
          <div className="bg-emerald-950/50 border border-emerald-500/40 rounded-2xl p-3.5">
            <div className="text-[11px] font-black uppercase text-emerald-400">Official Answer</div>
            <div className="text-base font-black text-white mt-0.5">{hostData.officialAnswer}</div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {snap.players.map((p: any) => {
              const pSecrets = hostData.players?.[p.id] || { armedPowers: [], submission: '', wager: 0 };
              const hasSub = pSecrets.submission && pSecrets.submission.trim() !== '';
              return (
                <div key={p.id} className="bg-slate-950 border border-slate-800 rounded-2xl p-3.5 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-black text-white">
                      {p.name} <span className="text-xs text-amber-400">({p.score} pts)</span>
                    </span>
                    {snap.phase === 'answering' && snap.answerInputMode !== 'whiteboard' && (
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${hasSub ? 'bg-emerald-500/20 text-emerald-300' : 'bg-slate-800 text-slate-400'}`}>
                        {hasSub ? 'LOCKED IN' : 'WAITING'}
                      </span>
                    )}
                  </div>

                  {(snap.isFinalWager || snap.isDailyDouble) && (
                    <div className="text-xs text-purple-300 font-bold">Wager: {pSecrets.wager} pts</div>
                  )}

                  {snap.phase === 'answering' && (
                    <div className="text-xs bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-emerald-200 font-mono break-words">
                      {snap.answerInputMode === 'whiteboard'
                        ? '📝 Written on Whiteboard'
                        : hasSub
                        ? pSecrets.submission
                        : 'Waiting for answer...'}
                    </div>
                  )}

                  <div className="flex flex-wrap gap-1.5">
                    {pSecrets.armedPowers.length === 0 ? (
                      <span className="text-xs text-slate-500">No powers armed</span>
                    ) : (
                      pSecrets.armedPowers.map((ap: any, idx: number) => {
                        const def = POWER_DEFS[ap.powerId as PowerId];
                        return (
                          <span key={idx} className={`px-2.5 py-1 rounded-lg border text-xs font-bold ${def.badgeClass}`}>
                            {def.icon} {def.name}{ap.targetSummary ? ` → ${ap.targetSummary}` : ''}
                          </span>
                        );
                      })
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 space-y-3">
          <div className="text-xs font-bold uppercase text-slate-400">Live Scoreboard &amp; Remaining Powers</div>
          {snap.players.map((p: any) => (
            <div key={p.id} className="bg-slate-950 border border-slate-800 rounded-2xl p-3.5 flex items-center justify-between gap-2">
              <div>
                <div className="font-bold text-sm text-white">{p.name}</div>
                <div className="flex flex-wrap gap-1 mt-1">
                  {POWER_KEYS.map((k) => (
                    <span key={k} className="px-2 py-0.5 rounded bg-slate-900 text-xs text-slate-300">
                      {POWER_DEFS[k].icon} {p.powers[k] || 0}
                    </span>
                  ))}
                </div>
              </div>
              <span className="font-black text-base text-amber-400">{p.score} pts</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
