import type {
  DashboardStats,
  GenerationCycle,
  MarketingPost,
  PostStatus,
  TriggerResponse,
} from './types';

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(path, {
    ...options,
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...(options.headers || {}),
    },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.detail || data.error || `HTTP ${response.status}`);
  }
  return data as T;
}

export const studioApi = {
  getStats: () => request<DashboardStats>('/api/dashboard/stats'),
  getPosts: (params?: { status?: string; q?: string }) => {
    const query = new URLSearchParams();
    if (params?.status && params.status !== 'all') query.set('status', params.status);
    if (params?.q?.trim()) query.set('q', params.q.trim());
    const qs = query.toString();
    return request<MarketingPost[]>(`/api/posts${qs ? `?${qs}` : ''}`);
  },
  getPost: (postId: string) =>
    request<MarketingPost>(`/api/posts/${encodeURIComponent(postId)}`),
  updatePost: (
    postId: string,
    payload: { headline: string; caption: string; hashtags: string[]; image_prompt: string },
  ) =>
    request<MarketingPost>(`/api/posts/${encodeURIComponent(postId)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  updatePostStatus: (postId: string, status: PostStatus) =>
    request<MarketingPost>(`/api/posts/${encodeURIComponent(postId)}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),
  getHistory: () => request<GenerationCycle[]>('/api/history'),
  triggerGeneration: (force = false) =>
    request<TriggerResponse>('/api/marketing/trigger', {
      method: 'POST',
      body: JSON.stringify({ force }),
    }),
};

export function formatPKR(amount: number): string {
  const value = Number(amount || 0);
  return `Rs. ${value.toLocaleString('en-US', {
    maximumFractionDigits: value % 1 === 0 ? 0 : 2,
  })}`;
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return 'Not yet generated';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}
