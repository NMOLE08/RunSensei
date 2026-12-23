import type { CustomerInfo, PurchasesPackage } from 'react-native-purchases';

const mockPurchases = {
  isConfigured: jest.fn<Promise<boolean>, []>(),
  configure: jest.fn(),
  logIn: jest.fn(),
  getOfferings: jest.fn(),
  getCustomerInfo: jest.fn(),
  purchasePackage: jest.fn(),
  restorePurchases: jest.fn(),
};

jest.mock('react-native', () => ({ Platform: { OS: 'ios' } }));
jest.mock('react-native-purchases', () => ({ __esModule: true, default: mockPurchases }));

function pkg(identifier: string, priceString = '$5.49'): PurchasesPackage {
  return { identifier, product: { identifier, priceString } } as unknown as PurchasesPackage;
}

function customerInfo(active: Record<string, unknown>): CustomerInfo {
  return { entitlements: { active } } as unknown as CustomerInfo;
}

const flush = async () => {
  for (let i = 0; i < 6; i += 1) await Promise.resolve();
};

type ClientModule = typeof import('@/features/billing/revenueCatClient');
type PlanModule = typeof import('@/features/billing/plans');

function loadModules(): { client: ClientModule; plans: PlanModule } {
  return {
    client: require('@/features/billing/revenueCatClient') as ClientModule,
    plans: require('@/features/billing/plans') as PlanModule,
  };
}

describe('revenueCatClient', () => {
  const previousIosKey = process.env.EXPO_PUBLIC_REVENUECAT_IOS_API_KEY;
  const previousSharedKey = process.env.EXPO_PUBLIC_REVENUECAT_API_KEY;

  beforeEach(() => {
    jest.resetModules();
    jest.resetAllMocks();
    process.env.EXPO_PUBLIC_REVENUECAT_IOS_API_KEY = 'ios-public-key';
    delete process.env.EXPO_PUBLIC_REVENUECAT_API_KEY;
    mockPurchases.isConfigured.mockResolvedValue(false);
    mockPurchases.logIn.mockResolvedValue({});
    mockPurchases.getOfferings.mockResolvedValue({
      current: { availablePackages: [pkg('plus_monthly'), pkg('pro_monthly')] },
      all: {},
    });
    mockPurchases.getCustomerInfo.mockResolvedValue(customerInfo({}));
    mockPurchases.purchasePackage.mockResolvedValue({
      customerInfo: customerInfo({ pro: { identifier: 'pro', isActive: true } }),
      productIdentifier: 'pro_monthly',
    });
    mockPurchases.restorePurchases.mockResolvedValue(customerInfo({
      pro: { identifier: 'pro', isActive: true },
      plus: { identifier: 'plus', isActive: true },
    }));
  });

  afterAll(() => {
    if (previousIosKey === undefined) delete process.env.EXPO_PUBLIC_REVENUECAT_IOS_API_KEY;
    else process.env.EXPO_PUBLIC_REVENUECAT_IOS_API_KEY = previousIosKey;
    if (previousSharedKey === undefined) delete process.env.EXPO_PUBLIC_REVENUECAT_API_KEY;
    else process.env.EXPO_PUBLIC_REVENUECAT_API_KEY = previousSharedKey;
  });

  it('configures owner id, loads current offerings, and logs in only when the owner changes', async () => {
    const { client, plans } = loadModules();
    mockPurchases.getCustomerInfo.mockResolvedValue(customerInfo({
      plus: { identifier: 'plus', isActive: true },
    }));
    const result = await client.loadBilling(' owner-a ');

    expect(mockPurchases.configure).toHaveBeenCalledWith({
      apiKey: 'ios-public-key',
      appUserID: 'owner-a',
    });
    expect(mockPurchases.logIn).not.toHaveBeenCalled();
    expect(result.activeTier).toBe('plus');
    expect(Object.keys(result.packages).sort()).toEqual([
      'plus_annual',
      'plus_monthly',
      'pro_annual',
      'pro_monthly',
    ]);
    expect(result.packages.plus_monthly?.product.priceString).toBe('$5.49');
    expect(result.packages.pro_annual).toBeNull();

    mockPurchases.isConfigured.mockResolvedValue(true);
    await client.loadBilling('owner-a');
    expect(mockPurchases.configure).toHaveBeenCalledTimes(1);
    expect(mockPurchases.logIn).not.toHaveBeenCalled();

    await client.loadBilling('owner-b');
    expect(mockPurchases.logIn).toHaveBeenCalledWith('owner-b');
    expect(plans.paywallPackageSlotFor('plus', 'monthly').id).toBe('plus_monthly');
  });

  it('refuses to configure without a public key and rejects blank owners', async () => {
    delete process.env.EXPO_PUBLIC_REVENUECAT_IOS_API_KEY;
    const { client } = loadModules();

    await expect(client.loadBilling('owner-a')).rejects.toMatchObject({ kind: 'not_configured' });
    expect(mockPurchases.configure).not.toHaveBeenCalled();

    process.env.EXPO_PUBLIC_REVENUECAT_IOS_API_KEY = 'ios-public-key';
    await expect(client.loadBilling('   ')).rejects.toMatchObject({ kind: 'owner_required' });
    expect(mockPurchases.configure).not.toHaveBeenCalled();
  });

  it('rejects test_ api key when __DEV__ is false and does not call configure', async () => {
    process.env.EXPO_PUBLIC_REVENUECAT_IOS_API_KEY = 'test_abc123';
    const runtime = globalThis as { __DEV__?: boolean };
    const originalDev = runtime.__DEV__;
    runtime.__DEV__ = false;
    try {
      const { client } = loadModules();
      await expect(client.loadBilling('owner-a')).rejects.toMatchObject({ kind: 'not_configured' });
      expect(mockPurchases.configure).not.toHaveBeenCalled();
    } finally {
      runtime.__DEV__ = originalDev;
    }
  });

  it('verifies the purchased package entitlement exactly instead of trusting any active entitlement', async () => {
    const { client, plans } = loadModules();
    const plusPkg = pkg('plus_monthly');
    const proPkg = pkg('pro_monthly');

    const wrongTier = await client.purchaseBillingPackage(
      'owner-a',
      plans.paywallPackageSlotFor('plus', 'monthly'),
      plusPkg,
    );
    expect(wrongTier.verified).toBe(false);
    expect(wrongTier.activeTier).toBe('pro');
    expect(wrongTier.tier).toBe('plus');

    const rightTier = await client.purchaseBillingPackage(
      'owner-a',
      plans.paywallPackageSlotFor('pro', 'monthly'),
      proPkg,
    );
    expect(rightTier.verified).toBe(true);
    expect(rightTier.activeTier).toBe('pro');
  });

  it('restores to the highest active entitlement and serializes owner switches with purchases', async () => {
    const { client, plans } = loadModules();
    const restored = await client.restoreBillingPurchases('owner-a');
    expect(restored.activeTier).toBe('pro');

    const order: string[] = [];
    let releaseFirst: (value: unknown) => void = () => undefined;
    mockPurchases.logIn.mockImplementation(async (ownerId: string) => {
      order.push(`login:${ownerId}`);
      return {};
    });
    mockPurchases.purchasePackage
      .mockImplementationOnce(async () => {
        order.push('purchase:first');
        return new Promise((resolve) => {
          releaseFirst = resolve;
        });
      })
      .mockImplementationOnce(async () => {
        order.push('purchase:second');
        return {
          customerInfo: customerInfo({ plus: { identifier: 'plus', isActive: true } }),
          productIdentifier: 'plus_monthly',
        };
      });

    mockPurchases.isConfigured.mockResolvedValue(true);
    const slot = plans.paywallPackageSlotFor('plus', 'monthly');
    const first = client.purchaseBillingPackage('owner-b', slot, pkg('plus_monthly'));
    await flush();
    expect(order).toEqual(['login:owner-b', 'purchase:first']);

    const second = client.purchaseBillingPackage('owner-c', slot, pkg('plus_monthly'));
    await flush();
    expect(order).toEqual(['login:owner-b', 'purchase:first']);

    releaseFirst({
      customerInfo: customerInfo({ plus: { identifier: 'plus', isActive: true } }),
      productIdentifier: 'plus_monthly',
    });
    await Promise.all([first, second]);
    expect(order).toEqual(['login:owner-b', 'purchase:first', 'login:owner-c', 'purchase:second']);
  });

  it('propagates store errors and cancellations unchanged for the UI to classify', async () => {
    const { client, plans } = loadModules();
    const cancellation = { code: '1', userCancelled: true };
    mockPurchases.purchasePackage.mockRejectedValueOnce(cancellation);

    await expect(
      client.purchaseBillingPackage('owner-a', plans.paywallPackageSlotFor('plus', 'monthly'), pkg('plus_monthly')),
    ).rejects.toBe(cancellation);
  });

  it('purchases a localized ₹1.00 store package and verifies entitlement (mocked)', async () => {
    const { client, plans } = loadModules();
    const cheapPkg = pkg('plus_monthly', '₹1.00');

    mockPurchases.purchasePackage.mockResolvedValueOnce({
      customerInfo: customerInfo({ plus: { identifier: 'plus', isActive: true } }),
      productIdentifier: 'plus_monthly',
    });

    const result = await client.purchaseBillingPackage(
      'owner-a',
      plans.paywallPackageSlotFor('plus', 'monthly'),
      cheapPkg,
    );

    expect(mockPurchases.purchasePackage).toHaveBeenCalledWith(cheapPkg);
    expect(result.verified).toBe(true);
    expect(result.activeTier).toBe('plus');
    expect(result.productIdentifier).toBe('plus_monthly');
  });
});
