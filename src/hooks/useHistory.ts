import { useState, useCallback, useRef, useEffect } from "react";
import { historyDB } from "../utils/indexedDB";

const MAX_HISTORY_STEPS = 20;

export interface HistoryState<T> {
  data: T;
  dbId?: number;
}

export interface UseHistoryReturn<T> {
  currentState: T;
  canUndo: boolean;
  canRedo: boolean;
  historyIndex: number;
  historyCount: number;
  pushState: (state: T, debounceMs?: number) => void;
  undo: () => Promise<T | null>;
  redo: () => Promise<T | null>;
  clearHistory: () => Promise<void>;
  isSerializing: boolean;
}

export function useHistory<T extends object>(
  initialState: T
): UseHistoryReturn<T> {
  const [currentState, setCurrentState] = useState<T>(initialState);
  const [historyIndex, setHistoryIndex] = useState(-1);
  const [isSerializing, setIsSerializing] = useState(false);
  const historyStackRef = useRef<HistoryState<T>[]>([]);
  const debounceTimerRef = useRef<number | null>(null);
  const pendingStateRef = useRef<T | null>(null);

  const historyStack = historyStackRef.current;
  const canUndo = historyIndex > 0;
  const canRedo = historyIndex < historyStack.length - 1;
  const historyCount = historyStack.length;

  const serializeState = useCallback(async (state: T): Promise<string> => {
    return new Promise((resolve) => {
      setTimeout(() => {
        resolve(JSON.stringify(state));
      }, 0);
    });
  }, []);

  const deserializeState = useCallback((json: string): T => {
    return JSON.parse(json) as T;
  }, []);

  const saveToIndexedDB = useCallback(
    async (state: T): Promise<number | undefined> => {
      try {
        setIsSerializing(true);
        const json = await serializeState(state);
        const dbId = await historyDB.addState(json);
        return dbId;
      } catch (error) {
        console.error("Failed to save state to IndexedDB:", error);
        return undefined;
      } finally {
        setIsSerializing(false);
      }
    },
    [serializeState]
  );

  const loadFromIndexedDB = useCallback(
    async (dbId: number): Promise<T | null> => {
      try {
        const json = await historyDB.getState(dbId);
        if (json) {
          return deserializeState(json);
        }
        return null;
      } catch (error) {
        console.error("Failed to load state from IndexedDB:", error);
        return null;
      }
    },
    [deserializeState]
  );

  const pushState = useCallback(
    (state: T, debounceMs: number = 300) => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }

      pendingStateRef.current = state;

      debounceTimerRef.current = window.setTimeout(async () => {
        const stateToPush = pendingStateRef.current;
        if (!stateToPush) return;

        const currentIndex = historyIndex;
        const stack = historyStackRef.current;

        if (currentIndex < stack.length - 1) {
          const statesToDelete = stack.slice(currentIndex + 1);
          for (const s of statesToDelete) {
            if (s.dbId !== undefined) {
              historyDB.deleteState(s.dbId).catch(console.error);
            }
          }
          stack.splice(currentIndex + 1);
        }

        const dbId = await saveToIndexedDB(stateToPush);

        stack.push({ data: stateToPush, dbId });

        if (stack.length > MAX_HISTORY_STEPS) {
          const removed = stack.shift();
          if (removed?.dbId !== undefined) {
            historyDB.deleteState(removed.dbId).catch(console.error);
          }
        }

        setHistoryIndex(stack.length - 1);
        setCurrentState(stateToPush);
        pendingStateRef.current = null;
      }, debounceMs);
    },
    [historyIndex, saveToIndexedDB]
  );

  const undo = useCallback(async (): Promise<T | null> => {
    if (historyIndex <= 0) return null;

    const newIndex = historyIndex - 1;
    const historyEntry = historyStack[newIndex];

    let stateData = historyEntry.data;
    if (!stateData && historyEntry.dbId !== undefined) {
      const loadedState = await loadFromIndexedDB(historyEntry.dbId);
      if (loadedState) {
        stateData = loadedState;
        historyEntry.data = loadedState;
      } else {
        return null;
      }
    }

    setHistoryIndex(newIndex);
    setCurrentState(stateData);
    return stateData;
  }, [historyIndex, loadFromIndexedDB]);

  const redo = useCallback(async (): Promise<T | null> => {
    if (historyIndex >= historyStack.length - 1) return null;

    const newIndex = historyIndex + 1;
    const historyEntry = historyStack[newIndex];

    let stateData = historyEntry.data;
    if (!stateData && historyEntry.dbId !== undefined) {
      const loadedState = await loadFromIndexedDB(historyEntry.dbId);
      if (loadedState) {
        stateData = loadedState;
        historyEntry.data = loadedState;
      } else {
        return null;
      }
    }

    setHistoryIndex(newIndex);
    setCurrentState(stateData);
    return stateData;
  }, [historyIndex, loadFromIndexedDB]);

  const clearHistory = useCallback(async (): Promise<void> => {
    try {
      await historyDB.clearAll();
      historyStackRef.current = [];
      setHistoryIndex(-1);
    } catch (error) {
      console.error("Failed to clear history:", error);
    }
  }, []);

  useEffect(() => {
    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
    };
  }, []);

  return {
    currentState,
    canUndo,
    canRedo,
    historyIndex,
    historyCount,
    pushState,
    undo,
    redo,
    clearHistory,
    isSerializing,
  };
}
