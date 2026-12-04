type Props = {
  reviewedCount: number;
  total: number;
  saving: boolean;
  onContinue: () => void;
  onFinish: () => void;
};

export default function ReviewProgressBar({
  reviewedCount,
  total,
  saving,
  onContinue,
  onFinish,
}: Props) {
  return (
    <section
      aria-label="Upload review"
      className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-white/15 bg-white/10 p-4"
    >
      <div className="min-w-0">
        <p className="text-xs text-white/60 uppercase tracking-[0.2em]">Post-upload review</p>
        <p className="text-lg">
          {reviewedCount} of {total} photo{total === 1 ? '' : 's'} reviewed
        </p>
        <p className="text-sm text-white/60">
          {reviewedCount === total
            ? 'Every photo in this batch has a review. Finish to close the batch.'
            : 'Add a description, tags and an album for the batch you just uploaded.'}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={onContinue}
          disabled={saving}
          className="rounded-xl bg-white px-4 py-2 font-medium text-black transition hover:bg-white/90 disabled:opacity-50"
        >
          Continue review
        </button>
        <button
          type="button"
          onClick={onFinish}
          disabled={saving}
          className="rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-sm transition hover:bg-white/10 disabled:opacity-50"
        >
          Finish review
        </button>
      </div>
    </section>
  );
}
