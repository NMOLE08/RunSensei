import React, { act } from 'react';
import type { PurchasesPackage } from 'react-native-purchases';
import { createRoot, type Root, type TestInstance } from 'test-renderer';
import { Paywall, type PaywallProps } from '@/features/billing/Paywall';
import { EMPTY_OFFERING_PACKAGES, type OfferingPackages, type PaidTier } from '@/features/billing/plans';

const mockLoadBilling = jest.fn();
const mockPurchaseBillingPackage = jest.fn();
const mockRestoreBillingPurchases = jest.fn();

jest.mock('react-native', () => ({
  ActivityIndicator: 'ActivityIndicator',
  Image: 'Image',
  Pressable: 'Pressable',
  ScrollView: 'ScrollView',
  StyleSheet: { create: <T,>(styles: T) => styles, hairlineWidth: 1 },
  Text: 'Text',
  useWindowDimensions: () => ({ width: 411, height: 890 }),
  View: 'View',
}));
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: 'SafeAreaView' }));
jest.mock('../../src/features/billing/revenueCatClient', () => ({
  loadBilling: (ownerId: string) => mockLoadBilling(ownerId),
  purchaseBillingPackage: (ownerId: string, slot: unknown, pkg: unknown) =>
    mockPurchaseBillingPackage(ownerId, slot, pkg),
  restoreBillingPurchases: (ownerId: string) => mockRestoreBillingPurchases(ownerId),
}));

function pkg(identifier: string, priceString?: string): PurchasesPackage {
  return { identifier, product: { identifier, priceString } } as unknown as PurchasesPackage;
}

function packages(overrides: Partial<OfferingPackages> = {}): OfferingPackages {
  return {
    plus_monthly: pkg('plus_monthly', '$5.49'),
    plus_annual: pkg('plus_annual', '$49.99'),
    pro_monthly: pkg('pro_monthly', '$11.49'),
    pro_annual: pkg('pro_annual', '$99.99'),
    ...overrides,
  };
}

function loaded(pack: OfferingPackages = packages(), activeTier: PaidTier | null = null) {
  return { offering: null, packages: pack, customerInfo: {}, activeTier };
}

const flush = async () => {
  for (let i = 0; i < 8; i += 1) {
    await act(async () => {
      await Promise.resolve();
    });
  }
};

describe('Paywall', () => {
  let root: Root | undefined;
  const onContinue = jest.fn();
  const baseProps: PaywallProps = { ownerId: 'owner-a', onContinue };

  const node = (testID: string): TestInstance | undefined =>
    root?.container.queryAll((candidate) => candidate.props.testID === testID)[0];

  const bodyText = () =>
    (root?.container.queryAll((candidate) => candidate.type === 'Text') ?? [])
      .flatMap((candidate) => {
        const children = candidate.props.children;
        return Array.isArray(children) ? children : [children];
      })
      .filter((child): child is string => typeof child === 'string')
      .join(' ');

  const mount = async (props: Partial<PaywallProps> = {}) => {
    act(() => {
      root!.render(React.createElement(Paywall, { ...baseProps, ...props }));
    });
    await flush();
  };

  const press = async (testID: string) => {
    act(() => {
      node(testID)!.props.onPress();
    });
    await flush();
  };

  beforeEach(() => {
    jest.clearAllMocks();
    mockLoadBilling.mockResolvedValue(loaded());
    mockPurchaseBillingPackage.mockResolvedValue({
      customerInfo: {},
      productIdentifier: 'plus_monthly',
      tier: 'plus',
      activeTier: 'plus',
      verified: true,
    });
    mockRestoreBillingPurchases.mockResolvedValue({ customerInfo: {}, activeTier: 'plus' });
    root = createRoot();
  });

  afterEach(async () => {
    if (root) {
      const current = root;
      root = undefined;
      await act(async () => {
        current.unmount();
      });
    }
    jest.clearAllTimers();
  });

  it('loads store prices and updates the selected tier, billing period, and plan details', async () => {
    await mount();
    expect(mockLoadBilling).toHaveBeenCalledWith('owner-a');
    expect(node('paywall-price-plus')!.props.children).toBe('$5.49');
    expect(node('paywall-price-pro')!.props.children).toBe('$11.49');
    expect(node('paywall-subscribe')!.props.accessibilityLabel).toBe('Subscribe to Plus');
    expect(node('paywall-tier-plus')!.props.accessibilityState.checked).toBe(true);
    expect(bodyText()).toContain('100 coach messages per day');
    expect(bodyText()).toContain('65 live voice minutes per month');

    await press('paywall-billing-annual');
    expect(node('paywall-price-plus')!.props.children).toBe('$49.99');
    expect(node('paywall-price-pro')!.props.children).toBe('$99.99');

    await press('paywall-tier-pro');
    expect(node('paywall-tier-pro')!.props.accessibilityState.checked).toBe(true);
    expect(node('paywall-subscribe')!.props.accessibilityLabel).toBe('Subscribe to Pro');
    expect(node('paywall-billing-annual')!.props.accessibilityState.checked).toBe(true);
    expect(bodyText()).toContain('Unlimited coach messages per day');
    expect(bodyText()).toContain('150 live voice minutes per month');
  });

  it('uses the fallback prices while loading and disables purchase actions', async () => {
    let resolveLoad: (value: ReturnType<typeof loaded>) => void = () => undefined;
    mockLoadBilling.mockImplementationOnce(
      () => new Promise((resolve) => {
        resolveLoad = resolve;
      }),
    );
    act(() => {
      root!.render(React.createElement(Paywall, baseProps));
    });
    expect(node('paywall-price-plus')!.props.children).toBe('$4.99');
    expect(node('paywall-subscribe')!.props.disabled).toBe(true);
    expect(node('paywall-subscribe')!.props.accessibilityLabel).toBe('Loading plans…');
    expect(node('paywall-restore')!.props.disabled).toBe(true);

    await act(async () => {
      resolveLoad(loaded());
      await Promise.resolve();
    });
    await flush();
    expect(node('paywall-subscribe')!.props.disabled).toBe(false);
    expect(node('paywall-price-plus')!.props.children).toBe('$5.49');
  });

  it('purchases the exact selected package, verifies its entitlement, and continues once', async () => {
    mockPurchaseBillingPackage.mockResolvedValue({
      customerInfo: {},
      productIdentifier: 'pro_annual',
      tier: 'pro',
      activeTier: 'pro',
      verified: true,
    });
    await mount();
    await press('paywall-tier-pro');
    await press('paywall-billing-annual');

    expect(node('paywall-subscribe')!.props.disabled).toBe(false);
    expect(node('paywall-subscribe')!.props.accessibilityLabel).toBe('Subscribe to Pro');
    await press('paywall-subscribe');

    expect(mockPurchaseBillingPackage).toHaveBeenCalledTimes(1);
    const [ownerId, slot, selectedPackage] = mockPurchaseBillingPackage.mock.calls[0] as [
      string,
      { id: string; tier: string; billing: string; entitlementId: string },
      PurchasesPackage,
    ];
    expect(ownerId).toBe('owner-a');
    expect(slot).toMatchObject({
      id: 'pro_annual',
      tier: 'pro',
      billing: 'annual',
      entitlementId: 'pro',
    });
    expect(selectedPackage.identifier).toBe('pro_annual');
    expect(onContinue).toHaveBeenCalledTimes(1);
    expect(node('paywall-active-banner')).toBeTruthy();
    expect(bodyText()).toContain('Pro is active on this account');
  });

  it('shows a cancellation notice without continuing or marking the purchase as an error', async () => {
    mockPurchaseBillingPackage.mockRejectedValue({ code: '1', message: 'cancelled', userCancelled: true });
    await mount();
    await press('paywall-subscribe');

    expect(onContinue).not.toHaveBeenCalled();
    expect(node('paywall-error')).toBeUndefined();
    expect(node('paywall-notice')).toBeTruthy();
    expect(bodyText()).toContain('Purchase canceled');
    expect(node('paywall-subscribe')!.props.disabled).toBe(false);
  });

  it('does not continue when a purchase lacks the exact selected entitlement', async () => {
    mockPurchaseBillingPackage.mockResolvedValue({
      customerInfo: {},
      productIdentifier: 'plus_monthly',
      tier: 'plus',
      activeTier: 'pro',
      verified: false,
    });
    await mount();
    await press('paywall-subscribe');

    expect(onContinue).not.toHaveBeenCalled();
    expect(node('paywall-error')).toBeTruthy();
    expect(bodyText()).toContain('access isn’t active yet');
    expect(node('paywall-restore')!.props.disabled).toBe(false);
  });

  it('restores an active entitlement, continues once, and shows a restore notice for no entitlement', async () => {
    await mount();
    await press('paywall-restore');
    expect(mockRestoreBillingPurchases).toHaveBeenCalledWith('owner-a');
    expect(onContinue).toHaveBeenCalledTimes(1);
    expect(node('paywall-notice')).toBeTruthy();
    expect(bodyText()).toContain('Plus subscription restored');

    onContinue.mockClear();
    mockRestoreBillingPurchases.mockResolvedValueOnce({ customerInfo: {}, activeTier: null });
    await press('paywall-restore');
    expect(onContinue).not.toHaveBeenCalled();
    expect(node('paywall-error')).toBeTruthy();
    expect(bodyText()).toContain('No active Plus or Pro subscription');
  });

  it('lets an already active customer continue without calling purchase', async () => {
    mockLoadBilling.mockResolvedValue(loaded(packages(), 'plus'));
    await mount();
    expect(node('paywall-active-banner')).toBeTruthy();
    expect(node('paywall-tier-plus')!.props.accessibilityState.checked).toBe(true);
    expect(node('paywall-subscribe')!.props.accessibilityLabel).toBe('Continue with Plus');

    await press('paywall-subscribe');
    expect(mockPurchaseBillingPackage).not.toHaveBeenCalled();
    expect(onContinue).toHaveBeenCalledTimes(1);
  });

  it('retries a failed load and recovers store options', async () => {
    mockLoadBilling.mockRejectedValueOnce({ code: '10' });
    await mount();
    expect(node('paywall-error')).toBeTruthy();
    expect(node('paywall-subscribe')!.props.disabled).toBe(true);
    expect(node('paywall-retry')).toBeTruthy();

    mockLoadBilling.mockResolvedValueOnce(loaded());
    await press('paywall-retry');
    expect(mockLoadBilling).toHaveBeenCalledTimes(2);
    expect(node('paywall-error')).toBeUndefined();
    expect(node('paywall-subscribe')!.props.disabled).toBe(false);
    expect(node('paywall-price-plus')!.props.children).toBe('$5.49');
  });

  it('ignores a stale owner load and renders the new owner’s store options', async () => {
    let resolveOwnerA: (value: ReturnType<typeof loaded>) => void = () => undefined;
    let resolveOwnerB: (value: ReturnType<typeof loaded>) => void = () => undefined;
    mockLoadBilling
      .mockImplementationOnce(
        () => new Promise((resolve) => {
          resolveOwnerA = resolve;
        }),
      )
      .mockImplementationOnce(
        () => new Promise((resolve) => {
          resolveOwnerB = resolve;
        }),
      );

    act(() => {
      root!.render(React.createElement(Paywall, baseProps));
    });
    act(() => {
      root!.render(React.createElement(Paywall, { ...baseProps, ownerId: 'owner-b' }));
    });
    expect(mockLoadBilling).toHaveBeenNthCalledWith(1, 'owner-a');
    expect(mockLoadBilling).toHaveBeenNthCalledWith(2, 'owner-b');

    await act(async () => {
      resolveOwnerA(loaded(packages({ plus_monthly: pkg('plus_monthly', '$8.88') }), 'pro'));
      await Promise.resolve();
    });
    await flush();
    expect(node('paywall-price-plus')!.props.children).toBe('$4.99');
    expect(node('paywall-active-banner')).toBeUndefined();
    expect(node('paywall-subscribe')!.props.accessibilityLabel).toBe('Loading plans…');

    await act(async () => {
      resolveOwnerB(loaded(packages({ plus_monthly: pkg('plus_monthly', '$6.66') })));
      await Promise.resolve();
    });
    await flush();
    expect(node('paywall-price-plus')!.props.children).toBe('$6.66');
    expect(node('paywall-subscribe')!.props.accessibilityLabel).toBe('Subscribe to Plus');
  });

  it('continues without purchasing from the close control and Not now action', async () => {
    await mount();
    await press('paywall-close');
    await press('paywall-not-now');
    expect(onContinue).toHaveBeenCalledTimes(2);
    expect(mockPurchaseBillingPackage).not.toHaveBeenCalled();
    expect(mockRestoreBillingPurchases).not.toHaveBeenCalled();
  });

  it('marks unavailable plans and falls back to empty packages', async () => {
    mockLoadBilling.mockResolvedValue(loaded({ ...EMPTY_OFFERING_PACKAGES }));
    await mount();
    expect(node('paywall-subscribe')!.props.disabled).toBe(true);
    expect(node('paywall-error')).toBeTruthy();
    expect(node('paywall-retry')).toBeTruthy();
    expect(bodyText()).toContain('unavailable');
  });
});
