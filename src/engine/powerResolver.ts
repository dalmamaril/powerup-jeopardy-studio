import { POWER_KEYS } from '../constants/powers';
import type {
  GameConfig,
  GamePlayer,
  LiveGameState,
  PowerId,
  ResolutionLogEntry,
  TurnState
} from '../types/trivia';

export function buildStartingPowers(config: GameConfig): Record<PowerId, number> {
  const isClassic = config.answeringMode === 'classic';
  const powers = {} as Record<PowerId, number>;
  POWER_KEYS.forEach((k) => {
    if (isClassic && (k === 'copy' || k === 'swap')) {
      powers[k] = 0;
    } else {
      powers[k] = config.powerQuantities[k] ?? 0;
    }
  });
  return powers;
}

export function resolveAllPowerClashes(game: LiveGameState) {
  const ts = game.turnState!;
  const armedList = [...ts.armedPowers].sort((a, b) => a.timestamp - b.timestamp);
  const log: ResolutionLogEntry[] = [];
  const shieldLog: ResolutionLogEntry[] = [];

  const updatedPlayers: GamePlayer[] = game.players.map((p) => ({
    ...p,
    powers: { ...p.powers }
  }));

  armedList.forEach((ap) => {
    const caster = updatedPlayers.find((p) => p.id === ap.casterId);
    if (caster && (caster.powers[ap.powerId] || 0) > 0) {
      caster.powers[ap.powerId]--;
    }
  });

  const shieldedIds = new Set<string>(
    armedList.filter((ap) => ap.powerId === 'shield').map((ap) => ap.casterId)
  );
  shieldedIds.forEach((id) => {
    const p = updatedPlayers.find((x) => x.id === id);
    shieldLog.push({
      type: 'shield',
      icon: '🛡️',
      text: `${p?.name} activated SHIELD! Immune to all interference powers this turn.`
    });
  });

  const originalAnswers: Record<string, string> = {};
  const workingAnswers: Record<string, string> = {};
  const badges: Record<string, string[]> = {};
  updatedPlayers.forEach((p) => {
    const orig = ts.submissions[p.id] || '';
    originalAnswers[p.id] = orig;
    workingAnswers[p.id] = orig;
    badges[p.id] = [];
  });

  const doubledIds = new Set<string>(
    armedList.filter((ap) => ap.powerId === 'double').map((ap) => ap.casterId)
  );
  doubledIds.forEach((id) => {
    const p = updatedPlayers.find((x) => x.id === id);
    badges[id].push('⚡ 2x Multiplier');
    log.push({
      type: 'double',
      icon: '⚡',
      text: `${p?.name} activated 2x Multiplier!`
    });
  });

  const copyPowers = armedList.filter((ap) => ap.powerId === 'copy');
  const copyDependencies: Record<string, string> = {};
  const failedCopyIds = new Set<string>();

  copyPowers.forEach((ap) => {
    const caster = updatedPlayers.find((p) => p.id === ap.casterId);
    const targetId = ap.targets?.[0];
    const target = updatedPlayers.find((p) => p.id === targetId);
    if (!target || !targetId) return;

    if (shieldedIds.has(targetId)) {
      failedCopyIds.add(ap.casterId);
      badges[ap.casterId].push(`🚫 Copy Blocked (${target.name} Shielded)`);
      log.push({
        type: 'copy',
        icon: '📋',
        text: `${caster?.name} aimed Copy Answer at ${target.name}...`
      });
      shieldLog.push({
        type: 'blocked',
        icon: '🛡️',
        text: `${caster?.name}'s Copy Answer on ${target.name} was BLOCKED by Shield (Auto-Wrong)!`
      });
    } else {
      copyDependencies[ap.casterId] = targetId;
      workingAnswers[ap.casterId] = originalAnswers[targetId];
      badges[ap.casterId].push(`📋 Copied ${target.name}`);
      log.push({
        type: 'copy',
        icon: '📋',
        text: `${caster?.name} copied ${target.name}'s answer!`
      });
    }
  });

  const swapPowers = armedList.filter((ap) => ap.powerId === 'swap');
  swapPowers.forEach((ap) => {
    const caster = updatedPlayers.find((p) => p.id === ap.casterId);
    const [t1, t2] = ap.targets || [];
    const p1 = updatedPlayers.find((p) => p.id === t1);
    const p2 = updatedPlayers.find((p) => p.id === t2);
    if (!p1 || !p2 || !t1 || !t2 || t1 === t2) return;

    const t1Blocked = shieldedIds.has(t1) && t1 !== ap.casterId;
    const t2Blocked = shieldedIds.has(t2) && t2 !== ap.casterId;

    if (t1Blocked || t2Blocked) {
      const shieldedName = t1Blocked ? p1.name : p2.name;
      log.push({
        type: 'swap',
        icon: '🔄',
        text: `${caster?.name} aimed Answer Swap (${p1.name} ↔ ${p2.name})...`
      });
      shieldLog.push({
        type: 'blocked',
        icon: '🛡️',
        text: `${caster?.name}'s Answer Swap (${p1.name} ↔ ${p2.name}) was BLOCKED by ${shieldedName}'s Shield and wasted!`
      });
    } else {
      const temp = workingAnswers[t1];
      workingAnswers[t1] = workingAnswers[t2];
      workingAnswers[t2] = temp;
      badges[t1].push(`🔄 Swapped w/ ${p2.name}`);
      badges[t2].push(`🔄 Swapped w/ ${p1.name}`);
      log.push({
        type: 'swap',
        icon: '🔄',
        text: `${caster?.name} swapped answers between ${p1.name} and ${p2.name}!`
      });
    }
  });

  const freezePowers = armedList.filter((ap) => ap.powerId === 'freeze');
  const pendingFreezes: Array<{ casterId: string; targetId: string }> = [];
  freezePowers.forEach((ap) => {
    const caster = updatedPlayers.find((p) => p.id === ap.casterId);
    const targetId = ap.targets?.[0];
    const target = updatedPlayers.find((p) => p.id === targetId);
    if (!target || !targetId) return;

    if (shieldedIds.has(targetId)) {
      log.push({
        type: 'freeze_pending',
        icon: '❄️',
        text: `${caster?.name} aimed Freeze at ${target.name}...`
      });
      shieldLog.push({
        type: 'blocked',
        icon: '🛡️',
        text: `${caster?.name}'s Freeze on ${target.name} was SHATTERED by Shield!`
      });
    } else {
      pendingFreezes.push({ casterId: ap.casterId, targetId });
      log.push({
        type: 'freeze_pending',
        icon: '❄️',
        text: `${caster?.name} aimed Freeze at ${target.name} (triggers ONLY if ${caster?.name} answers right!)`
      });
    }
  });

  const resolutionLog = [...log, ...shieldLog];
  const finalAnswers: TurnState['finalAnswers'] = {};
  const judgments: Record<string, boolean> = {};
  updatedPlayers.forEach((p) => {
    finalAnswers[p.id] = {
      text: workingAnswers[p.id],
      badges: badges[p.id],
      shielded: shieldedIds.has(p.id)
    };
    judgments[p.id] = false;
  });

  return {
    updatedPlayers,
    resolutionLog,
    doubledIds: Array.from(doubledIds),
    shieldedIds: Array.from(shieldedIds),
    pendingFreezes,
    copyDependencies,
    failedCopyIds: Array.from(failedCopyIds),
    finalAnswers,
    judgments
  };
}

export function getSyncedJudgments(
  players: GamePlayer[],
  turnState: TurnState | null
): Record<string, boolean> {
  if (!turnState) return {};
  const next = { ...(turnState.judgments || {}) };
  const failedSet = new Set(turnState.failedCopyIds || []);
  const deps = turnState.copyDependencies || {};

  failedSet.forEach((id) => {
    next[id] = false;
  });

  for (let i = 0; i < players.length; i++) {
    Object.entries(deps).forEach(([casterId, targetId]) => {
      next[casterId] = !!next[targetId];
    });
  }
  return next;
}

export function computePlayerDelta(
  game: LiveGameState,
  playerId: string,
  isRight: boolean,
  isFrozen: boolean,
  isDoubled: boolean
): number {
  const q = game.activeClue;
  if (!q || isFrozen || !game.turnState) return 0;
  const isEveryoneMode = game.config.answeringMode === 'everyone';
  if (q.isDailyDoubleActive && !isEveryoneMode && playerId !== game.ddPickerId) return 0;

  const usesIndividualWager = q.isFinalWager || (q.isDailyDoubleActive && isEveryoneMode);
  const basePts = usesIndividualWager ? (game.turnState.wagers[playerId] ?? 0) : (q.points || 0);
  const mult = !q.isFinalWager && !q.isDailyDoubleActive && isDoubled ? 2 : 1;

  if (isRight) return basePts * mult;
  const penaltyEnabled = q.isFinalWager
    ? game.config.finalWrongPenalty
    : q.isDailyDoubleActive
    ? (game.config.dailyDoubleWrongPenalty ?? true)
    : game.config.wrongPenalty;
  return penaltyEnabled ? -(basePts * mult) : 0;
}
