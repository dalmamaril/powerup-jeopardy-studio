export type MediaType = 'none' | 'image' | 'video' | 'audio';

export interface MediaAttachment {
  type: MediaType;
  url: string;
}

export interface QuestionItem {
  id: string;
  category: string;
  clue: string;
  answer: string;
  tags: string[];
  clueMedia: MediaAttachment;
  answerMedia: MediaAttachment;
}

export interface CategoryFolder {
  id: string;
  name: string;
  questions: QuestionItem[];
}

export interface BoardTile {
  id: string;
  points: number;
  clue: string;
  answer: string;
  dailyDouble: boolean;
  mediaType: MediaType;
  mediaUrl: string;
  answerMediaType: MediaType;
  answerMediaUrl: string;
}

export interface BoardCategoryColumn {
  id: string;
  name: string;
  questions: BoardTile[];
}

export interface BoardData {
  id: string;
  name: string;
  categories: BoardCategoryColumn[];
}

export interface SingleQuestionData {
  id: string;
  title: string;
  clue: string;
  answer: string;
  points: number;
  isFinalWager: boolean;
  mediaType: MediaType;
  mediaUrl: string;
  answerMediaType: MediaType;
  answerMediaUrl: string;
}

export type DeckStage =
  | { id: string; type: 'board'; data: BoardData }
  | { id: string; type: 'single'; data: SingleQuestionData };

export interface GameDeck {
  id: string;
  name: string;
  updatedAt: string;
  stages: DeckStage[];
}

export interface SavedRoundTemplate {
  id: string;
  type: 'board' | 'single';
  name: string;
  data: BoardData | SingleQuestionData;
}

export type PowerId = 'double' | 'freeze' | 'copy' | 'swap' | 'shield';
export type PowerPhase = 'pre' | 'answering' | 'anytime';
export type PowerTargetType = 'none' | 'single' | 'pair';

export interface PowerDefinition {
  id: PowerId;
  name: string;
  icon: string;
  phase: PowerPhase;
  targetType: PowerTargetType;
  badgeClass: string;
  desc: string;
}

export interface GameConfig {
  selectedDeckId: string;
  answeringMode: 'everyone' | 'classic';
  answerInputMode: 'phone_text' | 'whiteboard';
  wrongPenalty: boolean;
  dailyDoubleWrongPenalty: boolean;
  enableDailyDoubles: boolean;
  enableCategorySlideshow: boolean;
  preTimerSec: number;
  answeringTimerSec: number;
  powerScope: 'per_board' | 'entire_game';
  finalWrongPenalty: boolean;
  finalZeroCap: number;
  powerQuantities: Record<PowerId, number>;
}

export interface LobbyPlayer {
  id: string;
  name: string;
}

export interface GamePlayer {
  id: string;
  name: string;
  score: number;
  powers: Record<PowerId, number>;
}

export interface ArmedPower {
  casterId: string;
  powerId: PowerId;
  targets: string[];
  timestamp: number;
  locked?: boolean;
}

export interface ResolutionLogEntry {
  type: 'shield' | 'blocked' | 'double' | 'copy' | 'swap' | 'freeze_pending';
  icon: string;
  text: string;
}

export interface TurnState {
  armedPowers: ArmedPower[];
  submissions: Record<string, string>;
  wagers: Record<string, number>;
  judgments: Record<string, boolean>;
  resolutionLog: ResolutionLogEntry[];
  powerRevealCount: number;
  doubledIds?: string[];
  shieldedIds?: string[];
  pendingFreezes?: Array<{ casterId: string; targetId: string }>;
  copyDependencies?: Record<string, string>;
  failedCopyIds?: string[];
  finalAnswers: Record<string, { text: string; badges: string[]; shielded: boolean }>;
  revealBeat: 'powers' | 'scoring';
}

export interface ActiveClue extends BoardTile {
  stageIdx: number;
  catIdx: number;
  qIdx: number;
  categoryName: string;
  isFinalWager: boolean;
  isDailyDoubleActive: boolean;
}

export type GamePhase =
  | 'slideshow'
  | 'board'
  | 'final_wager_setup'
  | 'dd_wager'
  | 'pre_answer'
  | 'answering'
  | 'reveal'
  | 'board_complete'
  | 'podium';

export interface LiveGameState {
  deck: GameDeck;
  config: GameConfig;
  stageIdx: number;
  players: GamePlayer[];
  playedTiles: Record<string, boolean>;
  activePickerId: string;
  lastWinners: string[];
  allMissedLastTurn: boolean;
  highlightedTileKey: string | null;
  phase: GamePhase;
  slideshowIndex: number;
  activeClue: ActiveClue | null;
  ddPickerId: string | null;
  timerRemaining: number;
  timerExpired: boolean;
  turnState: TurnState | null;
}

export interface ToastMessage {
  id: string;
  message: string;
  type: 'info' | 'success' | 'warning' | 'error';
}
