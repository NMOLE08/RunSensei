export type BillingErrorKind =
  | 'cancelled'
  | 'network'
  | 'store'
  | 'not_allowed'
  | 'invalid'
  | 'product_unavailable'
  | 'already_purchased'
  | 'receipt_in_use'
  | 'payment_pending'
  | 'in_progress'
  | 'not_configured'
  | 'unavailable'
  | 'owner_required'
  | 'unverified_entitlement'
  | 'no_entitlement'
  | 'unknown';

export type BillingErrorContext = 'load' | 'purchase' | 'restore';

const errorKinds = new Set<BillingErrorKind>([
  'cancelled',
  'network',
  'store',
  'not_allowed',
  'invalid',
  'product_unavailable',
  'already_purchased',
  'receipt_in_use',
  'payment_pending',
  'in_progress',
  'not_configured',
  'unavailable',
  'owner_required',
  'unverified_entitlement',
  'no_entitlement',
  'unknown',
]);

export class BillingFlowError extends Error {
  readonly kind: BillingErrorKind;

  constructor(kind: BillingErrorKind, message?: string) {
    super(message ?? kind);
    this.name = 'BillingFlowError';
    this.kind = kind;
  }
}

function flowErrorKind(error: unknown): BillingErrorKind | null {
  if (!error || typeof error !== 'object' || !('kind' in error)) return null;
  const kind = (error as { kind?: unknown }).kind;
  return typeof kind === 'string' && errorKinds.has(kind as BillingErrorKind)
    ? (kind as BillingErrorKind)
    : null;
}

export function classifyBillingError(error: unknown): BillingErrorKind {
  const flowKind = flowErrorKind(error);
  if (flowKind) return flowKind;
  if (!error || typeof error !== 'object') return 'unknown';
  const candidate = error as { code?: unknown; userCancelled?: unknown };
  if (candidate.userCancelled === true || String(candidate.code) === '1') return 'cancelled';
  switch (String(candidate.code)) {
    case '2':
      return 'store';
    case '3':
    case '18':
      return 'not_allowed';
    case '4':
    case '8':
    case '9':
      return 'invalid';
    case '5':
    case '26':
    case '28':
    case '32':
    case '43':
      return 'product_unavailable';
    case '6':
      return 'already_purchased';
    case '7':
    case '13':
    case '40':
      return 'receipt_in_use';
    case '10':
    case '35':
      return 'network';
    case '11':
    case '12':
    case '14':
    case '16':
    case '17':
    case '19':
    case '21':
    case '23':
    case '24':
    case '29':
    case '30':
    case '33':
    case '37':
    case '38':
      return 'unavailable';
    case '15':
      return 'in_progress';
    case '20':
      return 'payment_pending';
    default:
      return 'unknown';
  }
}

export function isPurchaseCancellation(error: unknown): boolean {
  return classifyBillingError(error) === 'cancelled';
}

export function billingErrorMessage(
  error: unknown,
  context: BillingErrorContext = 'purchase',
): string {
  const kind = classifyBillingError(error);
  switch (kind) {
    case 'cancelled':
      return 'Purchase canceled. No changes were made.';
    case 'network':
      return 'Couldn’t connect to the store. Check your connection and try again.';
    case 'store':
      return 'The store is unavailable right now. Please try again.';
    case 'not_allowed':
      return 'Purchases aren’t allowed on this device.';
    case 'invalid':
      return 'The store couldn’t complete that purchase. Please try again.';
    case 'product_unavailable':
      return 'This plan isn’t available in the store right now. Try another plan or come back later.';
    case 'already_purchased':
      return 'This subscription is already linked to your store account. Tap Restore purchases to check access.';
    case 'receipt_in_use':
      return 'This purchase is linked to a different account. Sign in to that account or try Restore purchases.';
    case 'payment_pending':
      return 'Your payment is pending approval. Access will unlock after the store confirms it.';
    case 'in_progress':
      return 'A store purchase is already in progress. Please wait a moment and try again.';
    case 'not_configured':
    case 'unavailable':
      return 'Subscriptions are unavailable right now. You can continue without subscribing and try again later.';
    case 'owner_required':
      return 'Sign in to manage a subscription.';
    case 'unverified_entitlement':
      return 'The store accepted the purchase, but access isn’t active yet. Tap Restore purchases to check again.';
    case 'no_entitlement':
      return 'No active Plus or Pro subscription was found for this account.';
    case 'unknown':
    default:
      return context === 'load'
        ? 'Couldn’t load subscription options. Check your connection and try again.'
        : 'Something went wrong with the store. Please try again.';
  }
}
