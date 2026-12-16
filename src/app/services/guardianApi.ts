import { projectId, publicAnonKey } from '../../../utils/supabase/info';

const BASE = `https://${projectId}.supabase.co/functions/v1/alana-website-guardian`;
const publishableKey =
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || publicAnonKey;

interface StoredGuardianSession {
  token: string;
  walletAddress: string;
  expiresAt: string;
}

interface ApiErrorBody {
  error?: string;
}

const SESSION_KEY = 'alana-guardian-session';

function loadSession(): StoredGuardianSession | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    return parsed?.token && parsed?.walletAddress ? parsed : null;
  } catch {
    return null;
  }
}

// Kept across reloads. The server slides the expiry and re-checks membership on
// every request, so it is the source of truth; a 401 simply triggers re-signing.
let activeGuardianSession: StoredGuardianSession | null = typeof window !== 'undefined' ? loadSession() : null;

// The session lives in memory only and lasts 30 minutes. When it is missing or
// has expired, the app registers a renewer that asks the wallet to sign again,
// so saving or uploading never fails with a confusing authorization error.
let sessionRenewer: (() => Promise<void>) | null = null;
let renewal: Promise<void> | null = null;

export function setGuardianSessionRenewer(renewer: (() => Promise<void>) | null): void {
  sessionRenewer = renewer;
}

async function renewGuardianSession(): Promise<boolean> {
  if (!sessionRenewer) return false;
  renewal ??= sessionRenewer().finally(() => { renewal = null; });
  try {
    await renewal;
  } catch {
    throw new Error('Please approve the wallet signature to continue. Your session timed out.');
  }
  return Boolean(getStoredGuardianSession());
}

export async function apiRequest<T>(
  path: string,
  init: RequestInit = {},
  guardian = false,
  renewed = false,
): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set('apikey', publishableKey);
  headers.set('Authorization', `Bearer ${publishableKey}`);

  if (init.body && !(init.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }

  if (guardian) {
    let session = getStoredGuardianSession();
    if (!session && (await renewGuardianSession())) session = getStoredGuardianSession();
    if (!session) throw new Error('Please sign in with your wallet again to continue.');
    headers.set('X-Guardian-Session', session.token);
  }

  const response = await fetch(`${BASE}${path}`, { ...init, headers });
  if (!response.ok) {
    const body = await response.json().catch(() => ({})) as ApiErrorBody;
    if (guardian && response.status === 401 && !renewed && sessionRenewer) {
      // Expired or revoked on the server: renew once and retry without dropping the UI.
      activeGuardianSession = null;
      try { localStorage.removeItem(SESSION_KEY); } catch { /* ignore */ }
      if (await renewGuardianSession()) return apiRequest<T>(path, init, guardian, true);
    }
    if (guardian && (response.status === 401 || response.status === 403)) {
      clearStoredGuardianSession();
    }
    throw new Error(body.error || `Request failed (${response.status})`);
  }

  return response.json() as Promise<T>;
}

export function getStoredGuardianSession(): StoredGuardianSession | null {
  return activeGuardianSession;
}

export function storeGuardianSession(session: StoredGuardianSession): void {
  activeGuardianSession = session;
  try { localStorage.setItem(SESSION_KEY, JSON.stringify(session)); } catch { /* storage unavailable */ }
}

export function clearStoredGuardianSession(): void {
  activeGuardianSession = null;
  try { localStorage.removeItem(SESSION_KEY); } catch { /* storage unavailable */ }
  window.dispatchEvent(new Event('alana-guardian-session-cleared'));
}

/** Disconnect: revoke on the server (best effort), then forget locally. */
export async function revokeGuardianSession(): Promise<void> {
  const session = activeGuardianSession;
  if (session) {
    try {
      await fetch(`${BASE}/admin/logout`, {
        method: 'POST',
        headers: { apikey: publishableKey, Authorization: `Bearer ${publishableKey}`, 'X-Guardian-Session': session.token },
      });
    } catch { /* offline: the session still expires server-side */ }
  }
  clearStoredGuardianSession();
}

export async function requestGuardianNonce(
  walletAddress: string,
): Promise<{ message: string; expiresAt: string }> {
  return apiRequest('/auth/nonce', {
    method: 'POST',
    body: JSON.stringify({ walletAddress }),
  });
}

export async function verifyGuardianSignature(input: {
  walletAddress: string;
  message: string;
  signature: string;
}): Promise<StoredGuardianSession> {
  return apiRequest('/auth/verify', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function validateGuardianSession(): Promise<{
  walletAddress: string;
  expiresAt: string;
}> {
  return apiRequest('/admin/session', {}, true);
}

export async function fetchPublicResource<T>(
  resource: string,
  params?: Record<string, string>,
): Promise<T[]> {
  const search = new URLSearchParams(params);
  const suffix = search.size > 0 ? `?${search.toString()}` : '';
  const response = await apiRequest<{ data: T[] }>(`/public/${resource}${suffix}`);
  return response.data;
}

export async function fetchPublicItem<T>(resource: string): Promise<T> {
  const response = await apiRequest<{ data: T }>(`/public/${resource}`);
  return response.data;
}

export async function fetchGuardianResource<T>(resource: string): Promise<T[]> {
  const response = await apiRequest<{ data: T[] }>(`/admin/${resource}`, {}, true);
  return response.data;
}

export async function fetchManagedResource<T>(
  resource: string,
  params?: Record<string, string>,
): Promise<T[]> {
  if (getStoredGuardianSession()) {
    try {
      return await fetchGuardianResource<T>(resource);
    } catch {
      // Public pages should remain available during a transient admin-read failure.
    }
  }
  return fetchPublicResource<T>(resource, params);
}

export async function mutateGuardianResource<T>(
  action: string,
  resource: string,
  payload?: unknown,
): Promise<T> {
  const response = await apiRequest<{ data: T }>('/admin/mutate', {
    method: 'POST',
    body: JSON.stringify({ action, resource, payload }),
  }, true);
  return response.data;
}

export async function uploadGuardianMemberImage(file: File): Promise<string> {
  const body = new FormData();
  body.set('file', file);
  const response = await apiRequest<{ url: string }>('/admin/member-image', {
    method: 'POST',
    body,
  }, true);
  return response.url;
}

// ── Blog import (Guardian only) ──────────────────────────────────────────────
export async function ingestBlogImage(
  url: string,
): Promise<{ url: string; width: number | null; height: number | null }> {
  const response = await apiRequest<{ data: { url: string; width: number | null; height: number | null } }>(
    '/admin/media/ingest',
    { method: 'POST', body: JSON.stringify({ url }) },
    true,
  );
  return response.data;
}

export async function importBlogPost(post: Record<string, unknown>): Promise<{ id: string; slug: string }> {
  const response = await apiRequest<{ data: { id: string; slug: string } }>(
    '/admin/posts/import',
    { method: 'POST', body: JSON.stringify({ post }) },
    true,
  );
  return response.data;
}

export async function requestBlogRebuild(): Promise<{ requested: boolean }> {
  const response = await apiRequest<{ data: { requested: boolean } }>(
    '/admin/blog/rebuild',
    { method: 'POST', body: '{}' },
    true,
  );
  return response.data;
}
