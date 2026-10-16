/* ──────────────────────────────────────────────────────────────
   Canonical status map. Keys are the internal client keys
   (lower_snake_case). Values are what the UI renders.
   ────────────────────────────────────────────────────────────── */

   export const JOB_STATUS = {
    OPEN:                  { key: 'open',                  tone: 'info',    label: 'Open' },
    QUOTING:               { key: 'quoting',               tone: 'warning', label: 'Quoting' },
    ACCEPTED:              { key: 'accepted',              tone: 'info',    label: 'Awarded' },
    IN_PROGRESS:           { key: 'in_progress',           tone: 'info',    label: 'In progress' },
    AWAITING_CONFIRMATION: { key: 'awaiting_confirmation', tone: 'warning', label: 'Awaiting confirmation' },
    COMPLETED:             { key: 'completed',             tone: 'success', label: 'Completed' },
    DISPUTED:              { key: 'disputed',              tone: 'danger',  label: 'Disputed' },
    CANCELLED:             { key: 'cancelled',             tone: 'neutral', label: 'Cancelled' },
  };
  
  export const ESCROW_STATUS = {
    AWAITING_PAYMENT: { key: 'awaiting_payment', tone: 'warning', label: 'Awaiting payment' },
    LOCKED:           { key: 'locked',           tone: 'info',    label: 'Funds locked' },
    PROOF_SUBMITTED:  { key: 'proof_submitted',  tone: 'warning', label: 'Proof submitted' },
    CONFIRMED:        { key: 'confirmed',        tone: 'info',    label: 'Confirmed' },
    RELEASED:         { key: 'released',         tone: 'success', label: 'Funds released' },
    DISPUTED:         { key: 'disputed',         tone: 'danger',  label: 'Disputed' },
    REFUNDED:         { key: 'refunded',         tone: 'neutral', label: 'Refunded' },
  };
  
  export const QUOTE_STATUS = {
    SUBMITTED: { key: 'submitted', tone: 'warning', label: 'Pending' },
    ACCEPTED:  { key: 'accepted',  tone: 'success', label: 'Accepted' },
    REJECTED:  { key: 'rejected',  tone: 'danger',  label: 'Not selected' },
    WITHDRAWN: { key: 'withdrawn', tone: 'neutral', label: 'Withdrawn' },
  };
  
  /* ──────────────────────────────────────────────────────────────
     Aliases: any incoming string → canonical key used in *_STATUS
     ────────────────────────────────────────────────────────────── */
  
  const JOB_ALIASES = {
    open: 'open',
    open_for_quotes: 'open',
    quoting: 'quoting',
    quoted: 'quoting',
    awarded: 'accepted',
    accepted: 'accepted',
    in_progress: 'in_progress',
    awaiting_confirmation: 'awaiting_confirmation',
    proof_submitted: 'awaiting_confirmation',   // escrow wording leaked into job
    completed: 'completed',
    disputed: 'disputed',
    cancelled: 'cancelled',
    canceled: 'cancelled',
  };
  
  const ESCROW_ALIASES = {
    awaiting_payment: 'awaiting_payment',
    pending_payment: 'awaiting_payment',
    unpaid: 'awaiting_payment',
    locked: 'locked',
    funded: 'locked',
    in_escrow: 'locked',
    proof_submitted: 'proof_submitted',
    proof: 'proof_submitted',
    awaiting_confirmation: 'proof_submitted',
    confirmed: 'confirmed',
    client_confirmed: 'confirmed',
    released: 'released',
    paid_out: 'released',
    disputed: 'disputed',
    dispute: 'disputed',
    refunded: 'refunded',
    refund: 'refunded',
  };
  
  const QUOTE_ALIASES = {
    submitted: 'submitted',
    pending: 'submitted',
    accepted: 'accepted',
    rejected: 'rejected',
    declined: 'rejected',
    withdrawn: 'withdrawn',
  };
  
  /* ──────────────────────────────────────────────────────────────
     Normalizer + resolvers
     ────────────────────────────────────────────────────────────── */
  
  const norm = (s) =>
    String(s ?? '')
      .trim()
      .toLowerCase()
      .replace(/[\s-]+/g, '_');   // "In Progress" / "in-progress" → "in_progress"
  
  export function resolveJobStatus(input) {
    const raw = norm(input);
    const canonical = JOB_ALIASES[raw] || 'open';
    const entry = JOB_STATUS[canonical.toUpperCase()];
    return entry || JOB_STATUS.OPEN;
  }
  
  export function resolveEscrowStatus(input) {
    const raw = norm(input);
    const canonical = ESCROW_ALIASES[raw] || 'awaiting_payment';
    const entry = ESCROW_STATUS[canonical.toUpperCase()];
    return entry || ESCROW_STATUS.AWAITING_PAYMENT;
  }
  
  export function resolveQuoteStatus(input) {
    const raw = norm(input);
    const canonical = QUOTE_ALIASES[raw] || 'submitted';
    const entry = QUOTE_STATUS[canonical.toUpperCase()];
    return entry || QUOTE_STATUS.SUBMITTED;
  }
  
  /* ──────────────────────────────────────────────────────────────
     Predicates — use these instead of string compares in the UI
     ────────────────────────────────────────────────────────────── */
  
  export function isQuotable(jobStatus) {
    const key = resolveJobStatus(jobStatus).key;
    return key === 'open' || key === 'quoting';
  }
  
  export function isDisputable(jobStatus) {
    const key = resolveJobStatus(jobStatus).key;
    return ['accepted', 'in_progress', 'awaiting_confirmation', 'completed', 'disputed'].includes(key);
  }
  
  export function isJobClosed(jobStatus) {
    const key = resolveJobStatus(jobStatus).key;
    return key === 'completed' || key === 'cancelled';
  }
  
  export function canSubmitProof(jobStatus, escrowStatus) {
    return (
      resolveJobStatus(jobStatus).key === 'in_progress' &&
      resolveEscrowStatus(escrowStatus).key === 'locked'
    );
  }
  
  export function canApproveCompletion(jobStatus, escrowStatus) {
    return (
      resolveJobStatus(jobStatus).key === 'awaiting_confirmation' ||
      resolveEscrowStatus(escrowStatus).key === 'proof_submitted'
    );
  }