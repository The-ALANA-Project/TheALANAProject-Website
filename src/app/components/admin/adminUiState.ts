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

// In-app replacements for window.confirm / window.prompt / window.alert, which
// sandboxed frames (such as previews) block silently.
export interface DialogRequest {
  kind: 'confirm' | 'text' | 'notice';
  message: string;
  initial?: string;
  confirmLabel?: string;
  resolve: (value: string | boolean | null) => void;
}
let dialog: DialogRequest | null = null;
const dialogListeners = new Set<() => void>();
const setDialog = (d: DialogRequest | null) => { dialog = d; dialogListeners.forEach(l => l()); };

export function useDialogRequest(): DialogRequest | null {
  return useSyncExternalStore(
    cb => { dialogListeners.add(cb); return () => { dialogListeners.delete(cb); }; },
    () => dialog,
  );
}

export function askConfirm(message: string, confirmLabel = 'Continue'): Promise<boolean> {
  return new Promise(resolve => setDialog({ kind: 'confirm', message, confirmLabel, resolve: v => resolve(v === true) }));
}
export function askText(message: string, initial = '', confirmLabel = 'OK'): Promise<string | null> {
  return new Promise(resolve => setDialog({ kind: 'text', message, initial, confirmLabel, resolve: v => resolve(typeof v === 'string' ? v : null) }));
}
export function notify(message: string): Promise<void> {
  return new Promise(resolve => setDialog({ kind: 'notice', message, confirmLabel: 'OK', resolve: () => resolve() }));
}
export function closeDialog(value: string | boolean | null): void {
  const d = dialog;
  setDialog(null);
  d?.resolve(value);
}

/** Resolves true when it is fine to navigate away. */
export async function confirmLeave(): Promise<boolean> {
  return !state.dirty || askConfirm('You have unsaved changes. Leave without saving?', 'Leave');
}

/** Switches the admin panel to another section (optionally opening a newsletter issue). */
export function navigateAdmin(section: string, issueId?: string): void {
  window.dispatchEvent(new CustomEvent('alana-admin-navigate', { detail: { section, issueId } }));
}
