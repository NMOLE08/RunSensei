import { Platform } from 'react-native';
import Purchases, {
  type CustomerInfo,
  type PurchasesOffering,
  type PurchasesPackage,
} from 'react-native-purchases';
import { resolveRevenueCatApiKey } from '@/config/revenueCat';
import { BillingFlowError } from './billingErrors';
import { activeSubscriptionTier, hasActiveTierEntitlement } from './entitlements';
import {
  resolveOfferingPackages,
  type OfferingPackages,
  type PaidTier,
  type PaywallPackageSlot,
} from './plans';

let configuredApiKey: string | null = null;
let activeOwnerId: string | null = null;
let operationQueue: Promise<void> = Promise.resolve();

function runExclusive<T>(operation: () => Promise<T>): Promise<T> {
  const run = operationQueue.then(operation, operation);
  operationQueue = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

function validOwnerId(ownerId: string): string {
  const owner = typeof ownerId === 'string' ? ownerId.trim() : '';
  if (!owner) throw new BillingFlowError('owner_required');
  return owner;
}

async function isSdkConfigured(): Promise<boolean> {
  const checker = (Purchases as unknown as { isConfigured?: () => boolean | Promise<boolean> }).isConfigured;
  if (typeof checker !== 'function') return configuredApiKey !== null;
  try {
    return Boolean(await checker.call(Purchases));
  } catch {
    return false;
  }
}

async function ensureSession(ownerId: string): Promise<void> {
  const apiKey = resolveRevenueCatApiKey(Platform.OS);
  if (!apiKey) throw new BillingFlowError('not_configured');
  if (apiKey.startsWith('test_') && !(globalThis as { __DEV__?: boolean }).__DEV__) {
    throw new BillingFlowError('not_configured');
  }
  const alreadyConfigured = await isSdkConfigured();
  if (!alreadyConfigured) {
    try {
      Purchases.configure({ apiKey, appUserID: ownerId });
    } catch (error) {
      configuredApiKey = null;
      activeOwnerId = null;
      throw error;
    }
    configuredApiKey = apiKey;
    activeOwnerId = ownerId;
    return;
  }
  if (configuredApiKey !== apiKey || activeOwnerId !== ownerId) {
    await Purchases.logIn(ownerId);
    configuredApiKey = apiKey;
    activeOwnerId = ownerId;
  }
}

export type BillingLoadResult = {
  offering: PurchasesOffering | null;
  packages: OfferingPackages;
  customerInfo: CustomerInfo;
  activeTier: PaidTier | null;
};

export type BillingPurchaseResult = {
  customerInfo: CustomerInfo;
  productIdentifier: string;
  tier: PaidTier;
  activeTier: PaidTier | null;
  verified: boolean;
};

export type BillingRestoreResult = {
  customerInfo: CustomerInfo;
  activeTier: PaidTier | null;
};

export async function loadBilling(ownerId: string): Promise<BillingLoadResult> {
  const owner = validOwnerId(ownerId);
  return runExclusive(async () => {
    await ensureSession(owner);
    const [offerings, customerInfo] = await Promise.all([
      Purchases.getOfferings(),
      Purchases.getCustomerInfo(),
    ]);
    const offering = offerings.current ?? null;
    return {
      offering,
      packages: resolveOfferingPackages(offering),
      customerInfo,
      activeTier: activeSubscriptionTier(customerInfo),
    };
  });
}

export async function purchaseBillingPackage(
  ownerId: string,
  slot: PaywallPackageSlot,
  pkg: PurchasesPackage,
): Promise<BillingPurchaseResult> {
  const owner = validOwnerId(ownerId);
  const result = await runExclusive(async () => {
    await ensureSession(owner);
    const customerInfo = await Purchases.getCustomerInfo();
    if (activeSubscriptionTier(customerInfo)) {
      throw new BillingFlowError('already_purchased');
    }
    return Purchases.purchasePackage(pkg);
  });
  const customerInfo = result.customerInfo;
  return {
    customerInfo,
    productIdentifier: result.productIdentifier,
    tier: slot.tier,
    activeTier: activeSubscriptionTier(customerInfo),
    verified: hasActiveTierEntitlement(customerInfo, slot.entitlementId),
  };
}

export async function restoreBillingPurchases(ownerId: string): Promise<BillingRestoreResult> {
  const owner = validOwnerId(ownerId);
  const customerInfo = await runExclusive(async () => {
    await ensureSession(owner);
    return Purchases.restorePurchases();
  });
  return { customerInfo, activeTier: activeSubscriptionTier(customerInfo) };
}
