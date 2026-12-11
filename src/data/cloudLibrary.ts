import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import {
  arrayUnion,
  collection,
  doc,
  getDoc,
  onSnapshot,
  setDoc,
  writeBatch,
  type DocumentData,
  type Firestore,
  type QuerySnapshot
} from 'firebase/firestore';
import { db } from '../firebase';
import type { CategoryFolder, GameDeck, SavedRoundTemplate } from '../types/trivia';
import { loadBuiltInCategories, loadBuiltInSavedRounds, loadStarterDecks } from './loadLibrary';

/**
 * Shared-library sync between React state and Firestore.
 *
 * Firestore layout (one document per item, document id = item.id):
 *   decks/{deckId}             GameDeck + _order
 *   categories/{folderId}      CategoryFolder + _order
 *   savedRounds/{roundId}      SavedRoundTemplate + _order
 *   meta/library               { seeded: boolean, builtIns: { decks: [], categories: [], savedRounds: [] } }
 *
 * The rest of the app keeps calling setDecks / setQuestionFolders / setSavedRounds with whole arrays;
 * this hook diffs each array against what Firestore last confirmed and writes only the changed documents.
 */

type Item = { id: string };
type CollectionKey = 'decks' | 'categories' | 'savedRounds';

const WRITE_DEBOUNCE_MS = 700;
const MAX_BATCH_OPS = 450;
const META_DOC = ['meta', 'library'] as const;

function stableStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'null';
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  const obj = value as Record<string, unknown>;
  return `{${Object.keys(obj)
    .filter((k) => obj[k] !== undefined)
    .sort()
    .map((k) => `${JSON.stringify(k)}:${stableStringify(obj[k])}`)
    .join(',')}}`;
}

function fingerprint(item: Item, order: number): string {
  return `${order}|${stableStringify(item)}`;
}

function readSnapshot<T extends Item>(snap: QuerySnapshot<DocumentData>) {
  const entries = snap.docs.map((d) => {
    const { _order, ...rest } = d.data();
    const item = { ...rest, id: d.id } as unknown as T;
    const order = typeof _order === 'number' ? _order : Number.MAX_SAFE_INTEGER;
    return { item, order };
  });
  entries.sort((a, b) => a.order - b.order);
  return entries;
}

class CollectionSync<T extends Item> {
  /** id -> fingerprint of what Firestore has (or has queued from us). */
  private synced = new Map<string, string>();
  private timer: ReturnType<typeof setTimeout> | null = null;
  private latest: T[] = [];
  loaded = false;

  constructor(
    private firestore: Firestore,
    private name: CollectionKey,
    private onError: (msg: string) => void
  ) {}

  /** Build the next local array from a remote snapshot without discarding unsaved local edits. */
  mergeRemote(remoteEntries: Array<{ item: T; order: number }>, local: T[]): T[] {
    const prevSynced = this.synced;
    const nextSynced = new Map<string, string>();
    remoteEntries.forEach(({ item, order }) => nextSynced.set(item.id, fingerprint(item, order)));

    const localIdx = new Map(local.map((it, idx) => [it.id, idx]));
    const dirtyLocal = new Map<string, { item: T; order: number }>();
    local.forEach((item, idx) => {
      if (prevSynced.get(item.id) !== fingerprint(item, idx)) dirtyLocal.set(item.id, { item, order: idx });
    });

    const result: Array<{ item: T; order: number }> = [];
    const seen = new Set<string>();
    remoteEntries.forEach((entry) => {
      const id = entry.item.id;
      seen.add(id);
      // Deleted locally but not flushed yet, and nobody changed it remotely: keep it deleted.
      if (!localIdx.has(id) && prevSynced.has(id) && prevSynced.get(id) === nextSynced.get(id)) return;
      const dirty = dirtyLocal.get(id);
      if (dirty) {
        result.push(dirty);
        return;
      }
      // Same content as what we hold locally: keep the local object so React sees no change.
      const li = localIdx.get(id);
      const sameAsLocal =
        li !== undefined && fingerprint(local[li], entry.order) === nextSynced.get(id);
      result.push(sameAsLocal ? { item: local[li!], order: entry.order } : entry);
    });
    dirtyLocal.forEach((entry, id) => {
      if (!seen.has(id)) result.push(entry);
    });
    result.sort((a, b) => a.order - b.order);

    this.synced = nextSynced;
    const next = result.map((e) => e.item);
    const unchanged = next.length === local.length && next.every((it, i) => it === local[i]);
    return unchanged ? local : next;
  }

  /** Called on every local state change; writes are debounced so typing doesn't spam Firestore. */
  schedule(items: T[]) {
    this.latest = items;
    if (!this.loaded) return;
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => this.flush(), WRITE_DEBOUNCE_MS);
  }

  flush() {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    if (!this.loaded) return;

    type Op = { kind: 'set'; id: string; data: DocumentData } | { kind: 'delete'; id: string };
    const ops: Op[] = [];
    const liveIds = new Set<string>();

    this.latest.forEach((item, idx) => {
      liveIds.add(item.id);
      const fp = fingerprint(item, idx);
      if (this.synced.get(item.id) !== fp) {
        ops.push({ kind: 'set', id: item.id, data: { ...item, _order: idx } });
        this.synced.set(item.id, fp);
      }
    });
    Array.from(this.synced.keys()).forEach((id) => {
      if (!liveIds.has(id)) {
        ops.push({ kind: 'delete', id });
        this.synced.delete(id);
      }
    });

    for (let i = 0; i < ops.length; i += MAX_BATCH_OPS) {
      const batch = writeBatch(this.firestore);
      ops.slice(i, i + MAX_BATCH_OPS).forEach((op) => {
        const ref = doc(this.firestore, this.name, op.id);
        if (op.kind === 'set') batch.set(ref, op.data);
        else batch.delete(ref);
      });
      batch.commit().catch((err) => {
        console.error(`[cloudLibrary] ${this.name} write failed`, err);
        this.onError(`Could not save ${this.name} to the cloud: ${err?.code || err?.message || err}`);
      });
    }
  }

  dispose() {
    this.flush();
  }
}

export type CloudLibraryStatus = 'off' | 'loading' | 'ready' | 'error';

interface UseCloudLibraryArgs {
  enabled: boolean;
  decks: GameDeck[];
  setDecks: Dispatch<SetStateAction<GameDeck[]>>;
  folders: CategoryFolder[];
  setFolders: Dispatch<SetStateAction<CategoryFolder[]>>;
  rounds: SavedRoundTemplate[];
  setRounds: Dispatch<SetStateAction<SavedRoundTemplate[]>>;
  onError: (msg: string) => void;
}

export function useCloudLibrary(args: UseCloudLibraryArgs): CloudLibraryStatus {
  const { enabled, decks, setDecks, folders, setFolders, rounds, setRounds } = args;
  const [status, setStatus] = useState<CloudLibraryStatus>(enabled ? 'loading' : 'off');

  const localRef = useRef({ decks, folders, rounds });
  localRef.current = { decks, folders, rounds };
  const onErrorRef = useRef(args.onError);
  onErrorRef.current = args.onError;

  const syncsRef = useRef<{
    decks: CollectionSync<GameDeck>;
    categories: CollectionSync<CategoryFolder>;
    savedRounds: CollectionSync<SavedRoundTemplate>;
  } | null>(null);

  useEffect(() => {
    if (!enabled || !db) {
      setStatus('off');
      return;
    }
    const firestore = db;
    setStatus('loading');
    let cancelled = false;
    const unsubs: Array<() => void> = [];
    const report = (msg: string) => onErrorRef.current(msg);

    const syncs = {
      decks: new CollectionSync<GameDeck>(firestore, 'decks', report),
      categories: new CollectionSync<CategoryFolder>(firestore, 'categories', report),
      savedRounds: new CollectionSync<SavedRoundTemplate>(firestore, 'savedRounds', report)
    };
    syncsRef.current = syncs;

    const builtIns = {
      decks: loadStarterDecks(),
      categories: loadBuiltInCategories(),
      savedRounds: loadBuiltInSavedRounds()
    };

    const fail = (err: any) => {
      console.error('[cloudLibrary]', err);
      if (cancelled) return;
      setStatus('error');
      report(`Cloud library unavailable: ${err?.code || err?.message || err}`);
    };

    (async () => {
      const metaRef = doc(firestore, ...META_DOC);
      let meta: { seeded?: boolean; builtIns?: Partial<Record<CollectionKey, string[]>> } = {};
      try {
        const snap = await getDoc(metaRef);
        meta = (snap.exists() ? snap.data() : {}) as typeof meta;
      } catch (err) {
        fail(err);
        return;
      }
      if (cancelled) return;

      const pending = new Set<CollectionKey>(['decks', 'categories', 'savedRounds']);
      const markLoaded = (key: CollectionKey) => {
        pending.delete(key);
        if (pending.size > 0 || cancelled) return;
        // Remember which built-in items have been offered, so deleting one from the shared library is permanent.
        setDoc(
          metaRef,
          {
            seeded: true,
            builtIns: {
              decks: arrayUnion(...builtIns.decks.map((d) => d.id)),
              categories: arrayUnion(...builtIns.categories.map((c) => c.id)),
              savedRounds: arrayUnion(...builtIns.savedRounds.map((r) => r.id))
            }
          },
          { merge: true }
        ).catch(fail);
        setStatus('ready');
      };

      function subscribe<T extends Item>(
        key: CollectionKey,
        sync: CollectionSync<T>,
        getLocal: () => T[],
        setLocal: Dispatch<SetStateAction<T[]>>,
        builtInItems: T[],
        isDuplicate: (candidate: T, existing: T[]) => boolean = () => false
      ) {
        const unsub = onSnapshot(
          collection(firestore, key),
          { includeMetadataChanges: true },
          (snap) => {
            if (cancelled) return;
            const remote = readSnapshot<T>(snap);

            if (!sync.loaded) {
              // An empty cache says nothing about the server; wait for a server answer before seeding.
              if (snap.metadata.fromCache && remote.length === 0) return;

              let initial: T[];
              if (!meta.seeded && remote.length === 0) {
                // First run for this project (seed script not used): start from the built-in content in src/data.
                initial = builtInItems;
                sync.mergeRemote([], []);
              } else {
                const merged = sync.mergeRemote(remote, []);
                const offered = new Set(meta.builtIns?.[key] ?? []);
                const remoteIds = new Set(merged.map((i) => i.id));
                const fresh = builtInItems.filter(
                  (b) => !offered.has(b.id) && !remoteIds.has(b.id) && !isDuplicate(b, merged)
                );
                initial = [...merged, ...fresh];
              }
              sync.loaded = true;
              setLocal(initial);
              sync.schedule(initial);
              markLoaded(key);
              return;
            }

            // Ignore pure metadata ticks (e.g. our own write being acknowledged).
            if (snap.docChanges().length === 0) return;
            setLocal(sync.mergeRemote(remote, getLocal()));
          },
          fail
        );
        unsubs.push(unsub);
      }

      subscribe('decks', syncs.decks, () => localRef.current.decks, setDecks, builtIns.decks);
      subscribe(
        'categories',
        syncs.categories,
        () => localRef.current.folders,
        setFolders,
        builtIns.categories,
        (b, existing) =>
          existing.some((f) => f.name.trim().toLowerCase() === b.name.trim().toLowerCase())
      );
      subscribe(
        'savedRounds',
        syncs.savedRounds,
        () => localRef.current.rounds,
        setRounds,
        builtIns.savedRounds
      );
    })();

    const flushAll = () => {
      syncs.decks.flush();
      syncs.categories.flush();
      syncs.savedRounds.flush();
    };
    const onHide = () => {
      if (document.visibilityState === 'hidden') flushAll();
    };
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', flushAll);

    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', flushAll);
      unsubs.forEach((u) => u());
      syncs.decks.dispose();
      syncs.categories.dispose();
      syncs.savedRounds.dispose();
      syncsRef.current = null;
    };
  }, [enabled, setDecks, setFolders, setRounds]);

  useEffect(() => {
    syncsRef.current?.decks.schedule(decks);
  }, [decks]);
  useEffect(() => {
    syncsRef.current?.categories.schedule(folders);
  }, [folders]);
  useEffect(() => {
    syncsRef.current?.savedRounds.schedule(rounds);
  }, [rounds]);

  return status;
}
