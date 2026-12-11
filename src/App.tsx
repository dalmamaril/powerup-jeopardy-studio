import React, { useCallback, useEffect, useRef, useState } from 'react';
import Peer, { type DataConnection } from 'peerjs';
import {
  PHONE_SESSION_KEY,
  POWER_DEFS,
  POWER_KEYS,
  STORAGE_KEY,
  uid
} from './constants/powers';
import {
  loadBuiltInCategories,
  loadBuiltInSavedRounds,
  loadStarterDecks,
  mergeBuiltInCategories,
  mergeStarterDecks
} from './data/loadLibrary';
import {
  buildStartingPowers,
  computePlayerDelta,
  getSyncedJudgments,
  resolveAllPowerClashes
} from './engine/powerResolver';
import { SoundFX } from './engine/soundFX';
import { ConfirmDeleteModal, ToastList } from './components/common/CommonUI';
import { CloudGateScreen } from './components/common/CloudGate';
import { useCloudAuth } from './data/cloudAuth';
import { useCloudLibrary } from './data/cloudLibrary';
import { firebaseEnabled } from './firebase';
import {
  HostSecretInputModal,
  LiveGameplayView,
  ManualScoreModal,
  PowersUsedModal
} from './components/game/LiveGameplayView';
import { PlayLobbyView, SettingsView } from './components/lobby/LobbyAndSettings';
import {
  HostCompanionView,
  PhoneControllerView,
  type PhoneState
} from './components/phone/PhoneControllerView';
import { DeckStudioView, type LibraryModalTarget } from './components/studio/DeckStudioView';
import { SingleEditorModal, TileEditorModal } from './components/studio/Editors';
import { UnifiedLibraryModal } from './components/studio/UnifiedLibraryModal';
import type {
  ActiveClue,
  CategoryFolder,
  GameConfig,
  GameDeck,
  GamePlayer,
  LiveGameState,
  LobbyPlayer,
  PowerId,
  SavedRoundTemplate,
  ToastMessage
} from './types/trivia';

const ROOM_CODE_STORAGE_KEY = 'powerup_jeopardy_room_code_v1';

// Phones and the host companion get everything over PeerJS; only the stage display talks to Firebase.
const IS_STAGE_MODE = (() => {
  const mode = new URLSearchParams(window.location.search).get('mode');
  return mode !== 'phone' && mode !== 'host';
})();
// When Firebase is configured, the deck library lives in Firestore instead of localStorage.
const USE_CLOUD_LIBRARY = firebaseEnabled && IS_STAGE_MODE;

function getOrCreatePersistentRoomCode(): string {
  try {
    const params = new URLSearchParams(window.location.search);
    const urlRoom = (params.get('room') || '').trim().toUpperCase();
    if (/^[A-Z0-9]{4}$/.test(urlRoom)) {
      localStorage.setItem(ROOM_CODE_STORAGE_KEY, urlRoom);
      return urlRoom;
    }
    const saved = (localStorage.getItem(ROOM_CODE_STORAGE_KEY) || '').trim().toUpperCase();
    if (/^[A-Z0-9]{4}$/.test(saved)) {
      const url = new URL(window.location.href);
      if (url.searchParams.get('room') !== saved) {
        url.searchParams.set('room', saved);
        window.history.replaceState({}, '', url.toString());
      }
      return saved;
    }
  } catch {}
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 4; i++) code += chars[Math.floor(Math.random() * chars.length)];
  try {
    localStorage.setItem(ROOM_CODE_STORAGE_KEY, code);
    const url = new URL(window.location.href);
    url.searchParams.set('room', code);
    window.history.replaceState({}, '', url.toString());
  } catch {}
  return code;
}

export default function App() {
  const [decks, setDecks] = useState<GameDeck[]>(() => loadStarterDecks());
  const [questionFolders, setQuestionFolders] = useState<CategoryFolder[]>(() =>
    loadBuiltInCategories()
  );
  const [savedRounds, setSavedRounds] = useState<SavedRoundTemplate[]>(() =>
    loadBuiltInSavedRounds()
  );
  const [editingDeckId, setEditingDeckId] = useState<string>(() => loadStarterDecks()[0]?.id || 'deck_christmas_starter');

  const [config, setConfig] = useState<GameConfig>(() => ({
    selectedDeckId: loadStarterDecks()[0]?.id || 'deck_christmas_starter',
    answeringMode: 'everyone',
    answerInputMode: 'phone_text',
    wrongPenalty: false,
    dailyDoubleWrongPenalty: true,
    enableDailyDoubles: true,
    enableCategorySlideshow: true,
    preTimerSec: 15,
    answeringTimerSec: 30,
    powerScope: 'per_board',
    finalWrongPenalty: true,
    finalZeroCap: 1000,
    powerQuantities: { double: 0, freeze: 0, copy: 0, swap: 0, shield: 0 }
  }));

  const [lobbyPlayers, setLobbyPlayers] = useState<LobbyPlayer[]>([
    { id: 'p_1', name: 'Player 1' },
    { id: 'p_2', name: 'Player 2' },
    { id: 'p_3', name: 'Player 3' },
    { id: 'p_4', name: 'Player 4' }
  ]);

  const [activeView, setActiveView] = useState<'play' | 'settings' | 'decks' | 'phone' | 'host'>('play');
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [game, setGame] = useState<LiveGameState | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [boardMenuOpen, setBoardMenuOpen] = useState(false);

  const [tileEditorTarget, setTileEditorTarget] = useState<{
    deckId: string;
    stageId: string;
    catId: string;
    qId: string;
  } | null>(null);

  const [singleEditorTarget, setSingleEditorTarget] = useState<{
    deckId: string;
    stageId: string;
  } | null>(null);

  const [libraryModalTarget, setLibraryModalTarget] = useState<LibraryModalTarget | null>(null);
  const [manualScorePlayerId, setManualScorePlayerId] = useState<string | null>(null);
  const [hostSecretModalOpen, setHostSecretModalOpen] = useState(false);
  const [powersUsedModalOpen, setPowersUsedModalOpen] = useState(false);

  const [slotMachineModal, setSlotMachineModal] = useState<{
    title: string;
    badge: string;
    currentLabel: string;
    statusText: string;
    accent: 'amber' | 'indigo';
  } | null>(null);

  const [confirmDialog, setConfirmDialog] = useState<{
    title: string;
    message: string;
    confirmLabel?: string;
    onConfirm: () => void;
  } | null>(null);

  // PeerJS Multi-Device Sync
  const [roomCode, setRoomCode] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    const mode = params.get('mode');
    if (mode === 'phone' || mode === 'host') return '';
    return getOrCreatePersistentRoomCode();
  });
  const [hostSecretPin, setHostSecretPin] = useState('');
  const [showHostPin, setShowHostPin] = useState(false);
  const [claimedSeats, setClaimedSeats] = useState<Record<string, string>>({}); // playerId -> conn.peer
  const peerRef = useRef<Peer | null>(null);
  const connectionsRef = useRef<DataConnection[]>([]);
  const verifiedHostPeerIdsRef = useRef<Set<string>>(new Set());

  const claimedSeatsRef = useRef(claimedSeats);
  claimedSeatsRef.current = claimedSeats;

  const hostPinRef = useRef(hostSecretPin);
  hostPinRef.current = hostSecretPin;

  const [phoneState, setPhoneState] = useState<PhoneState>({
    roomCode: '',
    connected: false,
    reconnecting: false,
    selectedPlayerId: null,
    snapshot: null,
    localSubmittedAnswer: '',
    localWager: 0
  });

  const [hostState, setHostState] = useState<{
    roomCode: string;
    hostPin: string;
    connected: boolean;
    authenticated: boolean;
    authError: string;
    reconnecting: boolean;
    snapshot: any;
  }>({
    roomCode: '',
    hostPin: '',
    connected: false,
    authenticated: false,
    authError: '',
    reconnecting: false,
    snapshot: null
  });

  const phoneConnRef = useRef<DataConnection | null>(null);
  const hostConnRef = useRef<DataConnection | null>(null);
  const phoneReconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hostReconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const gameRef = useRef(game);
  gameRef.current = game;
  const configRef = useRef(config);
  configRef.current = config;
  const lobbyPlayersRef = useRef(lobbyPlayers);
  lobbyPlayersRef.current = lobbyPlayers;
  const phoneStateRef = useRef(phoneState);
  phoneStateRef.current = phoneState;

  const addToast = useCallback((message: string, type: ToastMessage['type'] = 'info') => {
    const id = uid('toast');
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3200);
  }, []);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        // In cloud mode the library comes from Firestore; only device settings are read here.
        if (!USE_CLOUD_LIBRARY && Array.isArray(parsed.decks) && parsed.decks.length) {
          const mergedDecks = mergeStarterDecks(parsed.decks);
          setDecks(mergedDecks);
          setEditingDeckId(mergedDecks[0].id);
        }
        if (!USE_CLOUD_LIBRARY && Array.isArray(parsed.questionFolders) && parsed.questionFolders.length) {
          setQuestionFolders(mergeBuiltInCategories(parsed.questionFolders));
        }
        if (!USE_CLOUD_LIBRARY && Array.isArray(parsed.savedRounds)) {
          setSavedRounds(parsed.savedRounds);
        }
        if (parsed.config) {
          setConfig((prev) => ({
            ...prev,
            ...parsed.config,
            dailyDoubleWrongPenalty: parsed.config.dailyDoubleWrongPenalty ?? true
          }));
        }
        if (Array.isArray(parsed.lobbyPlayers) && parsed.lobbyPlayers.length) {
          setLobbyPlayers(parsed.lobbyPlayers);
        }
      }
    } catch {}
  }, []);

  useEffect(() => {
    try {
      if (USE_CLOUD_LIBRARY) {
        // Library is in Firestore; keep this device's settings local (an older local library is left as-is).
        const prev = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
        localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...prev, config, lobbyPlayers }));
      } else {
        localStorage.setItem(
          STORAGE_KEY,
          JSON.stringify({ decks, questionFolders, savedRounds, config, lobbyPlayers })
        );
      }
    } catch {}
  }, [decks, questionFolders, savedRounds, config, lobbyPlayers]);

  const cloudAuth = useCloudAuth(USE_CLOUD_LIBRARY);
  const cloudLibraryStatus = useCloudLibrary({
    enabled: USE_CLOUD_LIBRARY && cloudAuth.status === 'ready',
    decks,
    setDecks,
    folders: questionFolders,
    setFolders: setQuestionFolders,
    rounds: savedRounds,
    setRounds: setSavedRounds,
    onError: (msg) => addToast(msg, 'error')
  });

  // Another host may delete the deck this screen had selected.
  useEffect(() => {
    if (!decks.length) return;
    if (!decks.some((d) => d.id === editingDeckId)) setEditingDeckId(decks[0].id);
    if (!decks.some((d) => d.id === config.selectedDeckId)) {
      setConfig((prev) => ({ ...prev, selectedDeckId: decks[0].id }));
    }
  }, [decks, editingDeckId, config.selectedDeckId]);

  const buildSnapshot = useCallback(
    (includeHostSecrets = false) => {
      const g = gameRef.current;
      const cfg = configRef.current;
      const lp = lobbyPlayersRef.current;

      if (!g) {
        return {
          phase: 'lobby',
          answerInputMode: cfg.answerInputMode || 'phone_text',
          powerQuantities: cfg.powerQuantities,
          players: lp.map((p) => ({
            id: p.id,
            name: p.name,
            score: 0,
            claimed: !!claimedSeatsRef.current[p.id],
            powers: buildStartingPowers(cfg),
            hasAnswered: false,
            hasArmedPower: false,
            armedPowersList: []
          }))
        };
      }

      const ts = g.turnState;
      const hostSecrets =
        includeHostSecrets && g.activeClue && ts
          ? {
              officialAnswer: g.activeClue.answer,
              players: Object.fromEntries(
                g.players.map((p) => {
                  const pArmed = ts.armedPowers.filter((ap) => ap.casterId === p.id);
                  return [
                    p.id,
                    {
                      submission: ts.submissions[p.id] || '',
                      wager: ts.wagers[p.id] ?? 0,
                      armedPowers: pArmed.map((ap) => {
                        const targetNames = (ap.targets || [])
                          .map((tid) => g.players.find((x) => x.id === tid)?.name)
                          .filter(Boolean);
                        const targetSummary =
                          targetNames.length > 0
                            ? ap.powerId === 'swap'
                              ? targetNames.join(' ↔ ')
                              : targetNames.join(', ')
                            : '';
                        return { powerId: ap.powerId, targetSummary, locked: !!ap.locked };
                      })
                    }
                  ];
                })
              )
            }
          : undefined;

      return {
        phase: g.phase,
        clueText: g.activeClue ? g.activeClue.clue : '',
        isFinalWager: g.activeClue ? !!g.activeClue.isFinalWager : false,
        isDailyDouble: g.activeClue ? !!g.activeClue.isDailyDoubleActive : false,
        finalZeroCap: g.config.finalZeroCap || 1000,
        answerInputMode: g.config.answerInputMode || 'phone_text',
        powerQuantities: g.config.powerQuantities,
        hostSecrets,
        players: g.players.map((p) => {
          const isCluePhase = g.phase === 'pre_answer' || g.phase === 'answering' || g.phase === 'reveal';
          const armedList = isCluePhase
            ? (ts?.armedPowers || []).filter((ap) => ap.casterId === p.id)
            : [];
          return {
            id: p.id,
            name: p.name,
            score: p.score,
            claimed: !!claimedSeatsRef.current[p.id],
            powers: p.powers,
            hasAnswered: !!(ts?.submissions?.[p.id] && ts.submissions[p.id].trim() !== ''),
            hasArmedPower: armedList.length > 0,
            armedPowersList: armedList.map((ap) => ({
              powerId: ap.powerId,
              targets: ap.targets || [],
              locked: !!ap.locked
            }))
          };
        })
      };
    },
    []
  );

  const broadcastSnapshot = useCallback(() => {
    connectionsRef.current.forEach((conn) => {
      if (conn && conn.open) {
        const isVerifiedHost = verifiedHostPeerIdsRef.current.has(conn.peer);
        conn.send({ type: 'STATE_SYNC', snapshot: buildSnapshot(isVerifiedHost) });
      }
    });
  }, [buildSnapshot]);

  useEffect(() => {
    broadcastSnapshot();
  }, [game, lobbyPlayers, config, claimedSeats, broadcastSnapshot]);

  const armPlayerPower = useCallback(
    (casterId: string, powerId: PowerId, targets: string[] = []) => {
      setGame((prev) => {
        if (!prev || !prev.turnState) return prev;
        const player = prev.players.find((p) => p.id === casterId);
        const def = POWER_DEFS[powerId];
        if (!player || !def || (player.powers[powerId] || 0) <= 0) return prev;
        if (prev.phase !== 'pre_answer' && prev.phase !== 'answering') return prev;
        if (prev.activeClue?.isDailyDoubleActive || prev.activeClue?.isFinalWager) return prev;

        const existingLocked = prev.turnState.armedPowers.find(
          (ap) => ap.casterId === casterId && ap.powerId === powerId && ap.locked
        );
        if (existingLocked) return prev;

        const filtered = prev.turnState.armedPowers.filter(
          (ap) => !(ap.casterId === casterId && ap.powerId === powerId)
        );
        return {
          ...prev,
          turnState: {
            ...prev.turnState,
            armedPowers: [
              ...filtered,
              { casterId, powerId, targets, timestamp: Date.now(), locked: false }
            ]
          }
        };
      });
    },
    []
  );

  const disarmPlayerPower = useCallback((casterId: string, powerId: PowerId | null = null) => {
    setGame((prev) => {
      if (!prev || !prev.turnState) return prev;
      if (prev.phase !== 'pre_answer' && prev.phase !== 'answering') return prev;
      return {
        ...prev,
        turnState: {
          ...prev.turnState,
          armedPowers: prev.turnState.armedPowers.filter((ap) => {
            if (ap.casterId !== casterId) return true;
            if (ap.locked) return true;
            if (powerId && ap.powerId !== powerId) return true;
            return false;
          })
        }
      };
    });
  }, []);

  const connectPhoneToRoom = useCallback(
    (rawCode: string, preservedPlayerId: string | null = null) => {
      const clean = String(rawCode || '').trim().toUpperCase();
      if (clean.length < 4) {
        addToast('Enter a valid 4-letter Room Code', 'error');
        return;
      }

      if (phoneReconnectTimerRef.current) {
        clearTimeout(phoneReconnectTimerRef.current);
        phoneReconnectTimerRef.current = null;
      }

      const resolvedPlayerId = preservedPlayerId ?? phoneStateRef.current.selectedPlayerId ?? null;

      setPhoneState((prev) => ({
        ...prev,
        roomCode: clean,
        reconnecting: true,
        selectedPlayerId: resolvedPlayerId
      }));

      try {
        sessionStorage.setItem(
          PHONE_SESSION_KEY,
          JSON.stringify({ roomCode: clean, selectedPlayerId: resolvedPlayerId })
        );
      } catch {}

      const scheduleAutoRetry = () => {
        if (phoneReconnectTimerRef.current) clearTimeout(phoneReconnectTimerRef.current);
        phoneReconnectTimerRef.current = setTimeout(() => {
          let latestPlayerId = resolvedPlayerId;
          try {
            const s = JSON.parse(sessionStorage.getItem(PHONE_SESSION_KEY) || 'null');
            if (s && s.roomCode === clean) latestPlayerId = s.selectedPlayerId;
          } catch {}
          connectPhoneToRoom(clean, latestPlayerId);
        }, 2500);
      };

      try {
        if (peerRef.current) peerRef.current.destroy();
        const peer = new Peer();
        peerRef.current = peer;

        peer.on('open', () => {
          const conn = peer.connect(`puj-${clean}`, { reliable: true, metadata: { role: 'player' } });
          phoneConnRef.current = conn;

          conn.on('open', () => {
            setPhoneState((prev) => ({ ...prev, connected: true, reconnecting: false }));
            if (resolvedPlayerId) {
              conn.send({ type: 'CLAIM_PLAYER', playerId: resolvedPlayerId });
            }
            addToast(`Connected to Room ${clean}!`, 'success');
          });

          conn.on('data', (msg: any) => {
            if (!msg) return;
            if (msg.type === 'CLAIM_REJECTED') {
              try {
                sessionStorage.setItem(
                  PHONE_SESSION_KEY,
                  JSON.stringify({ roomCode: clean, selectedPlayerId: null })
                );
              } catch {}
              setPhoneState((prev) => ({ ...prev, selectedPlayerId: null }));
              addToast('⚠️ That player name is already taken by another device!', 'error');
              return;
            }
            if (msg.type === 'STATE_SYNC') {
              setPhoneState((prev) => {
                const phaseChanged = prev.snapshot?.phase !== msg.snapshot.phase;
                return {
                  ...prev,
                  connected: true,
                  reconnecting: false,
                  snapshot: msg.snapshot,
                  localSubmittedAnswer:
                    phaseChanged && msg.snapshot.phase === 'answering'
                      ? ''
                      : prev.localSubmittedAnswer,
                  localWager:
                    phaseChanged && msg.snapshot.phase === 'answering' ? 0 : prev.localWager
                };
              });
            }
          });

          conn.on('close', () => {
            setPhoneState((prev) => ({ ...prev, connected: false, reconnecting: true }));
            scheduleAutoRetry();
          });

          conn.on('error', () => {
            setPhoneState((prev) => ({ ...prev, connected: false, reconnecting: true }));
            scheduleAutoRetry();
          });
        });

        peer.on('error', () => {
          setPhoneState((prev) => ({ ...prev, connected: false, reconnecting: true }));
          scheduleAutoRetry();
        });
      } catch {
        setPhoneState((prev) => ({ ...prev, connected: false, reconnecting: true }));
        scheduleAutoRetry();
      }
    },
    [addToast]
  );

  const connectHostToRoom = useCallback(
    (rawCode: string, rawPin: string) => {
      const cleanCode = String(rawCode || '').trim().toUpperCase();
      const cleanPin = String(rawPin || '').trim();
      if (cleanCode.length < 4) {
        setHostState((prev) => ({ ...prev, authError: 'Enter a valid 4-letter Room Code.' }));
        return;
      }
      if (cleanPin.length < 4) {
        setHostState((prev) => ({ ...prev, authError: 'Enter the 4-digit Host PIN.' }));
        return;
      }

      if (hostReconnectTimerRef.current) {
        clearTimeout(hostReconnectTimerRef.current);
        hostReconnectTimerRef.current = null;
      }

      setHostState((prev) => ({
        ...prev,
        roomCode: cleanCode,
        hostPin: cleanPin,
        reconnecting: true,
        authError: ''
      }));

      const scheduleHostRetry = () => {
        if (hostReconnectTimerRef.current) clearTimeout(hostReconnectTimerRef.current);
        hostReconnectTimerRef.current = setTimeout(() => {
          connectHostToRoom(cleanCode, cleanPin);
        }, 2500);
      };

      try {
        if (peerRef.current) peerRef.current.destroy();
        const peer = new Peer();
        peerRef.current = peer;

        peer.on('open', () => {
          const conn = peer.connect(`puj-${cleanCode}`, { reliable: true, metadata: { role: 'host' } });
          hostConnRef.current = conn;

          conn.on('open', () => {
            setHostState((prev) => ({ ...prev, connected: true, reconnecting: false }));
            conn.send({ type: 'HOST_AUTH', pin: cleanPin });
          });

          conn.on('data', (msg: any) => {
            if (!msg) return;
            if (msg.type === 'HOST_AUTH_RESULT') {
              if (msg.ok) {
                setHostState((prev) => ({
                  ...prev,
                  authenticated: true,
                  authError: '',
                  snapshot: msg.snapshot || prev.snapshot
                }));
              } else {
                setHostState((prev) => ({
                  ...prev,
                  authenticated: false,
                  authError: 'Incorrect 4-digit Host PIN.'
                }));
              }
              return;
            }
            if (msg.type === 'STATE_SYNC' && msg.snapshot?.hostSecrets) {
              setHostState((prev) => ({
                ...prev,
                connected: true,
                authenticated: true,
                reconnecting: false,
                snapshot: msg.snapshot
              }));
            }
          });

          conn.on('close', () => {
            setHostState((prev) => ({ ...prev, connected: false, reconnecting: true }));
            scheduleHostRetry();
          });

          conn.on('error', () => {
            setHostState((prev) => ({ ...prev, connected: false, reconnecting: true }));
            scheduleHostRetry();
          });
        });

        peer.on('error', () => {
          setHostState((prev) => ({ ...prev, connected: false, reconnecting: true }));
          scheduleHostRetry();
        });
      } catch {
        setHostState((prev) => ({ ...prev, connected: false, reconnecting: true }));
        scheduleHostRetry();
      }
    },
    []
  );

  const sendHostAction = (payload: Record<string, any>) => {
    if (hostConnRef.current && hostConnRef.current.open && hostState.authenticated) {
      hostConnRef.current.send({ ...payload, pin: hostState.hostPin });
    }
  };

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const modeParam = params.get('mode');
    const roomParam = params.get('room');
    const pinParam = params.get('pin');

    if (modeParam === 'host') {
      setActiveView('host');
      if (roomParam) {
        setHostState((prev) => ({
          ...prev,
          roomCode: roomParam.toUpperCase(),
          hostPin: pinParam || ''
        }));
        if (pinParam && pinParam.length === 4) {
          connectHostToRoom(roomParam, pinParam);
        }
      }
      return;
    }

    if (modeParam === 'phone') {
      setActiveView('phone');
      let savedSession: any = null;
      try {
        savedSession = JSON.parse(sessionStorage.getItem(PHONE_SESSION_KEY) || 'null');
      } catch {}
      const targetRoom = (roomParam || savedSession?.roomCode || '').toUpperCase();
      const restoredPlayerId =
        savedSession && savedSession.roomCode === targetRoom ? savedSession.selectedPlayerId : null;
      if (restoredPlayerId) {
        setPhoneState((prev) => ({
          ...prev,
          roomCode: targetRoom,
          selectedPlayerId: restoredPlayerId
        }));
      }
      if (targetRoom) {
        connectPhoneToRoom(targetRoom, restoredPlayerId);
      }
      return;
    }

    const code = getOrCreatePersistentRoomCode();
    const generatedPin = String(Math.floor(1000 + Math.random() * 9000));
    setRoomCode(code);
    setHostSecretPin(generatedPin);

    try {
      const peer = new Peer(`puj-${code}`);
      peerRef.current = peer;

      peer.on('connection', (conn) => {
        connectionsRef.current.push(conn);
        conn.on('open', () => {
          conn.send({ type: 'STATE_SYNC', snapshot: buildSnapshot(false) });
        });

        conn.on('data', (msg: any) => {
          if (!msg) return;

          if (msg.type === 'CLAIM_PLAYER') {
            const pid = String(msg.playerId || '');
            if (!pid) return;
            const currentOwner = claimedSeatsRef.current[pid];
            if (currentOwner && currentOwner !== conn.peer) {
              conn.send({ type: 'CLAIM_REJECTED', playerId: pid });
              return;
            }
            setClaimedSeats((prev) => {
              const next: Record<string, string> = {};
              Object.entries(prev).forEach(([k, owner]) => {
                if (owner !== conn.peer) next[k] = owner;
              });
              next[pid] = conn.peer;
              return next;
            });
            return;
          }

          if (msg.type === 'RELEASE_PLAYER') {
            const pid = String(msg.playerId || '');
            setClaimedSeats((prev) => {
              const next = { ...prev };
              if (!pid || next[pid] === conn.peer) {
                Object.entries(next).forEach(([k, owner]) => {
                  if (owner === conn.peer) delete next[k];
                });
              }
              return next;
            });
            return;
          }

          if (msg.type === 'HOST_AUTH') {
            const ok = String(msg.pin || '') === hostPinRef.current;
            if (ok) {
              verifiedHostPeerIdsRef.current.add(conn.peer);
              conn.send({ type: 'HOST_AUTH_RESULT', ok: true, snapshot: buildSnapshot(true) });
            } else {
              verifiedHostPeerIdsRef.current.delete(conn.peer);
              conn.send({ type: 'HOST_AUTH_RESULT', ok: false });
            }
            return;
          }

          if (!gameRef.current) return;

          if (msg.type === 'SUBMIT_ANSWER') {
            setGame((prev) =>
              prev && prev.turnState
                ? {
                    ...prev,
                    turnState: {
                      ...prev.turnState,
                      submissions: {
                        ...prev.turnState.submissions,
                        [msg.playerId]: (msg.answer || '').trim()
                      }
                    }
                  }
                : prev
            );
          } else if (msg.type === 'SUBMIT_WAGER') {
            setGame((prev) => {
              if (!prev || !prev.turnState) return prev;
              const p = prev.players.find((x) => x.id === msg.playerId);
              const maxW = p && p.score <= 0 ? prev.config.finalZeroCap || 1000 : p?.score || 0;
              const clamped = Math.max(0, Math.min(maxW, Number(msg.wager) || 0));
              return {
                ...prev,
                turnState: {
                  ...prev.turnState,
                  wagers: { ...prev.turnState.wagers, [msg.playerId]: clamped }
                }
              };
            });
          } else if (msg.type === 'ARM_POWER') {
            armPlayerPower(msg.playerId, msg.powerId, msg.targets || []);
          } else if (msg.type === 'DISARM_POWER') {
            disarmPlayerPower(msg.playerId, msg.powerId || null);
          } else if (msg.type === 'HOST_ADVANCE_TO_ANSWERING') {
            if (!verifiedHostPeerIdsRef.current.has(conn.peer) && String(msg.pin || '') !== hostPinRef.current) return;
            SoundFX.reveal();
            setGame((prev) => {
              if (!prev || !prev.turnState || prev.phase !== 'pre_answer') return prev;
              const lockedArmed = prev.turnState.armedPowers.map((ap) =>
                ap.powerId === 'double' || ap.powerId === 'freeze' ? { ...ap, locked: true } : ap
              );
              return {
                ...prev,
                phase: 'answering',
                timerRemaining: prev.config.answeringTimerSec,
                timerExpired: false,
                turnState: { ...prev.turnState, armedPowers: lockedArmed }
              };
            });
          } else if (msg.type === 'HOST_LOCK_AND_REVEAL') {
            if (!verifiedHostPeerIdsRef.current.has(conn.peer) && String(msg.pin || '') !== hostPinRef.current) return;
            SoundFX.powerClash();
            setGame((prev) => {
              if (!prev || !prev.turnState || prev.phase !== 'answering') return prev;
              const cleaned = {
                ...prev,
                turnState: {
                  ...prev.turnState,
                  armedPowers: prev.turnState.armedPowers.filter(
                    (ap) => ap.powerId !== 'swap' || (Array.isArray(ap.targets) && ap.targets.length === 2)
                  )
                }
              };
              const resolved = resolveAllPowerClashes(cleaned);
              const totalLogs = resolved.resolutionLog.length;
              return {
                ...cleaned,
                phase: 'reveal',
                players: resolved.updatedPlayers,
                turnState: {
                  ...cleaned.turnState,
                  resolutionLog: resolved.resolutionLog,
                  doubledIds: resolved.doubledIds,
                  shieldedIds: resolved.shieldedIds,
                  pendingFreezes: resolved.pendingFreezes,
                  copyDependencies: resolved.copyDependencies,
                  failedCopyIds: resolved.failedCopyIds,
                  finalAnswers: resolved.finalAnswers,
                  judgments: resolved.judgments,
                  powerRevealCount: totalLogs > 0 ? 1 : 0,
                  revealBeat: totalLogs > 0 ? 'powers' : 'scoring'
                }
              };
            });
          }
        });

        conn.on('close', () => {
          verifiedHostPeerIdsRef.current.delete(conn.peer);
          setClaimedSeats((prev) => {
            const next = { ...prev };
            Object.entries(next).forEach(([k, owner]) => {
              if (owner === conn.peer) delete next[k];
            });
            return next;
          });
          connectionsRef.current = connectionsRef.current.filter((c) => c !== conn);
        });
      });

      peer.on('error', () => setRoomCode('OFFLINE'));
    } catch {
      setRoomCode('OFFLINE');
    }

    return () => {
      if (peerRef.current) peerRef.current.destroy();
    };
  }, [buildSnapshot, armPlayerPower, disarmPlayerPower, connectPhoneToRoom, connectHostToRoom]);

  useEffect(() => {
    if (!game || (game.phase !== 'pre_answer' && game.phase !== 'answering')) return;
    if (game.timerExpired || !game.timerRemaining || game.timerRemaining <= 0) return;

    const interval = setInterval(() => {
      setGame((prev) => {
        if (!prev || (prev.phase !== 'pre_answer' && prev.phase !== 'answering')) return prev;
        if (prev.timerRemaining <= 1) {
          SoundFX.timesUp();
          addToast("⏰ Time's Up! Host can advance when ready.", 'warning');
          return { ...prev, timerRemaining: 0, timerExpired: true };
        }
        if (prev.timerRemaining - 1 <= 5) {
          SoundFX.playTone(760, 'sine', 0.06, 0.07);
        }
        return { ...prev, timerRemaining: prev.timerRemaining - 1 };
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [game?.phase, game?.timerExpired, game?.timerRemaining, addToast]);

  const sendPhonePayload = (payload: Record<string, any>) => {
    if (phoneConnRef.current && phoneConnRef.current.open) {
      phoneConnRef.current.send(payload);
    }
  };

  const openPhoneCompanionTab = () => {
    const url = new URL(window.location.href);
    url.searchParams.delete('mode');
    url.searchParams.set('mode', 'phone');
    if (roomCode && roomCode !== 'OFFLINE') {
      url.searchParams.set('room', roomCode);
    }
    window.open(url.toString(), '_blank');
  };

  const openHostCompanionTab = () => {
    const url = new URL(window.location.href);
    url.searchParams.delete('mode');
    url.searchParams.set('mode', 'host');
    if (roomCode && roomCode !== 'OFFLINE') {
      url.searchParams.set('room', roomCode);
    }
    if (hostSecretPin) {
      url.searchParams.set('pin', hostSecretPin);
    }
    window.open(url.toString(), '_blank');
  };

  const buildClueStartState = (
    baseGame: LiveGameState,
    clueObj: Omit<ActiveClue, 'isDailyDoubleActive'>
  ): LiveGameState => {
    const isDDActive =
      clueObj.dailyDouble && baseGame.config.enableDailyDoubles && !clueObj.isFinalWager;
    const activeClue: ActiveClue = { ...clueObj, isDailyDoubleActive: isDDActive };

    const wagers: Record<string, number> = {};
    baseGame.players.forEach((p) => {
      if (isDDActive) {
        const maxW = p.score <= 0 ? clueObj.points : Math.max(p.score, clueObj.points);
        wagers[p.id] = Math.min(clueObj.points, maxW);
      } else {
        wagers[p.id] = 0;
      }
    });

    const turnState = {
      armedPowers: [],
      submissions: {},
      wagers,
      judgments: {},
      resolutionLog: [],
      powerRevealCount: 0,
      finalAnswers: {},
      revealBeat: 'powers' as const
    };

    if (isDDActive) {
      SoundFX.dailyDouble();
      return {
        ...baseGame,
        activeClue,
        turnState,
        ddPickerId: baseGame.activePickerId || baseGame.players[0].id,
        phase: 'dd_wager'
      };
    }

    if (clueObj.isFinalWager) {
      SoundFX.reveal();
      return { ...baseGame, activeClue, turnState, phase: 'final_wager_setup' };
    }

    const anyPrePower = baseGame.players.some(
      (p) => (p.powers.double || 0) > 0 || (p.powers.freeze || 0) > 0
    );
    if (anyPrePower) {
      return {
        ...baseGame,
        activeClue,
        turnState,
        phase: 'pre_answer',
        timerRemaining: baseGame.config.preTimerSec,
        timerExpired: false
      };
    }

    SoundFX.reveal();
    return {
      ...baseGame,
      activeClue,
      turnState,
      phase: 'answering',
      timerRemaining: baseGame.config.answeringTimerSec,
      timerExpired: false
    };
  };

  const enterStage = (
    baseGame: LiveGameState,
    stageIdx: number,
    isFirstStage = false
  ): LiveGameState => {
    const stage = baseGame.deck.stages[stageIdx];
    if (!stage) {
      return { ...baseGame, stageIdx, activeClue: null, turnState: null, phase: 'podium' };
    }

    let updatedPlayers = baseGame.players;
    if (!isFirstStage && stage.type === 'board' && baseGame.config.powerScope === 'per_board') {
      updatedPlayers = baseGame.players.map((p) => ({
        ...p,
        powers: buildStartingPowers(baseGame.config)
      }));
      addToast('⚡ Powers refreshed for the new Jeopardy Board!', 'info');
    }

    const nextGame: LiveGameState = { ...baseGame, stageIdx, players: updatedPlayers };
    if (stage.type === 'board') {
      return {
        ...nextGame,
        activeClue: null,
        turnState: null,
        highlightedTileKey: null,
        phase: nextGame.config.enableCategorySlideshow ? 'slideshow' : 'board',
        slideshowIndex: 0
      };
    }

    const sq = stage.data;
    return buildClueStartState(nextGame, {
      id: sq.id,
      stageIdx,
      catIdx: -1,
      qIdx: -1,
      categoryName: sq.title || (sq.isFinalWager ? 'Final Wager' : 'Single Question'),
      clue: sq.clue,
      answer: sq.answer,
      points: sq.points,
      dailyDouble: false,
      isFinalWager: !!sq.isFinalWager,
      mediaType: sq.mediaType,
      mediaUrl: sq.mediaUrl,
      answerMediaType: sq.answerMediaType,
      answerMediaUrl: sq.answerMediaUrl
    });
  };

  const startNewLiveGame = () => {
    SoundFX.click();
    const chosenDeck: GameDeck = JSON.parse(
      JSON.stringify(decks.find((d) => d.id === config.selectedDeckId) || decks[0])
    );
    if (!chosenDeck || !chosenDeck.stages.length) {
      addToast('Please select a deck with at least one stage.', 'error');
      return;
    }
    if (!lobbyPlayers.length) {
      addToast('Add at least one player first.', 'error');
      return;
    }

    const initialGame: LiveGameState = {
      deck: chosenDeck,
      config: JSON.parse(JSON.stringify(config)),
      stageIdx: 0,
      players: lobbyPlayers.map((p) => ({
        id: p.id,
        name: p.name,
        score: 0,
        powers: buildStartingPowers(config)
      })),
      playedTiles: {},
      activePickerId: lobbyPlayers[0].id,
      lastWinners: [],
      allMissedLastTurn: false,
      highlightedTileKey: null,
      phase: 'board',
      slideshowIndex: 0,
      activeClue: null,
      ddPickerId: null,
      timerRemaining: 0,
      timerExpired: false,
      turnState: null
    };

    setGame(enterStage(initialGame, 0, true));
    setActiveView('play');
  };

  const selectBoardTile = (cIdx: number, rIdx: number) => {
    SoundFX.click();
    setGame((prev) => {
      if (!prev) return prev;
      const stage = prev.deck.stages[prev.stageIdx];
      if (stage.type !== 'board') return prev;
      const cat = stage.data.categories[cIdx];
      const q = cat.questions[rIdx];
      const tileKey = `${prev.stageIdx}_${cIdx}_${rIdx}`;

      const updated: LiveGameState = {
        ...prev,
        playedTiles: { ...prev.playedTiles, [tileKey]: true },
        highlightedTileKey: null
      };

      return buildClueStartState(updated, {
        id: q.id,
        stageIdx: prev.stageIdx,
        catIdx: cIdx,
        qIdx: rIdx,
        categoryName: cat.name,
        clue: q.clue,
        answer: q.answer,
        points: q.points,
        dailyDouble: !!q.dailyDouble,
        isFinalWager: false,
        mediaType: q.mediaType,
        mediaUrl: q.mediaUrl,
        answerMediaType: q.answerMediaType,
        answerMediaUrl: q.answerMediaUrl
      });
    });
  };

  const startAnswerRevealPhase = () => {
    SoundFX.powerClash();
    setGame((prev) => {
      if (!prev || !prev.turnState) return prev;
      const cleaned = {
        ...prev,
        turnState: {
          ...prev.turnState,
          armedPowers: prev.turnState.armedPowers.filter(
            (ap) => ap.powerId !== 'swap' || (Array.isArray(ap.targets) && ap.targets.length === 2)
          )
        }
      };
      const resolved = resolveAllPowerClashes(cleaned);
      const totalLogs = resolved.resolutionLog.length;

      return {
        ...cleaned,
        phase: 'reveal',
        players: resolved.updatedPlayers,
        turnState: {
          ...cleaned.turnState,
          resolutionLog: resolved.resolutionLog,
          doubledIds: resolved.doubledIds,
          shieldedIds: resolved.shieldedIds,
          pendingFreezes: resolved.pendingFreezes,
          copyDependencies: resolved.copyDependencies,
          failedCopyIds: resolved.failedCopyIds,
          finalAnswers: resolved.finalAnswers,
          judgments: resolved.judgments,
          powerRevealCount: totalLogs > 0 ? 1 : 0,
          revealBeat: totalLogs > 0 ? 'powers' : 'scoring'
        }
      };
    });
  };

  const commitTurnScoresAndContinue = () => {
    SoundFX.correct();
    setGame((prev) => {
      if (!prev || !prev.turnState) return prev;
      const ts = prev.turnState;
      const syncedJudgments = getSyncedJudgments(prev.players, ts);

      const activeFrozenIds = new Set<string>();
      (ts.pendingFreezes || []).forEach((pf) => {
        if (syncedJudgments[pf.casterId]) activeFrozenIds.add(pf.targetId);
      });

      const winners: string[] = [];
      const updatedPlayers = prev.players.map((p) => {
        const isFrozen = activeFrozenIds.has(p.id);
        const isRight = !!syncedJudgments[p.id];
        const isDoubled = (ts.doubledIds || []).includes(p.id);
        const delta = computePlayerDelta(prev, p.id, isRight, isFrozen, isDoubled);
        if (isRight && !isFrozen) winners.push(p.id);
        return { ...p, score: p.score + delta };
      });

      const currentStage = prev.deck.stages[prev.stageIdx];
      if (currentStage.type === 'board') {
        const board = currentStage.data;
        let remaining = 0;
        board.categories.forEach((cat, cIdx) => {
          cat.questions.forEach((_, rIdx) => {
            if (!prev.playedTiles[`${prev.stageIdx}_${cIdx}_${rIdx}`]) remaining++;
          });
        });

        if (remaining === 0) {
          return {
            ...prev,
            players: updatedPlayers,
            activeClue: null,
            turnState: null,
            phase: 'board_complete'
          };
        }

        let nextPickerId = prev.activePickerId;
        if (winners.length === 1) {
          nextPickerId = winners[0];
        } else if (winners.length === 0) {
          addToast('Everyone missed! Picker stays the same—or use Random Player/Tile.', 'info');
        } else {
          addToast(`🎲 ${winners.length} players tied! Use the Tie-Break Randomizer on the board.`, 'info');
        }

        return {
          ...prev,
          players: updatedPlayers,
          activePickerId: nextPickerId,
          lastWinners: winners,
          allMissedLastTurn: winners.length === 0,
          activeClue: null,
          turnState: null,
          phase: 'board'
        };
      }

      return enterStage({ ...prev, players: updatedPlayers }, prev.stageIdx + 1, false);
    });
  };

  const runPlayerSlotMachine = (candidates: GamePlayer[], subtitle: string) => {
    if (!candidates.length) return;
    if (candidates.length === 1) {
      setGame((prev) => (prev ? { ...prev, activePickerId: candidates[0].id } : prev));
      return;
    }
    const winner = candidates[Math.floor(Math.random() * candidates.length)];
    let ticks = 0;
    const totalTicks = 18;
    setSlotMachineModal({
      title: 'Choosing Next Tile Picker...',
      badge: '🎰 Picker Slot Machine',
      currentLabel: candidates[0].name,
      statusText: subtitle,
      accent: 'amber'
    });

    const timer = setInterval(() => {
      SoundFX.spin();
      ticks++;
      const current = ticks >= totalTicks ? winner : candidates[ticks % candidates.length];
      setSlotMachineModal((prev) =>
        prev
          ? {
              ...prev,
              currentLabel: current.name,
              statusText: ticks >= totalTicks ? '★ Selected as Next Picker!' : subtitle
            }
          : null
      );
      if (ticks >= totalTicks) {
        clearInterval(timer);
        SoundFX.reveal();
        setGame((prev) => (prev ? { ...prev, activePickerId: winner.id } : prev));
        setTimeout(() => setSlotMachineModal(null), 1150);
      }
    }, 85);
  };

  const runRandomTileSlotMachine = () => {
    const g = gameRef.current;
    if (!g) return;
    const stage = g.deck.stages[g.stageIdx];
    if (stage.type !== 'board') return;

    const unplayed: Array<{ key: string; label: string }> = [];
    stage.data.categories.forEach((cat, cIdx) => {
      cat.questions.forEach((q, rIdx) => {
        const key = `${g.stageIdx}_${cIdx}_${rIdx}`;
        if (!g.playedTiles[key]) {
          unplayed.push({ key, label: `${cat.name} • ${q.points}` });
        }
      });
    });

    if (!unplayed.length) {
      addToast('All tiles on this board have been played!', 'info');
      return;
    }

    const chosen = unplayed[Math.floor(Math.random() * unplayed.length)];
    let ticks = 0;
    const totalTicks = 18;
    setSlotMachineModal({
      title: 'Selecting Next Clue...',
      badge: '🎰 Tile Slot Machine',
      currentLabel: unplayed[0].label,
      statusText: 'Spinning remaining clues...',
      accent: 'indigo'
    });

    const timer = setInterval(() => {
      SoundFX.spin();
      ticks++;
      const current = ticks >= totalTicks ? chosen : unplayed[Math.floor(Math.random() * unplayed.length)];
      setSlotMachineModal((prev) =>
        prev
          ? {
              ...prev,
              currentLabel: current.label,
              statusText: ticks >= totalTicks ? '★ Highlighted on the board!' : 'Spinning remaining clues...'
            }
          : null
      );
      if (ticks >= totalTicks) {
        clearInterval(timer);
        SoundFX.reveal();
        setGame((prev) => (prev ? { ...prev, highlightedTileKey: chosen.key } : prev));
        setTimeout(() => setSlotMachineModal(null), 1150);
      }
    }, 80);
  };

  if (activeView === 'host') {
    return (
      <HostCompanionView
        hostState={hostState}
        setHostState={setHostState}
        connectHostToRoom={connectHostToRoom}
        sendHostAction={sendHostAction}
        toasts={toasts}
      />
    );
  }

  if (activeView === 'phone') {
    return (
      <PhoneControllerView
        phoneState={phoneState}
        setPhoneState={setPhoneState}
        connectPhoneToRoom={connectPhoneToRoom}
        sendPhonePayload={sendPhonePayload}
        toasts={toasts}
        addToast={addToast}
      />
    );
  }

  if (
    USE_CLOUD_LIBRARY &&
    (cloudAuth.status !== 'ready' || cloudLibraryStatus === 'loading')
  ) {
    return (
      <CloudGateScreen
        status={cloudAuth.status}
        libraryLoading={cloudAuth.status === 'ready'}
        user={cloudAuth.user}
        error={cloudAuth.error}
        onSignIn={cloudAuth.signIn}
        onSignOut={cloudAuth.logOut}
      />
    );
  }

  const totalPowersPerPlayer = POWER_KEYS.reduce((sum, k) => {
    if (config.answeringMode === 'classic' && (k === 'copy' || k === 'swap')) return sum;
    return sum + (config.powerQuantities[k] ?? 0);
  }, 0);

  return (
    <div className="min-h-screen flex flex-col bg-[#090d16] text-slate-100 selection:bg-amber-500/30 selection:text-amber-200">
      <style>{`
        @keyframes popIn { 0% { opacity: 0; transform: scale(0.92) translateY(10px); } 100% { opacity: 1; transform: scale(1) translateY(0); } }
        @keyframes pulseGlow { 0%, 100% { box-shadow: 0 0 18px rgba(245, 158, 11, 0.35); } 50% { box-shadow: 0 0 32px rgba(245, 158, 11, 0.7); } }
        @keyframes shieldDeflect { 0% { transform: scale(0.85); opacity: 0; } 50% { transform: scale(1.06); opacity: 1; } 100% { transform: scale(1); opacity: 1; } }
        .animate-pop { animation: popIn 0.28s cubic-bezier(0.16, 1, 0.3, 1) forwards; }
        .animate-glow { animation: pulseGlow 2.2s infinite; }
        .animate-shield { animation: shieldDeflect 0.45s ease-out forwards; }
        .tile-card {
          background: linear-gradient(165deg, #1d4ed8 0%, #1e3a8a 60%, #172554 100%);
          border: 1px solid rgba(96, 165, 250, 0.35);
          box-shadow: 0 8px 20px rgba(0, 0, 0, 0.35), inset 0 1px 0 rgba(255, 255, 255, 0.15);
          transition: all 0.18s ease;
        }
        .tile-card:hover:not(.tile-played) {
          transform: translateY(-3px) scale(1.015);
          border-color: #fbbf24;
          box-shadow: 0 14px 28px rgba(0, 0, 0, 0.45), 0 0 18px rgba(251, 191, 36, 0.25);
        }
        .tile-highlighted {
          border: 2px solid #fbbf24 !important;
          box-shadow: 0 0 28px rgba(251, 191, 36, 0.75) !important;
          transform: scale(1.04) !important;
        }
      `}</style>

      <ToastList toasts={toasts} />

      <header className="sticky top-0 z-40 bg-slate-950/90 backdrop-blur-md border-b border-slate-800/70 px-4 sm:px-6 py-3.5">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-amber-400 to-amber-600 flex items-center justify-center text-slate-950 font-black text-lg shadow-lg shadow-amber-500/20">⚡</div>
            <div>
              <h1 className="font-extrabold text-base sm:text-lg tracking-tight text-white leading-none">Power-Up Jeopardy</h1>
              <p className="text-[11px] text-slate-400 mt-0.5 hidden sm:block">Shared Stage Display</p>
            </div>
          </div>

          <nav className="flex items-center gap-1 bg-slate-900/90 p-1 rounded-xl border border-slate-800">
            {[
              { id: 'play' as const, label: '🎮 Play' },
              { id: 'settings' as const, label: '⚙️ Settings' },
              { id: 'decks' as const, label: '🗂️ Decks' }
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => {
                  SoundFX.click();
                  setActiveView(tab.id);
                  setBoardMenuOpen(false);
                }}
                className={`px-4 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition ${activeView === tab.id ? 'bg-amber-500 text-slate-950 font-bold shadow' : 'text-slate-300 hover:text-white hover:bg-slate-800/70'}`}
              >
                {tab.label}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            {roomCode && (
              <button
                type="button"
                onClick={() => {
                  if (roomCode !== 'OFFLINE') {
                    navigator.clipboard?.writeText(roomCode);
                    addToast(`Room code ${roomCode} copied!`, 'success');
                  }
                }}
                className="px-2.5 py-1 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/40 text-[11px] font-mono text-sky-200 transition flex items-center gap-1.5"
                title="Click to copy Room Code"
              >
                <span className="text-sky-400 font-sans font-bold uppercase tracking-wider text-[10px]">Room:</span>
                <strong className="text-white text-xs tracking-widest">{roomCode}</strong>
              </button>
            )}
            {hostSecretPin && (
              <button
                onClick={() => setShowHostPin((prev) => !prev)}
                className="px-2.5 py-1 rounded-xl bg-slate-900 hover:bg-slate-800 border border-amber-500/30 text-[11px] font-mono text-amber-300 transition flex items-center gap-1.5"
                title="Click to reveal or hide the 4-digit Host PIN"
              >
                <span>🔐 PIN: <strong>{showHostPin ? hostSecretPin : '••••'}</strong></span>
                <span className="text-[10px] opacity-75">{showHostPin ? '🙈' : '👁️'}</span>
              </button>
            )}
            {USE_CLOUD_LIBRARY && cloudAuth.user && (
              <button
                onClick={() =>
                  setConfirmDialog({
                    title: 'Sign out?',
                    message: `You're signed in as ${cloudAuth.user?.email}. Signing out returns this screen to the sign-in page.`,
                    confirmLabel: 'Sign out',
                    onConfirm: () => void cloudAuth.logOut()
                  })
                }
                className="px-2.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[11px] text-slate-300 transition flex items-center gap-1.5"
                title={`Signed in as ${cloudAuth.user.email}. Click to sign out.`}
              >
                <span className={cloudLibraryStatus === 'ready' ? 'text-emerald-400' : 'text-rose-400'}>☁️</span>
                <span className="hidden lg:inline max-w-[140px] truncate">{cloudAuth.user.email}</span>
              </button>
            )}
            <button
              onClick={openHostCompanionTab}
              className="px-3 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 text-xs font-semibold transition flex items-center gap-1.5"
              title="Open Private Host Companion Window"
            >
              🕵️ <span className="hidden md:inline">Host View</span>
            </button>
            <button
              onClick={openPhoneCompanionTab}
              className="px-3 py-1.5 rounded-xl bg-indigo-500/15 hover:bg-indigo-500/25 border border-indigo-500/30 text-indigo-300 text-xs font-semibold transition flex items-center gap-1.5"
              title="Open Player Phone Controller"
            >
              📱 <span className="hidden sm:inline">Phone View</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-6xl mx-auto p-4 sm:p-8">
        {activeView === 'play' && !game && (
          <PlayLobbyView
            decks={decks}
            config={config}
            setConfig={setConfig}
            lobbyPlayers={lobbyPlayers}
            setLobbyPlayers={setLobbyPlayers}
            roomCode={roomCode}
            totalPowersPerPlayer={totalPowersPerPlayer}
            onNavigate={setActiveView}
            onStartGame={startNewLiveGame}
          />
        )}

        {activeView === 'play' && game && (
          <LiveGameplayView
            game={game}
            setGame={setGame}
            hostControlMode={false}
            boardMenuOpen={boardMenuOpen}
            setBoardMenuOpen={setBoardMenuOpen}
            selectBoardTile={selectBoardTile}
            startAnswerRevealPhase={startAnswerRevealPhase}
            commitTurnScoresAndContinue={commitTurnScoresAndContinue}
            enterStage={enterStage}
            runPlayerSlotMachine={runPlayerSlotMachine}
            runRandomTileSlotMachine={runRandomTileSlotMachine}
            setManualScorePlayerId={setManualScorePlayerId}
            setHostSecretModalOpen={setHostSecretModalOpen}
            setPowersUsedModalOpen={setPowersUsedModalOpen}
            addToast={addToast}
          />
        )}

        {activeView === 'settings' && (
          <SettingsView
            config={config}
            setConfig={setConfig}
            soundEnabled={soundEnabled}
            setSoundEnabled={(val: boolean) => {
              SoundFX.enabled = val;
              setSoundEnabled(val);
              addToast(val ? 'Sound effects enabled' : 'Sound effects muted', 'info');
            }}
            roomCode={roomCode}
            onBack={() => setActiveView('play')}
          />
        )}

        {activeView === 'decks' && (
          <DeckStudioView
            decks={decks}
            setDecks={setDecks}
            questionFolders={questionFolders}
            setQuestionFolders={setQuestionFolders}
            editingDeckId={editingDeckId}
            setEditingDeckId={setEditingDeckId}
            setConfig={setConfig}
            savedRounds={savedRounds}
            setSavedRounds={setSavedRounds}
            setTileEditorTarget={setTileEditorTarget}
            setSingleEditorTarget={setSingleEditorTarget}
            setLibraryModalTarget={setLibraryModalTarget}
            requestConfirm={setConfirmDialog}
            addToast={addToast}
          />
        )}
      </main>

      {tileEditorTarget && (
        <TileEditorModal
          decks={decks}
          setDecks={setDecks}
          questionFolders={questionFolders}
          setQuestionFolders={setQuestionFolders}
          target={tileEditorTarget}
          onClose={() => setTileEditorTarget(null)}
          addToast={addToast}
        />
      )}

      {libraryModalTarget && (
        <UnifiedLibraryModal
          decks={decks}
          setDecks={setDecks}
          questionFolders={questionFolders}
          setQuestionFolders={setQuestionFolders}
          savedRounds={savedRounds}
          setSavedRounds={setSavedRounds}
          target={libraryModalTarget}
          requestConfirm={setConfirmDialog}
          onClose={() => setLibraryModalTarget(null)}
          addToast={addToast}
        />
      )}

      {singleEditorTarget && (
        <SingleEditorModal
          decks={decks}
          setDecks={setDecks}
          questionFolders={questionFolders}
          setQuestionFolders={setQuestionFolders}
          target={singleEditorTarget}
          onClose={() => setSingleEditorTarget(null)}
          addToast={addToast}
        />
      )}

      {manualScorePlayerId && game && (
        <ManualScoreModal
          player={game.players.find((p) => p.id === manualScorePlayerId)}
          onUpdateScore={(pid: string, newScore: number) => {
            SoundFX.click();
            setGame((prev) => prev ? { ...prev, players: prev.players.map((p) => (p.id === pid ? { ...p, score: newScore } : p)) } : prev);
            setManualScorePlayerId(null);
          }}
          onClose={() => setManualScorePlayerId(null)}
        />
      )}

      {hostSecretModalOpen && game && game.turnState && (
        <HostSecretInputModal
          game={game}
          setGame={setGame}
          armPlayerPower={armPlayerPower}
          disarmPlayerPower={disarmPlayerPower}
          onClose={() => setHostSecretModalOpen(false)}
          addToast={addToast}
        />
      )}

      {powersUsedModalOpen && game && game.turnState && (
        <PowersUsedModal logs={game.turnState.resolutionLog || []} onClose={() => setPowersUsedModalOpen(false)} />
      )}

      {confirmDialog && (
        <ConfirmDeleteModal
          title={confirmDialog.title}
          message={confirmDialog.message}
          confirmLabel={confirmDialog.confirmLabel}
          onConfirm={() => {
            confirmDialog.onConfirm();
            setConfirmDialog(null);
          }}
          onCancel={() => setConfirmDialog(null)}
        />
      )}

      {slotMachineModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4">
          <div className="bg-slate-900 border border-slate-700/80 rounded-2xl shadow-2xl w-full max-w-md p-6 text-center space-y-5 animate-pop">
            <div className={`inline-block px-3.5 py-1 rounded-full border text-xs font-black uppercase tracking-widest ${slotMachineModal.accent === 'indigo' ? 'bg-indigo-500/20 border-indigo-500/40 text-indigo-300' : 'bg-amber-500/20 border-amber-500/40 text-amber-300'}`}>
              {slotMachineModal.badge}
            </div>
            <h3 className="text-xl font-black text-white">{slotMachineModal.title}</h3>
            <div className={`bg-slate-950 border-2 rounded-2xl p-6 shadow-inner ${slotMachineModal.accent === 'indigo' ? 'border-indigo-500/70' : 'border-amber-500/70'}`}>
              <div className="text-2xl sm:text-3xl font-black text-amber-400 tracking-tight">{slotMachineModal.currentLabel}</div>
            </div>
            <div className="text-xs text-slate-300 font-semibold">{slotMachineModal.statusText}</div>
          </div>
        </div>
      )}
    </div>
  );
}
