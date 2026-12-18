// Guardian-panel client for the first-party blog (posts table). Every call goes
// through the Guardian session; the server enforces roles, validation and audit.
import { apiRequest } from './guardianApi';

export type PostStatus = 'draft' | 'in_review' | 'scheduled' | 'published';

export interface PostSummary {
  id: string;
  slug: string;
  title: string;
  subtitle: string | null;
  hero_image_url: string | null;
  tags: string[] | null;
  author_name: string | null;
  author_avatar_url?: string | null;
  writer_ids?: string[] | null;
  status: PostStatus;
  published_at: string | null;
  scheduled_for: string | null;
  is_hero: boolean;
  visible: boolean;
  display_order: number | null;
  arweave_tx_id: string | null;
  arweave_version?: number | null;
  deleted_at: string | null;
  updated_at: string;
}

export interface PostFull extends PostSummary {
  hero_image_width: number | null;
  hero_image_height: number | null;
  author_avatar_url: string | null;
  body_json: unknown;
  body_html: string | null;
  seo_title: string | null;
  seo_description: string | null;
  seo_image_url: string | null;
  created_by?: string | null;
  content_hash?: string | null;
  arweave_version?: number | null;
  arweave_archived_at?: string | null;
}

export interface PostDraftInput {
  id?: string | null;
  slug: string;
  title: string;
  subtitle: string;
  body_json: unknown;
  body_html: string;
  tags: string[];
  author_name: string;
  writer_ids?: string[];
  hero_image_url: string | null;
  hero_image_width: number | null;
  hero_image_height: number | null;
  seo_title: string;
  seo_description: string;
  seo_image_url: string | null;
  visible?: boolean;
  published_at?: string | null;
}

export interface UploadedMedia { id: string; cid: string; url: string; width: number | null; height: number | null }

const post = <T,>(path: string, body: unknown) =>
  apiRequest<{ data: T }>(path, { method: 'POST', body: JSON.stringify(body) }, true).then(r => r.data);

// A scheduled post whose time has passed is already live, even before the server
// has flipped its status.
const effective = (p: PostSummary): PostSummary =>
  p.status === 'scheduled' && p.scheduled_for && Date.parse(p.scheduled_for) <= Date.now()
    ? { ...p, status: 'published' }
    : p;

export const listPosts = (trash = false) =>
  apiRequest<{ data: PostSummary[] }>(`/admin/posts${trash ? '?trash=1' : ''}`, {}, true).then(r => r.data.map(effective));

export const getPost = (id: string) =>
  apiRequest<{ data: PostFull }>(`/admin/posts/${encodeURIComponent(id)}`, {}, true).then(r => r.data);

export const savePost = (input: PostDraftInput) => post<PostFull>('/admin/posts/save', input);

export const setPostStatus = (id: string, status: PostStatus, scheduledFor?: string) =>
  post<PostSummary>('/admin/posts/status', { id, status, scheduled_for: scheduledFor });

export const postAction = (id: string, action: 'trash' | 'restore' | 'setHero' | 'clearHero' | 'hide' | 'show') =>
  post<PostSummary>('/admin/posts/action', { id, action });

export async function uploadBlogMedia(blob: Blob, width: number | null, height: number | null): Promise<UploadedMedia> {
  const body = new FormData();
  body.set('file', blob, 'upload');
  if (width) body.set('width', String(width));
  if (height) body.set('height', String(height));
  const res = await apiRequest<{ data: UploadedMedia }>('/admin/media/upload', { method: 'POST', body }, true);
  return res.data;
}

export interface Writer { id: string; name: string; avatar_url: string | null; created_at: string }

export const listWriters = () =>
  apiRequest<{ data: Writer[] }>('/admin/writers', {}, true).then(r => r.data);

export const saveWriter = (input: { id?: string | null; name: string; avatar_url: string | null }) =>
  post<Writer>('/admin/writers/save', input);

export const deleteWriter = (id: string) => post<{ deleted: boolean }>('/admin/writers/delete', { id });

export const recordArchive = (id: string, txId: string, hash: string) =>
  post<PostSummary & { arweave_version?: number | null }>('/admin/posts/action', { id, action: 'recordArchive', txId, hash });
