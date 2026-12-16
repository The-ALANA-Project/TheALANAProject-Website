import { useSyncExternalStore } from 'react';

// Tiny shared store so the editor can tell the admin shell about unsaved
// changes and that a post is being written (the sidebar then folds away).
interface UiState { dirty: boolean; editing: boolean }
let state: UiState = { dirty: false, editing: false };
const listeners = new Set<() => void>();

export function setAdminUi(patch: Partial<UiState>): void {
  state = { ...state, ...patch };
  listeners.forEach(l => l());
}

export function useAdminUi(): UiState {
  return useSyncExternalStore(
    cb => { listeners.add(cb); return () => { listeners.delete(cb); }; },
    () => state,
  );
}

/** Returns true when it is fine to navigate away. */
export function confirmLeave(): boolean {
  return !state.dirty || window.confirm('You have unsaved changes. Leave without saving?');
}
