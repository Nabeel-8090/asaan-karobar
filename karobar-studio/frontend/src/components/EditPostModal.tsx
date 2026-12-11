import { type FormEvent, useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type { MarketingPost } from '../types';

export default function EditPostModal({
  post,
  onClose,
  onSave,
}: {
  post: MarketingPost | null;
  onClose: () => void;
  onSave: (
    postId: string,
    payload: { headline: string; caption: string; hashtags: string[]; image_prompt: string },
  ) => Promise<void>;
}) {
  const [headline, setHeadline] = useState('');
  const [caption, setCaption] = useState('');
  const [hashtagsText, setHashtagsText] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (post) {
      setHeadline(post.headline);
      setCaption(post.caption);
      setHashtagsText(post.hashtags.join(', '));
      setError('');
    }
  }, [post]);

  if (!post) return null;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!post) return;
    setSaving(true);
    setError('');
    try {
      const hashtags = hashtagsText
        .split(/[\s,]+/)
        .map((t) => t.trim())
        .filter(Boolean);
      await onSave(post.id, {
        headline: headline.trim(),
        caption: caption.trim(),
        hashtags,
        image_prompt: post.image_prompt || '',
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save post edits.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Edit post"
    >
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[#DEE3E9] bg-white p-6 shadow-xl">
        <div className="flex items-center justify-between border-b border-[#DEE3E9] pb-4">
          <div>
            <h2 className="text-base font-bold text-[#1C2B33]">Edit Post</h2>
            <p className="text-xs text-[#5D6C7B]">{post.product_name}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-full p-1.5 text-[#5D6C7B] hover:bg-[#F1F4F7]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[#1C2B33]">Headline</label>
            <input
              type="text"
              required
              maxLength={160}
              value={headline}
              onChange={(e) => setHeadline(e.target.value)}
              className="w-full rounded-lg border border-[#CED0D4] px-3 py-2 text-sm text-[#1C2B33] focus:border-[#0064E0] focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[#1C2B33]">Caption</label>
            <textarea
              required
              rows={5}
              maxLength={1800}
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              className="w-full rounded-lg border border-[#CED0D4] px-3 py-2 text-sm text-[#1C2B33] focus:border-[#0064E0] focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[#1C2B33]">
              Hashtags (comma or space separated)
            </label>
            <input
              type="text"
              value={hashtagsText}
              onChange={(e) => setHashtagsText(e.target.value)}
              placeholder="#AsaanKarobar, #NEONStore"
              className="w-full rounded-lg border border-[#CED0D4] px-3 py-2 text-sm text-[#1C2B33] focus:border-[#0064E0] focus:outline-none"
            />
          </div>

          {error && (
            <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-[#C80A28]">
              {error}
            </p>
          )}

          <div className="flex justify-end gap-2 border-t border-[#DEE3E9] pt-4">
            <button type="button" onClick={onClose} className="btn-pill-secondary">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="btn-pill-primary">
              {saving ? 'Saving…' : 'Save'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
