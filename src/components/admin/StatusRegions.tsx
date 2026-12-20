type Props = {
  error: string | null;
  message: string | null;
};

/**
 * Two permanent live regions: a screen reader only re-announces a region whose
 * role and aria-live it already knows, so the error and the message never share
 * one element that swaps between status and alert.
 */
export default function StatusRegions({ error, message }: Props) {
  return (
    <>
      <div
        role="status"
        aria-live="polite"
        aria-atomic="true"
        className={
          message && !error
            ? 'rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-4 text-sm text-emerald-100'
            : 'sr-only'
        }
      >
        {error ? '' : (message ?? '')}
      </div>
      <div
        role="alert"
        aria-live="assertive"
        aria-atomic="true"
        className={
          error
            ? 'rounded-2xl border border-red-500/40 bg-red-500/10 p-4 text-sm text-red-100'
            : 'sr-only'
        }
      >
        {error ?? ''}
      </div>
    </>
  );
}
