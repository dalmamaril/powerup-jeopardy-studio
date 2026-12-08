import type { PowerDefinition, PowerId } from '../types/trivia';

export const STORAGE_KEY = 'powerup_jeopardy_studio_ts_v1';
export const PHONE_SESSION_KEY = 'powerup_jeopardy_phone_session_ts_v1';

export const POWER_DEFS: Record<PowerId, PowerDefinition> = {
  double: {
    id: 'double',
    name: '2x Multiplier',
    icon: '⚡',
    phase: 'pre',
    targetType: 'none',
    badgeClass: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
    desc: 'Armed BEFORE question. Doubles points gained if right (and doubles loss if penalty is ON).'
  },
  freeze: {
    id: 'freeze',
    name: 'Freeze / Block',
    icon: '❄️',
    phase: 'pre',
    targetType: 'single',
    badgeClass: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40',
    desc: 'Armed BEFORE question on 1 target. Only triggers if YOU answer right—freezes target to 0 pts.'
  },
  copy: {
    id: 'copy',
    name: 'Copy Answer',
    icon: '📋',
    phase: 'answering',
    targetType: 'single',
    badgeClass: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
    desc: "Armed DURING answering. Copies 1 player's submitted answer as your own."
  },
  swap: {
    id: 'swap',
    name: 'Answer Swap',
    icon: '🔄',
    phase: 'answering',
    targetType: 'pair',
    badgeClass: 'bg-purple-500/20 text-purple-300 border-purple-500/40',
    desc: 'Armed DURING answering. Swaps submitted answers between any 2 chosen players.'
  },
  shield: {
    id: 'shield',
    name: 'Shield',
    icon: '🛡️',
    phase: 'anytime',
    targetType: 'none',
    badgeClass: 'bg-sky-500/20 text-sky-300 border-sky-500/40',
    desc: 'Supreme defense! Blocks ALL Freeze, Copy, or Swap powers affecting you.'
  }
};

export const POWER_KEYS: PowerId[] = ['double', 'freeze', 'copy', 'swap', 'shield'];

export function uid(prefix = 'id'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}
