import { useCallback, useEffect, useRef, useState } from 'react';
import type { PurchasesPackage } from 'react-native-purchases';
import { billingErrorMessage, BillingFlowError, classifyBillingError } from './billingErrors';
import { EMPTY_OFFERING_PACKAGES, hasOfferingPackages, tierLabel } from './plans';
import type { OfferingPackages, PaidTier, PaywallPackageSlot } from './plans';
import {
  loadBilling,
  purchaseBillingPackage,
  restoreBillingPurchases,
} from './revenueCatClient';

export type PaywallLoadPhase = 'loading' | 'ready' | 'unavailable' | 'error';
export type PaywallBusyAction = 'purchase' | 'restore' | null;

type BillingState = {
  ownerId: string;
  phase: PaywallLoadPhase;
  packages: OfferingPackages;
  activeTier: PaidTier | null;
  busy: PaywallBusyAction;
  error: string | null;
  notice: string | null;
  canRestore: boolean;
};

export type PaywallBilling = BillingState & {
  retry: () => void;
  purchase: (slot: PaywallPackageSlot, pkg: PurchasesPackage) => Promise<void>;
  restore: () => Promise<void>;
};

function emptyPackages(): OfferingPackages {
  return { ...EMPTY_OFFERING_PACKAGES };
}

function initialState(ownerId: string): BillingState {
  return {
    ownerId,
    phase: 'loading',
    packages: emptyPackages(),
    activeTier: null,
    busy: null,
    error: null,
    notice: null,
    canRestore: true,
  };
}

export function usePaywallBilling(ownerId: string, onContinue: () => void): PaywallBilling {
  const [state, setState] = useState<BillingState>(() => initialState(ownerId));
  const [reloadToken, setReloadToken] = useState(0);
  const ownerRef = useRef(ownerId);
  ownerRef.current = ownerId;
  const generationRef = useRef(0);
  const busyRef = useRef<PaywallBusyAction>(null);
  const onContinueRef = useRef(onContinue);
  onContinueRef.current = onContinue;

  useEffect(() => {
    const owner = ownerRef.current;
    const generation = ++generationRef.current;
    busyRef.current = null;
    setState(initialState(owner));
    if (!owner.trim()) {
      setState({
        ownerId: owner,
        phase: 'unavailable',
        packages: emptyPackages(),
        activeTier: null,
        busy: null,
        error: billingErrorMessage(new BillingFlowError('owner_required'), 'load'),
        notice: null,
        canRestore: false,
      });
      return;
    }

    let cancelled = false;
    const isCurrent = () => !cancelled && generationRef.current === generation && ownerRef.current === owner;

    void (async () => {
      try {
        const loaded = await loadBilling(owner);
        if (!isCurrent()) return;
        const hasPackages = hasOfferingPackages(loaded.packages);
        setState({
          ownerId: owner,
          phase: hasPackages ? 'ready' : 'unavailable',
          packages: loaded.packages,
          activeTier: loaded.activeTier,
          busy: null,
          error: hasPackages
            ? null
            : billingErrorMessage(new BillingFlowError('unavailable'), 'load'),
          notice: null,
          canRestore: true,
        });
      } catch (error) {
        if (!isCurrent()) return;
        const kind = classifyBillingError(error);
        const unavailable = kind === 'not_configured' || kind === 'unavailable' || kind === 'owner_required';
        setState({
          ownerId: owner,
          phase: unavailable ? 'unavailable' : 'error',
          packages: emptyPackages(),
          activeTier: null,
          busy: null,
          error: billingErrorMessage(error, 'load'),
          notice: null,
          canRestore: kind !== 'not_configured' && kind !== 'owner_required',
        });
      }
    })();

    return () => {
      cancelled = true;
      if (generationRef.current === generation) generationRef.current += 1;
    };
  }, [ownerId, reloadToken]);

  const retry = useCallback(() => {
    if (busyRef.current) return;
    setReloadToken((value) => value + 1);
  }, []);

  const purchase = useCallback(async (slot: PaywallPackageSlot, pkg: PurchasesPackage) => {
    const owner = ownerRef.current;
    if (!owner.trim() || busyRef.current) return;
    const generation = generationRef.current;
    const isCurrent = () => generationRef.current === generation && ownerRef.current === owner;
    busyRef.current = 'purchase';
    setState((previous) =>
      previous.ownerId === owner
        ? { ...previous, busy: 'purchase', error: null, notice: null }
        : previous,
    );
    let shouldContinue = false;

    try {
      const result = await purchaseBillingPackage(owner, slot, pkg);
      if (!isCurrent()) return;
      if (result.verified) {
        shouldContinue = true;
        setState((previous) =>
          previous.ownerId === owner
            ? {
                ...previous,
                busy: null,
                activeTier: result.activeTier,
                error: null,
                notice: `${tierLabel(slot.tier)} is active on this account.`,
              }
            : previous,
        );
      } else {
        setState((previous) =>
          previous.ownerId === owner
            ? {
                ...previous,
                busy: null,
                activeTier: result.activeTier,
                error: billingErrorMessage(new BillingFlowError('unverified_entitlement'), 'purchase'),
                notice: null,
              }
            : previous,
        );
      }
    } catch (error) {
      if (!isCurrent()) return;
      const kind = classifyBillingError(error);
      if (kind === 'cancelled' || kind === 'payment_pending') {
        setState((previous) =>
          previous.ownerId === owner
            ? {
                ...previous,
                busy: null,
                error: null,
                notice: billingErrorMessage(error, 'purchase'),
              }
            : previous,
        );
      } else {
        setState((previous) =>
          previous.ownerId === owner
            ? {
                ...previous,
                busy: null,
                error: billingErrorMessage(error, 'purchase'),
                notice: null,
              }
            : previous,
        );
      }
    } finally {
      if (isCurrent()) busyRef.current = null;
    }

    if (shouldContinue && isCurrent()) onContinueRef.current();
  }, []);

  const restore = useCallback(async () => {
    const owner = ownerRef.current;
    if (!owner.trim() || busyRef.current) return;
    const generation = generationRef.current;
    const isCurrent = () => generationRef.current === generation && ownerRef.current === owner;
    busyRef.current = 'restore';
    setState((previous) =>
      previous.ownerId === owner
        ? { ...previous, busy: 'restore', error: null, notice: null }
        : previous,
    );
    let shouldContinue = false;

    try {
      const result = await restoreBillingPurchases(owner);
      if (!isCurrent()) return;
      if (!result.activeTier) {
        setState((previous) =>
          previous.ownerId === owner
            ? {
                ...previous,
                busy: null,
                activeTier: null,
                error: billingErrorMessage(new BillingFlowError('no_entitlement'), 'restore'),
                notice: null,
              }
            : previous,
        );
      } else {
        const restoredTier = result.activeTier;
        shouldContinue = true;
        setState((previous) =>
          previous.ownerId === owner
            ? {
                ...previous,
                busy: null,
                activeTier: restoredTier,
                error: null,
                notice: `${tierLabel(restoredTier)} subscription restored.`,
              }
            : previous,
        );
      }
    } catch (error) {
      if (!isCurrent()) return;
      const kind = classifyBillingError(error);
      if (kind === 'cancelled' || kind === 'payment_pending') {
        setState((previous) =>
          previous.ownerId === owner
            ? {
                ...previous,
                busy: null,
                error: null,
                notice: billingErrorMessage(error, 'restore'),
              }
            : previous,
        );
      } else {
        setState((previous) =>
          previous.ownerId === owner
            ? {
                ...previous,
                busy: null,
                error: billingErrorMessage(error, 'restore'),
                notice: null,
              }
            : previous,
        );
      }
    } finally {
      if (isCurrent()) busyRef.current = null;
    }

    if (shouldContinue && isCurrent()) onContinueRef.current();
  }, []);

  const visibleState = state.ownerId === ownerId ? state : initialState(ownerId);
  return { ...visibleState, retry, purchase, restore };
}
