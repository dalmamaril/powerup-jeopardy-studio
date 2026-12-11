import type { BoardData, CategoryFolder, GameDeck, SavedRoundTemplate } from '../types/trivia';
import { uid } from '../constants/powers';
import savedRoundsJson from './savedRounds.json';

const categoryModules = import.meta.glob('./categories/*.json', { eager: true });
// Any JSON in src/data with a `stages` array is a built-in deck (scripts/seed-firestore.mjs uses the same rule).
const deckModules = import.meta.glob('./*.json', { eager: true });

export function loadBuiltInCategories(): CategoryFolder[] {
  return Object.entries(categoryModules).map(([path, mod]: [string, any]) => {
    const data = mod.default || mod;
    const fallbackName = path.split('/').pop()?.replace('.json', '') || 'Category';
    return {
      id: data.id || `folder_${fallbackName}`,
      name: data.name || fallbackName,
      questions: Array.isArray(data.questions) ? data.questions : []
    };
  });
}

export function mergeBuiltInCategories(savedFolders: CategoryFolder[]): CategoryFolder[] {
  const builtIn = loadBuiltInCategories();
  const existingIds = new Set(savedFolders.map((f) => f.id));
  const existingNames = new Set(savedFolders.map((f) => f.name.trim().toLowerCase()));

  const missingFolders = builtIn.filter(
    (b) => !existingIds.has(b.id) && !existingNames.has(b.name.trim().toLowerCase())
  );

  return missingFolders.length > 0 ? [...savedFolders, ...missingFolders] : savedFolders;
}

export function loadStarterDecks(): GameDeck[] {
  return Object.values(deckModules)
    .map((mod: any) => mod.default || mod)
    .filter((d: any) => d && !Array.isArray(d) && Array.isArray(d.stages)) as GameDeck[];
}

export function mergeStarterDecks(savedDecks: GameDeck[]): GameDeck[] {
  const builtIn = loadStarterDecks();
  const existingIds = new Set(savedDecks.map((d) => d.id));
  const missingDecks = builtIn.filter((b) => !existingIds.has(b.id));
  return missingDecks.length > 0 ? [...missingDecks, ...savedDecks] : savedDecks;
}

export function loadBuiltInSavedRounds(): SavedRoundTemplate[] {
  return savedRoundsJson as SavedRoundTemplate[];
}

export function createBlankBoard(
  name = 'New Jeopardy Round',
  numCats = 4,
  numRows = 4,
  basePts = 200
): BoardData {
  return {
    id: uid('board'),
    name,
    categories: Array.from({ length: numCats }).map((_, cIdx) => ({
      id: uid('cat'),
      name: `Category ${cIdx + 1}`,
      questions: Array.from({ length: numRows }).map((__, rIdx) => ({
        id: uid('q'),
        points: (rIdx + 1) * basePts,
        clue: `Sample clue for Category ${cIdx + 1} (${(rIdx + 1) * basePts} pts)`,
        answer: `Sample Answer ${rIdx + 1}`,
        dailyDouble: false,
        mediaType: 'none',
        mediaUrl: '',
        answerMediaType: 'none',
        answerMediaUrl: ''
      }))
    }))
  };
}
