import { apiRequest } from './guardianApi';

export type SubscriberStatus = 'pending' | 'active' | 'unsubscribed' | 'bounced' | 'complained';

export interface Subscriber {
  id: string;
  email: string;
  name: string | null;
  wallet_address: string | null;
  status: SubscriberStatus;
  source: string;
  consent_at: string | null;
  confirmed_at: string | null;
  unsubscribed_at: string | null;
  created_at: string;
}

export interface SubscriberPage {
  data: Subscriber[];
  total: number;
  counts: Record<SubscriberStatus, number>;
}

export interface IssueSummary {
  id: string;
  subject: string;
  title: string;
  status: 'draft' | 'sending' | 'sent';
  post_id?: string | null;
  recipients_count: number;
  sent_count: number;
  failed_count: number;
  sent_at: string | null;
  updated_at: string;
  header_image_url: string | null;
}

export interface IssueFields {
  subject: string;
  preheader: string;
  header_image_url: string;
  title: string;
  subtitle: string;
  author_name: string;
  published_label: string;
  body_html: string;
  body_json?: unknown;
  cta_url: string;
  post_id?: string | null;
}

export interface Issue extends IssueSummary, Omit<IssueFields, 'header_image_url'> {
  header_image_url: string | null;
}

const post = <T,>(path: string, body: unknown) =>
  apiRequest<{ data: T }>(path, { method: 'POST', body: JSON.stringify(body) }, true).then(r => r.data);

// ── Admin: subscribers ─────────────────────────────────────────────────────
export function listSubscribers(params: { status?: SubscriberStatus | 'all'; q?: string; page?: number; size?: number }) {
  const search = new URLSearchParams();
  if (params.status && params.status !== 'all') search.set('status', params.status);
  if (params.q) search.set('q', params.q);
  search.set('page', String(params.page ?? 0));
  search.set('size', String(params.size ?? 50));
  return apiRequest<SubscriberPage>(`/admin/newsletter/subscribers?${search}`, {}, true);
}

export const addSubscriber = (input: { email: string; name?: string; wallet?: string; status: 'active' | 'pending' }) =>
  post<Subscriber>('/admin/newsletter/subscribers/add', input);

export interface ImportRow { email: string; name?: string; wallet?: string; date?: string; status?: string }
export const importSubscribers = (rows: ImportRow[], source: string) =>
  post<{ added: number; skipped: number; invalid: number; received: number }>('/admin/newsletter/subscribers/import', { rows, source });

export const updateSubscriber = (input: { id: string; status?: SubscriberStatus; name?: string | null; wallet?: string | null }) =>
  post<Subscriber>('/admin/newsletter/subscribers/update', input);

export const deleteSubscriber = (id: string) => post<{ deleted: boolean }>('/admin/newsletter/subscribers/delete', { id });

// ── Admin: issues ──────────────────────────────────────────────────────────
export const listIssues = () =>
  apiRequest<{ data: IssueSummary[] }>('/admin/newsletter/issues', {}, true).then(r => r.data);

export const getIssue = (id: string) =>
  apiRequest<{ data: Issue }>(`/admin/newsletter/issues/${encodeURIComponent(id)}`, {}, true).then(r => r.data);

export const saveIssue = (input: IssueFields & { id?: string | null }) => post<Issue>('/admin/newsletter/issues/save', input);
export const deleteIssue = (id: string) => post<{ deleted: boolean }>('/admin/newsletter/issues/delete', { id });
// The date line in a newsletter is always the current date.
export const todayLabel = () => new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

export const previewIssue = (fields: IssueFields) => post<{ html: string }>('/admin/newsletter/preview', { ...fields, date_label: todayLabel() });
export const sendTestIssue = (fields: IssueFields, to: string) => post<{ sent: boolean }>('/admin/newsletter/test', { ...fields, to, date_label: todayLabel() });
export const sendIssue = (id: string) =>
  post<{ done: boolean; sent: number; failed: number; recipients: number }>('/admin/newsletter/send', { id, date_label: todayLabel() });

// ── Public ─────────────────────────────────────────────────────────────────
const publicPost = <T,>(path: string, body: unknown) =>
  apiRequest<{ data: T }>(path, { method: 'POST', body: JSON.stringify(body) }).then(r => r.data);

export const subscribeToNewsletter = (input: { email: string; name?: string; wallet?: string; website?: string }) =>
  publicPost<{ ok: boolean }>('/public/newsletter/subscribe', input);
export const confirmSubscription = (token: string) =>
  publicPost<{ status: 'confirmed' | 'already' | 'invalid' }>('/public/newsletter/confirm', { token });
export const unsubscribeFromNewsletter = (token: string) =>
  publicPost<{ status: 'unsubscribed' | 'invalid' }>('/public/newsletter/unsubscribe', { token });
