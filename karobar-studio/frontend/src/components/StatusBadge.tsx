import type { PostStatus } from '../types';

const POST_STATUS_STYLES: Record<PostStatus, string> = {
  pending: 'bg-amber-50 text-amber-800 border-amber-200',
  approved: 'bg-emerald-50 text-[#007D1E] border-emerald-200',
  rejected: 'bg-rose-50 text-[#C80A28] border-rose-200',
  published: 'bg-[#E8F3FF] text-[#0064E0] border-[#BDD8FF]',
};

export function PostStatusBadge({ status }: { status: PostStatus }) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold capitalize ${
        POST_STATUS_STYLES[status] || POST_STATUS_STYLES.pending
      }`}
    >
      {status}
    </span>
  );
}
