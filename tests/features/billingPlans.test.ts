import type { CustomerInfo, PurchasesOffering, PurchasesPackage } from 'react-native-purchases';
import {
  billingErrorMessage,
  BillingFlowError,
  classifyBillingError,
  isPurchaseCancellation,
} from '@/features/billing/billingErrors';
import {
  activeSubscriptionTier,
  hasActiveTierEntitlement,
  verifyTierEntitlement,
} from '@/features/billing/entitlements';
import {
  EMPTY_OFFERING_PACKAGES,
  PAYWALL_PACKAGES,
  billingPeriodNoun,
  hasOfferingPackages,
  localizedPackagePrice,
  paywallPackageSlotFor,
  resolveOfferingPackages,
  tierLabel,
} from '@/features/billing/plans';
import {
  readRevenueCatPublicKeys,
  resolveRevenueCatApiKey,
} from '@/config/revenueCat';

function pkg(identifier: string, productIdentifier: string, priceString?: string): PurchasesPackage {
  return { identifier, product: { identifier: productIdentifier, priceString } } as unknown as PurchasesPackage;
}

function offering(packages: PurchasesPackage[]): PurchasesOffering {
  return { availablePackages: packages } as unknown as PurchasesOffering;
}

function info(active: Record<string, unknown>): CustomerInfo {
  return { entitlements: { active } } as unknown as CustomerInfo;
}

describe('billing plans', () => {
  it('defines the exact four custom package slots with fallback prices and entitlements', () => {
    expect(PAYWALL_PACKAGES).toEqual([
      { id: 'plus_monthly', tier: 'plus', billing: 'monthly', fallbackPrice: '$4.99', entitlementId: 'plus' },
      { id: 'plus_annual', tier: 'plus', billing: 'annual', fallbackPrice: '$50', entitlementId: 'plus' },
      { id: 'pro_monthly', tier: 'pro', billing: 'monthly', fallbackPrice: '$9.99', entitlementId: 'pro' },
      { id: 'pro_annual', tier: 'pro', billing: 'annual', fallbackPrice: '$100', entitlementId: 'pro' },
    ]);
    expect(paywallPackageSlotFor('plus', 'monthly').id).toBe('plus_monthly');
    expect(paywallPackageSlotFor('pro', 'annual').id).toBe('pro_annual');
  });

  it('resolves packages by custom identifier first and product identifier second', () => {
    const plusMonthly = pkg('plus_monthly', 'store_plus_monthly', '$5.49');
    const proAnnual = pkg('annual_custom', 'pro_annual', '$99.99');
    const resolved = resolveOfferingPackages(offering([plusMonthly, proAnnual]));
    expect(resolved.plus_monthly).toBe(plusMonthly);
    expect(resolved.pro_annual).toBe(proAnnual);
    expect(resolved.plus_annual).toBeNull();
    expect(resolved.pro_monthly).toBeNull();
    expect(hasOfferingPackages(resolved)).toBe(true);
    expect(hasOfferingPackages({ ...EMPTY_OFFERING_PACKAGES })).toBe(false);
    expect(resolveOfferingPackages(null)).toEqual(EMPTY_OFFERING_PACKAGES);
  });

  it('keeps the first package when identifiers collide and ignores malformed offerings', () => {
    const first = pkg('plus_monthly', 'first', '$5.49');
    const second = pkg('plus_monthly', 'second', '$6.49');
    const resolved = resolveOfferingPackages(offering([first, second]));
    expect(resolved.plus_monthly).toBe(first);
    expect(resolveOfferingPackages({ availablePackages: undefined } as unknown as PurchasesOffering)).toEqual(EMPTY_OFFERING_PACKAGES);
  });

  it('uses localized store price strings and falls back when missing', () => {
    const slot = paywallPackageSlotFor('pro', 'annual');
    expect(localizedPackagePrice(slot, pkg('pro_annual', 'pro_annual', '₹899.00'))).toBe('₹899.00');
    expect(localizedPackagePrice(slot, pkg('pro_annual', 'pro_annual', '   '))).toBe('$100');
    expect(localizedPackagePrice(slot, pkg('pro_annual', 'pro_annual'))).toBe('$100');
    expect(localizedPackagePrice(slot, null)).toBe('$100');
  });

  it('labels tiers and periods without relying on store copy', () => {
    expect(tierLabel('plus')).toBe('Plus');
    expect(tierLabel('pro')).toBe('Pro');
    expect(billingPeriodNoun('monthly')).toBe('month');
    expect(billingPeriodNoun('annual')).toBe('year');
  });
});

describe('billing entitlements', () => {
  it('requires the exact active entitlement id', () => {
    const plusOnly = info({ plus: { identifier: 'plus', isActive: true } });
    expect(hasActiveTierEntitlement(plusOnly, 'plus')).toBe(true);
    expect(hasActiveTierEntitlement(plusOnly, 'pro')).toBe(false);
    expect(verifyTierEntitlement(plusOnly, 'pro')).toBe(false);
    expect(activeSubscriptionTier(plusOnly)).toBe('plus');
  });

  it('prefers Pro when both entitlements are active', () => {
    const both = info({
      pro: { identifier: 'pro', isActive: true },
      plus: { identifier: 'plus', isActive: true },
    });
    expect(activeSubscriptionTier(both)).toBe('pro');
    expect(hasActiveTierEntitlement(both, 'plus')).toBe(true);
  });

  it('ignores inactive, missing, mismatched, and null customer info', () => {
    expect(activeSubscriptionTier(info({ pro: { identifier: 'pro', isActive: false } }))).toBeNull();
    expect(activeSubscriptionTier(info({ pro: { identifier: 'plus', isActive: true } }))).toBeNull();
    expect(hasActiveTierEntitlement(info({ plus: null }), 'plus')).toBe(false);
    expect(activeSubscriptionTier(null)).toBeNull();
    expect(activeSubscriptionTier({} as CustomerInfo)).toBeNull();
  });
});

describe('billing errors', () => {
  it('classifies cancellations separately and never treats them as failures', () => {
    expect(classifyBillingError({ code: '1' })).toBe('cancelled');
    expect(classifyBillingError({ code: '1', message: 'Purchase was cancelled.' })).toBe('cancelled');
    expect(classifyBillingError({ code: '2', message: 'Purchase cancelled by store' })).toBe('store');
    expect(isPurchaseCancellation({ userCancelled: true })).toBe(true);
    expect(billingErrorMessage({ code: '1' })).toContain('Purchase canceled');
  });

  it('classifies store, network, pending, duplicate, and unknown errors', () => {
    expect(classifyBillingError({ code: '2' })).toBe('store');
    expect(classifyBillingError({ code: '10' })).toBe('network');
    expect(classifyBillingError({ code: '20' })).toBe('payment_pending');
    expect(classifyBillingError({ code: '6' })).toBe('already_purchased');
    expect(classifyBillingError(new Error('unknown'))).toBe('unknown');
    expect(classifyBillingError(null)).toBe('unknown');
    expect(billingErrorMessage({ code: '20' })).toContain('pending');
  });

  it('uses flow-specific messaging and distinguishes load and restore contexts', () => {
    expect(billingErrorMessage(new BillingFlowError('owner_required'), 'load')).toContain('Sign in');
    expect(billingErrorMessage(new BillingFlowError('unverified_entitlement'), 'purchase')).toContain('Restore purchases');
    expect(billingErrorMessage(new BillingFlowError('no_entitlement'), 'restore')).toContain('No active');
    expect(billingErrorMessage(new Error('boom'), 'load')).toContain('load subscription options');
    expect(billingErrorMessage(new Error('boom'), 'purchase')).toContain('store');
  });
});

describe('RevenueCat public key config', () => {
  it('prefers platform-specific keys and falls back to a shared key', () => {
    const keys = { ios: 'ios-key', android: 'android-key', shared: 'shared-key' };
    expect(resolveRevenueCatApiKey('ios', keys)).toBe('ios-key');
    expect(resolveRevenueCatApiKey('android', keys)).toBe('android-key');
    expect(resolveRevenueCatApiKey('ios', { android: 'android-key', shared: 'shared-key' })).toBe('shared-key');
    expect(resolveRevenueCatApiKey('web', keys)).toBe('shared-key');
    expect(resolveRevenueCatApiKey('ios', { ios: '  ', shared: 'shared-key' })).toBe('shared-key');
    expect(resolveRevenueCatApiKey('ios', {})).toBeNull();
    expect(resolveRevenueCatApiKey('ios', null)).toBeNull();
  });

  it('reads trimmed values from the Expo public environment variables', () => {
    const previous = {
      ios: process.env.EXPO_PUBLIC_REVENUECAT_IOS_API_KEY,
      android: process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_API_KEY,
      shared: process.env.EXPO_PUBLIC_REVENUECAT_API_KEY,
    };
    process.env.EXPO_PUBLIC_REVENUECAT_IOS_API_KEY = ' ios-key ';
    delete process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_API_KEY;
    process.env.EXPO_PUBLIC_REVENUECAT_API_KEY = ' shared-key ';
    expect(readRevenueCatPublicKeys()).toEqual({ ios: 'ios-key', android: undefined, shared: 'shared-key' });
    if (previous.ios === undefined) delete process.env.EXPO_PUBLIC_REVENUECAT_IOS_API_KEY;
    else process.env.EXPO_PUBLIC_REVENUECAT_IOS_API_KEY = previous.ios;
    if (previous.android === undefined) delete process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_API_KEY;
    else process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_API_KEY = previous.android;
    if (previous.shared === undefined) delete process.env.EXPO_PUBLIC_REVENUECAT_API_KEY;
    else process.env.EXPO_PUBLIC_REVENUECAT_API_KEY = previous.shared;
  });
});
