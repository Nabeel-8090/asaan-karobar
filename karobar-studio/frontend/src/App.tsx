import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Pencil,
  RefreshCw,
  Sparkles,
  X,
} from 'lucide-react';
import { formatDateTime, formatPKR, studioApi } from './api';
import EditPostModal from './components/EditPostModal';
import { PostStatusBadge } from './components/StatusBadge';
import type { DashboardStats, MarketingPost, PostStatus } from './types';

type FilterStatus = 'latest' | 'approved' | 'rejected';

const FILTERS: Array<{ id: FilterStatus; label: string }> = [
  { id: 'latest', label: 'Latest 2' },
  { id: 'approved', label: 'Approved' },
  { id: 'rejected', label: 'Rejected' },
];

export default function App() {
  const [posts, setPosts] = useState<MarketingPost[]>([]);
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [filter, setFilter] = useState<FilterStatus>('latest');
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [editingPost, setEditingPost] = useState<MarketingPost | null>(null);
  const [banner, setBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [postsData, statsData] = await Promise.all([
        studioApi.getPosts(),
        studioApi.getStats(),
      ]);
      setPosts(postsData);
      setStats(statsData);
    } catch (err) {
      setBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to load Karobar Studio data.',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const filteredPosts = useMemo(() => {
    if (filter === 'latest') return posts.slice(0, 2);
    return posts.filter((post) => post.status === filter);
  }, [posts, filter]);

  async function handleGenerate() {
    setRunning(true);
    setBanner(null);
    try {
      const res = await studioApi.triggerGeneration(true);
      await loadData();
      setFilter('latest');
      const text =
        res.batchStart && res.poolSize
          ? `Generated ${res.postsCreated ?? 2} posts (Top ${res.poolSize}: #${res.batchStart}–#${res.batchEnd ?? res.batchStart}).`
          : `Generated ${res.postsCreated ?? 2} fresh marketing post(s).`;
      setBanner({
        type: 'ok',
        text,
      });
    } catch (err) {
      setBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to generate posts.',
      });
    } finally {
      setRunning(false);
    }
  }

  async function handleStatusChange(postId: string, status: PostStatus) {
    setBusyId(postId);
    setBanner(null);
    try {
      const updated = await studioApi.updatePostStatus(postId, status);
      setPosts((prev) => prev.map((item) => (item.id === postId ? updated : item)));
      const statsData = await studioApi.getStats();
      setStats(statsData);
    } catch (err) {
      setBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to update post status.',
      });
    } finally {
      setBusyId(null);
    }
  }

  async function handleSaveEdit(
    postId: string,
    payload: { headline: string; caption: string; hashtags: string[]; image_prompt: string },
  ) {
    const updated = await studioApi.updatePost(postId, payload);
    setPosts((prev) => prev.map((item) => (item.id === postId ? updated : item)));
    const statsData = await studioApi.getStats();
    setStats(statsData);
  }

  async function handleCopy(post: MarketingPost) {
    const text = `${post.headline}\n\n${post.caption}\n\n${post.hashtags.join(' ')}`;
    await navigator.clipboard.writeText(text).catch(() => {});
    setCopiedId(post.id);
    window.setTimeout(() => {
      setCopiedId((current) => (current === post.id ? null : current));
    }, 1800);
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#1C2B33]">
      <header className="sticky top-0 z-30 border-b border-[#DEE3E9] bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#0064E0] text-white">
              <Sparkles className="h-4 w-4" />
            </span>
            <div className="leading-tight">
              <span className="block text-base font-bold tracking-tight text-[#1C2B33]">
                Karobar Studio
              </span>
              <span className="block text-[11px] font-medium text-[#5D6C7B]">
                AI Marketing Posts
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={loading || running}
              onClick={() => void loadData()}
              className="btn-pill-secondary"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>
            <button
              type="button"
              disabled={running}
              onClick={() => void handleGenerate()}
              className="btn-pill-primary"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>{running ? 'Generating…' : 'Generate Posts'}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-5 px-4 py-6 sm:px-6">
        {stats && !stats.gemini_configured && (
          <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            <div>
              <p className="font-semibold">GEMINI_API_KEY is not configured</p>
              <p className="mt-0.5 text-xs text-amber-800">
                Add your Google Gemini API key to{' '}
                <code className="rounded bg-amber-100 px-1.5 py-0.5 font-mono">
                  karobar-studio/backend/.env
                </code>{' '}
                and restart the FastAPI backend to generate AI posts.
              </p>
            </div>
          </div>
        )}

        {banner && (
          <div
            className={`flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-sm ${
              banner.type === 'ok'
                ? 'border-emerald-200 bg-emerald-50 text-[#007D1E]'
                : 'border-rose-200 bg-rose-50 text-[#C80A28]'
            }`}
          >
            <span>{banner.text}</span>
            <button
              type="button"
              onClick={() => setBanner(null)}
              aria-label="Dismiss message"
              className="rounded-full p-1 hover:bg-black/5"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        <section className="studio-card flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[#5D6C7B]">
            <span>
              Showing:{' '}
              <strong className="text-[#1C2B33]">{Math.min(2, posts.length)}</strong> / Top 10
            </span>
            <span>
              Approved:{' '}
              <strong className="text-[#007D1E]">
                {stats?.approved_posts ?? posts.filter((p) => p.status === 'approved').length}
              </strong>
            </span>
            <span>
              Last run:{' '}
              <strong className="text-[#1C2B33]">
                {formatDateTime(stats?.latest_generation_date)}
              </strong>
            </span>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {FILTERS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setFilter(item.id)}
                className={`rounded-full px-3.5 py-1 text-xs font-semibold transition ${
                  filter === item.id
                    ? 'bg-[#1C2B33] text-white'
                    : 'border border-[#CED0D4] bg-white text-[#5D6C7B] hover:border-[#1C2B33] hover:text-[#1C2B33]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </section>

        {loading && posts.length === 0 ? (
          <div className="studio-card p-10 text-center text-sm text-[#5D6C7B]">
            Loading marketing posts…
          </div>
        ) : filteredPosts.length === 0 ? (
          <div className="studio-card p-10 text-center">
            <p className="text-base font-semibold text-[#1C2B33]">
              {posts.length === 0 ? 'No marketing posts yet' : 'No posts match this filter'}
            </p>
            <p className="mt-1 text-sm text-[#5D6C7B]">
              {posts.length === 0
                ? 'Click Generate Posts above or wait for the automatic 5-minute product selection run.'
                : 'Select another status filter above to see your posts.'}
            </p>
          </div>
        ) : (
          <section className="grid grid-cols-1 gap-5 md:grid-cols-2">
            {filteredPosts.map((post) => (
              <article
                key={post.id}
                className="studio-card flex flex-col justify-between overflow-hidden"
              >
                <div className="space-y-4 p-5">
                  <div className="flex items-start gap-3.5">
                    <img
                      src={post.product_image_url}
                      alt={post.product_name}
                      className="h-16 w-16 shrink-0 rounded-xl border border-[#DEE3E9] bg-[#F7F8FA] object-cover"
                      loading="lazy"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <h2 className="line-clamp-2 text-sm font-bold text-[#1C2B33]">
                          {post.product_name}
                        </h2>
                        <PostStatusBadge status={post.status} />
                      </div>
                      <p className="mt-1 text-xs text-[#5D6C7B]">
                        {formatPKR(post.product_price)} · Score {post.performance_score}/100 ·{' '}
                        {formatDateTime(post.created_at)}
                      </p>
                    </div>
                  </div>

                  <div>
                    <h3 className="text-sm font-semibold text-[#0064E0]">{post.headline}</h3>
                    <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-[#3B4A54]">
                      {post.caption}
                    </p>
                  </div>

                  {post.hashtags.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {post.hashtags.map((tag) => (
                        <span
                          key={tag}
                          className="rounded-full bg-[#F1F4F7] px-2.5 py-0.5 text-[11px] font-medium text-[#1C2B33]"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 border-t border-[#DEE3E9] bg-[#F7F8FA] px-4 py-3">
                  <button
                    type="button"
                    onClick={() => void handleCopy(post)}
                    className="btn-pill-secondary !min-h-[32px] !px-3 !py-1 text-xs"
                  >
                    {copiedId === post.id ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-[#007D1E]" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        Copy
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingPost(post)}
                    className="btn-pill-secondary !min-h-[32px] !px-3 !py-1 text-xs"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    Edit
                  </button>

                  <button
                    type="button"
                    disabled={busyId === post.id || post.status === 'approved'}
                    onClick={() => void handleStatusChange(post.id, 'approved')}
                    className="ml-auto inline-flex min-h-[32px] items-center gap-1 rounded-full bg-[#007D1E] px-3 py-1 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-40"
                  >
                    <Check className="h-3.5 w-3.5" />
                    Approve
                  </button>
                  <button
                    type="button"
                    disabled={busyId === post.id || post.status === 'rejected'}
                    onClick={() => void handleStatusChange(post.id, 'rejected')}
                    className="inline-flex min-h-[32px] items-center gap-1 rounded-full border border-rose-200 bg-white px-3 py-1 text-xs font-semibold text-[#C80A28] hover:bg-rose-50 disabled:opacity-40"
                  >
                    <X className="h-3.5 w-3.5" />
                    Reject
                  </button>
                </div>
              </article>
            ))}
          </section>
        )}
      </main>

      <EditPostModal
        post={editingPost}
        onClose={() => setEditingPost(null)}
        onSave={handleSaveEdit}
      />
    </div>
  );
}
