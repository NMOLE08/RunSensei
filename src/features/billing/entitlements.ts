import type { CustomerInfo } from 'react-native-purchases';
import type { PaidTier } from './plans';

export const ENTITLEMENT_IDS = {
  plus: 'plus',
  pro: 'pro',
} as const satisfies Record<PaidTier, string>;

type EntitlementSource = Pick<CustomerInfo, 'entitlements'> | null | undefined;

function isActiveEntitlement(value: unknown, expectedIdentifier: string): boolean {
  if (!value || typeof value !== 'object') return false;
  const entitlement = value as { identifier?: unknown; isActive?: unknown };
  if (entitlement.isActive === false) return false;
  if (typeof entitlement.identifier === 'string' && entitlement.identifier !== expectedIdentifier) return false;
  return true;
}

export function hasActiveTierEntitlement(customerInfo: EntitlementSource, tier: PaidTier): boolean {
  const identifier = ENTITLEMENT_IDS[tier];
  const active = customerInfo?.entitlements?.active as Record<string, unknown> | undefined;
  return isActiveEntitlement(active?.[identifier], identifier);
}

export function activeSubscriptionTier(customerInfo: EntitlementSource): PaidTier | null {
  if (hasActiveTierEntitlement(customerInfo, 'pro')) return 'pro';
  if (hasActiveTierEntitlement(customerInfo, 'plus')) return 'plus';
  return null;
}

export function verifyTierEntitlement(customerInfo: EntitlementSource, tier: PaidTier): boolean {
  return hasActiveTierEntitlement(customerInfo, tier);
}
