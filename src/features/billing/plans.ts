import type { PurchasesOffering, PurchasesPackage } from 'react-native-purchases';
import type { PlanTier } from './planDetails';

export type PaidTier = Exclude<PlanTier, 'free'>;
export type BillingPeriod = 'monthly' | 'annual';
export type PackageSlotId = 'plus_monthly' | 'plus_annual' | 'pro_monthly' | 'pro_annual';

export const PAID_TIERS = ['plus', 'pro'] as const satisfies readonly PaidTier[];
export const BILLING_PERIODS = ['monthly', 'annual'] as const satisfies readonly BillingPeriod[];

export type PaywallPackageSlot = Readonly<{
  id: PackageSlotId;
  tier: PaidTier;
  billing: BillingPeriod;
  fallbackPrice: string;
  entitlementId: PaidTier;
}>;

export const PAYWALL_PACKAGES = [
  {
    id: 'plus_monthly',
    tier: 'plus',
    billing: 'monthly',
    fallbackPrice: '$4.99',
    entitlementId: 'plus',
  },
  {
    id: 'plus_annual',
    tier: 'plus',
    billing: 'annual',
    fallbackPrice: '$50',
    entitlementId: 'plus',
  },
  {
    id: 'pro_monthly',
    tier: 'pro',
    billing: 'monthly',
    fallbackPrice: '$9.99',
    entitlementId: 'pro',
  },
  {
    id: 'pro_annual',
    tier: 'pro',
    billing: 'annual',
    fallbackPrice: '$100',
    entitlementId: 'pro',
  },
] as const satisfies readonly PaywallPackageSlot[];

export type OfferingPackages = Record<PackageSlotId, PurchasesPackage | null>;

export const EMPTY_OFFERING_PACKAGES: OfferingPackages = {
  plus_monthly: null,
  plus_annual: null,
  pro_monthly: null,
  pro_annual: null,
};

const slotsById = Object.fromEntries(
  PAYWALL_PACKAGES.map((slot) => [slot.id, slot]),
) as Record<PackageSlotId, PaywallPackageSlot>;

export function slotIdFor(tier: PaidTier, billing: BillingPeriod): PackageSlotId {
  return `${tier}_${billing}`;
}

export function paywallPackageSlotFor(tier: PaidTier, billing: BillingPeriod): PaywallPackageSlot {
  return slotsById[slotIdFor(tier, billing)];
}

export function tierLabel(tier: PaidTier): 'Plus' | 'Pro' {
  return tier === 'plus' ? 'Plus' : 'Pro';
}

export function billingLabel(period: BillingPeriod): 'Monthly' | 'Annual' {
  return period === 'monthly' ? 'Monthly' : 'Annual';
}

export function billingPeriodNoun(period: BillingPeriod): 'month' | 'year' {
  return period === 'monthly' ? 'month' : 'year';
}

export function resolveOfferingPackages(offering: PurchasesOffering | null | undefined): OfferingPackages {
  const packages: OfferingPackages = { ...EMPTY_OFFERING_PACKAGES };
  const available = Array.isArray(offering?.availablePackages) ? offering.availablePackages : [];
  const byPackageId = new Map<string, PurchasesPackage>();
  for (const candidate of available) {
    const identifier = candidate?.identifier;
    if (identifier && !byPackageId.has(identifier)) byPackageId.set(identifier, candidate);
  }
  for (const slot of PAYWALL_PACKAGES) {
    const direct = byPackageId.get(slot.id);
    if (direct) {
      packages[slot.id] = direct;
      continue;
    }
    const byProductId = available.find((candidate) => candidate?.product?.identifier === slot.id);
    if (byProductId) packages[slot.id] = byProductId;
  }
  return packages;
}

export function hasOfferingPackages(packages: OfferingPackages): boolean {
  return PAYWALL_PACKAGES.some((slot) => packages[slot.id] !== null);
}

export function localizedPackagePrice(
  slot: PaywallPackageSlot,
  pkg: PurchasesPackage | null | undefined,
): string {
  const storePrice = pkg?.product?.priceString?.trim();
  return storePrice || slot.fallbackPrice;
}
