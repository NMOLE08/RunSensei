import { useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { PLAN_DETAILS } from './planDetails';
import {
  BILLING_PERIODS,
  PAID_TIERS,
  billingLabel,
  billingPeriodNoun,
  localizedPackagePrice,
  paywallPackageSlotFor,
  tierLabel,
} from './plans';
import type { BillingPeriod, PaidTier } from './plans';
import { usePaywallBilling } from './usePaywallBilling';

export type PaywallProps = {
  ownerId: string;
  onContinue: () => void;
};

const heroImage = require('../../../assets/paywall/coaches-at-the-track.png');

const ink = '#211F1C';
const muted = '#68615B';
const page = '#FCFAF6';
const panel = '#FFFFFF';
const border = '#E9E2D9';
const active = '#C44209';
const activeDeep = '#A33706';
const peach = '#FFF0E3';
const inset = '#F7F1E9';
const success = '#4F6B3B';
const successPanel = '#F1F5E9';

export function Paywall({ ownerId, onContinue }: PaywallProps) {
  const [tier, setTier] = useState<PaidTier>('plus');
  const [billing, setBilling] = useState<BillingPeriod>('monthly');
  const billingState = usePaywallBilling(ownerId, onContinue);

  const { width: windowWidth } = useWindowDimensions();
  const heroWidth = Math.max(1, Math.min(windowWidth - 40, 344));
  const heroHeight = Math.round(heroWidth * 9 / 16);
  const slot = paywallPackageSlotFor(tier, billing);
  const selectedPackage = billingState.packages[slot.id];
  const price = localizedPackagePrice(slot, selectedPackage);
  const periodNoun = billingPeriodNoun(billing);
  const activeTier = billingState.activeTier;
  const selectingActiveTier = activeTier === tier;
  const loading = billingState.phase === 'loading';
  const purchasing = billingState.busy === 'purchase';
  const restoring = billingState.busy === 'restore';
  const busy = billingState.busy !== null;
  const controlsDisabled = busy;
  const primaryBusy = !selectingActiveTier && (loading || purchasing);
  const primaryDisabled = busy || (!selectingActiveTier && (billingState.phase !== 'ready' || !selectedPackage));
  const canRetry =
    !loading && !busy && billingState.canRestore &&
    (billingState.phase === 'error' || billingState.phase === 'unavailable');
  const canRestore =
    billingState.canRestore && !loading && !busy && Boolean(ownerId.trim());
  const showActiveBanner = activeTier !== null;

  let primaryLabel: string;
  if (selectingActiveTier) primaryLabel = `Continue with ${tierLabel(tier)}`;
  else if (loading) primaryLabel = 'Loading plans…';
  else if (purchasing) primaryLabel = 'Opening store…';
  else if (billingState.phase === 'error' || billingState.phase === 'unavailable') primaryLabel = 'Subscriptions unavailable';
  else if (!selectedPackage) primaryLabel = 'Plan unavailable';
  else primaryLabel = `Subscribe to ${tierLabel(tier)}`;

  const handlePrimary = () => {
    if (primaryDisabled) return;
    if (selectingActiveTier) {
      onContinue();
      return;
    }
    if (!selectedPackage || billingState.phase !== 'ready') return;
    void billingState.purchase(slot, selectedPackage);
  };

  return (
    <SafeAreaView edges={['top', 'bottom', 'left', 'right']} style={styles.safe}>
      <View style={styles.topBar}>
        <Text style={styles.brand}>TORTO MEMBERSHIP</Text>
        <Pressable
          accessibilityHint="Continues without changing your subscription"
          accessibilityLabel="Close paywall"
          accessibilityRole="button"
          hitSlop={8}
          onPress={onContinue}
          style={({ pressed }) => [styles.closeButton, pressed && styles.closeButtonPressed]}
          testID="paywall-close"
        >
          <View style={[styles.closeLine, styles.closeLineForward]} />
          <View style={[styles.closeLine, styles.closeLineBackward]} />
        </Pressable>
      </View>

      <ScrollView
        alwaysBounceVertical={false}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.column}>
          <View style={[
            styles.heroFrame,
            { width: heroWidth, height: heroHeight },
          ]}>
            <Image
              accessibilityLabel="Moss and Jett at the running track"
              accessible
              resizeMode="contain"
              source={heroImage}
              style={styles.hero}
            />
          </View>

          <View style={styles.heading}>
            <Text accessibilityRole="header" style={styles.title}>Choose your plan</Text>
          </View>

          {showActiveBanner ? (
            <View style={styles.activeBanner} testID="paywall-active-banner">
              <View style={styles.activeDot} />
              <Text style={styles.activeBannerText}>
                {tierLabel(activeTier)} is active on this account
              </Text>
            </View>
          ) : null}

          <View accessibilityLabel="Plan tier" accessibilityRole="radiogroup" style={styles.tierRow}>
            {PAID_TIERS.map((tierOption) => {
              const optionSlot = paywallPackageSlotFor(tierOption, billing);
              const optionPackage = billingState.packages[optionSlot.id];
              const optionPrice = localizedPackagePrice(optionSlot, optionPackage);
              const selected = tier === tierOption;
              const optionUnavailable = billingState.phase === 'ready' && !optionPackage;
              return (
                <Pressable
                  accessibilityLabel={`${tierLabel(tierOption)}, ${optionPrice} per ${billingPeriodNoun(billing)}${activeTier === tierOption ? ', current plan' : ''}`}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: selected, disabled: controlsDisabled }}
                  disabled={controlsDisabled}
                  key={tierOption}
                  onPress={() => setTier(tierOption)}
                  style={({ pressed }) => [
                    styles.tierCard,
                    selected && styles.tierCardSelected,
                    pressed && !controlsDisabled && styles.controlPressed,
                  ]}
                  testID={`paywall-tier-${tierOption}`}
                >
                  <View style={styles.tierTopRow}>
                    <Text style={[styles.tierName, selected && styles.tierNameSelected]}>
                      {tierLabel(tierOption)}
                    </Text>
                    {activeTier === tierOption ? (
                      <View style={styles.currentBadge}>
                        <Text style={styles.currentBadgeText}>Current</Text>
                      </View>
                    ) : null}
                  </View>
                  <Text style={[styles.tierPrice, selected && styles.tierPriceSelected]} testID={`paywall-price-${tierOption}`}>
                    {optionPrice}
                  </Text>
                  <Text style={[styles.tierPeriod, selected && styles.tierPeriodSelected]}>
                    per {billingPeriodNoun(billing)}
                  </Text>
                  {optionUnavailable ? (
                    <Text style={styles.tierUnavailable}>Not available in store</Text>
                  ) : null}
                </Pressable>
              );
            })}
          </View>

          <View style={styles.billingBlock}>
            <View accessibilityLabel="Billing period" accessibilityRole="radiogroup" style={styles.segment}>
              {BILLING_PERIODS.map((period) => {
                const selected = billing === period;
                return (
                  <Pressable
                    accessibilityLabel={`${billingLabel(period)} billing`}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: selected, disabled: controlsDisabled }}
                    disabled={controlsDisabled}
                    key={period}
                    onPress={() => setBilling(period)}
                    style={({ pressed }) => [
                      styles.segmentOption,
                      selected && styles.segmentOptionSelected,
                      pressed && !controlsDisabled && styles.controlPressed,
                    ]}
                    testID={`paywall-billing-${period}`}
                  >
                    <Text style={[styles.segmentText, selected && styles.segmentTextSelected]}>
                      {billingLabel(period)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View style={styles.detailsCard}>
            <View style={styles.detailsHeader}>
              <Text style={styles.detailsTitle}>{tierLabel(tier)} includes</Text>
              <Text style={styles.detailsPrice}>{price} / {periodNoun}</Text>
            </View>
            {PLAN_DETAILS[tier].map((detail) => (
              <View key={detail} style={styles.detailRow}>
                <View style={styles.detailBullet} />
                <Text style={styles.detailText}>{detail}</Text>
              </View>
            ))}
            {loading ? (
              <View style={styles.loadingRow}>
                <ActivityIndicator color={active} size="small" />
                <Text style={styles.loadingText}>Checking local store prices…</Text>
              </View>
            ) : null}
          </View>

          {billingState.error ? (
            <View accessibilityLiveRegion="polite" accessibilityRole="alert" style={styles.errorBox} testID="paywall-error">
              <Text style={styles.errorText}>{billingState.error}</Text>
              {canRetry ? (
                <Pressable
                  accessibilityLabel="Try loading subscription options again"
                  accessibilityRole="button"
                  onPress={billingState.retry}
                  style={({ pressed }) => [styles.retryButton, pressed && styles.retryButtonPressed]}
                  testID="paywall-retry"
                >
                  <Text style={styles.retryButtonText}>Try again</Text>
                </Pressable>
              ) : null}
            </View>
          ) : null}

          {billingState.notice ? (
            <View accessibilityLiveRegion="polite" style={styles.noticeBox} testID="paywall-notice">
              <Text style={styles.noticeText}>{billingState.notice}</Text>
            </View>
          ) : null}

          <View style={styles.actions}>
            <Pressable
              accessibilityLabel={primaryLabel}
              accessibilityRole="button"
              accessibilityState={{ busy: primaryBusy, disabled: primaryDisabled }}
              disabled={primaryDisabled}
              onPress={handlePrimary}
              style={({ pressed }) => [
                styles.primaryButton,
                primaryDisabled && styles.primaryButtonDisabled,
                pressed && !primaryDisabled && styles.primaryButtonPressed,
              ]}
              testID="paywall-subscribe"
            >
              {primaryBusy ? (
                <ActivityIndicator color="#FFFFFF" size="small" style={styles.primarySpinner} />
              ) : null}
              <Text style={styles.primaryButtonText}>{primaryLabel}</Text>
            </Pressable>

            <View style={styles.secondaryActions}>
              <Pressable
                accessibilityLabel={restoring ? 'Restoring purchases' : 'Restore purchases'}
                accessibilityRole="button"
                accessibilityState={{ busy: restoring, disabled: !canRestore }}
                disabled={!canRestore}
                onPress={() => {
                  if (canRestore) void billingState.restore();
                }}
                style={({ pressed }) => [
                  styles.restoreButton,
                  pressed && canRestore && styles.restoreButtonPressed,
                ]}
                testID="paywall-restore"
              >
                {restoring ? (
                  <ActivityIndicator color={active} size="small" style={styles.restoreSpinner} />
                ) : null}
                <Text style={[styles.restoreButtonText, !canRestore && styles.restoreButtonTextDisabled]}>
                  {restoring ? 'Restoring purchases…' : 'Restore purchases'}
                </Text>
              </Pressable>
              <Pressable
                accessibilityLabel="Not now, continue without subscribing"
                accessibilityRole="button"
                onPress={onContinue}
                style={({ pressed }) => [styles.notNowButton, pressed && styles.notNowButtonPressed]}
                testID="paywall-not-now"
              >
                <Text style={styles.notNowText}>Not now</Text>
              </Pressable>
            </View>
          </View>

          <Text style={styles.legalText}>
            Subscriptions renew automatically. Manage or cancel in your App Store or Google Play settings.
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

export default Paywall;

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: page,
  },
  topBar: {
    alignItems: 'center',
    alignSelf: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    maxWidth: 560,
    paddingHorizontal: 20,
    paddingBottom: 8,
    paddingTop: 6,
    width: '100%',
  },
  brand: {
    color: active,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.6,
  },
  closeButton: {
    alignItems: 'center',
    backgroundColor: panel,
    borderColor: border,
    borderRadius: 22,
    borderWidth: StyleSheet.hairlineWidth,
    height: 44,
    justifyContent: 'center',
    width: 44,
  },
  closeButtonPressed: {
    backgroundColor: peach,
  },
  closeLine: {
    backgroundColor: ink,
    borderRadius: 1,
    height: 2,
    position: 'absolute',
    width: 17,
  },
  closeLineForward: {
    transform: [{ rotate: '45deg' }],
  },
  closeLineBackward: {
    transform: [{ rotate: '-45deg' }],
  },
  scrollContent: {
    paddingBottom: 10,
    paddingHorizontal: 20,
  },
  column: {
    alignSelf: 'center',
    gap: 10,
    maxWidth: 520,
    width: '100%',
  },
  heroFrame: {
    alignSelf: 'center',
    backgroundColor: peach,
    borderRadius: 20,
    overflow: 'hidden',
  },
  hero: {
    width: '100%',
    height: '100%',
  },
  heading: {
    gap: 6,
    paddingHorizontal: 2,
  },
  title: {
    color: ink,
    fontSize: 34,
    fontWeight: '800',
    letterSpacing: -1,
    lineHeight: 39,
  },

  activeBanner: {
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: successPanel,
    borderColor: '#DCE7CD',
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  activeDot: {
    backgroundColor: success,
    borderRadius: 4,
    height: 8,
    width: 8,
  },
  activeBannerText: {
    color: success,
    fontSize: 13,
    fontWeight: '700',
  },
  tierRow: {
    flexDirection: 'row',
    gap: 12,
  },
  tierCard: {
    backgroundColor: panel,
    borderColor: border,
    borderRadius: 22,
    borderWidth: 1.5,
    flex: 1,
    gap: 2,
    minHeight: 84,
    padding: 10,
  },
  tierCardSelected: {
    backgroundColor: peach,
    borderColor: active,
  },
  controlPressed: {
    opacity: 0.78,
  },
  tierTopRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8,
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  tierName: {
    color: ink,
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  tierNameSelected: {
    color: activeDeep,
  },
  currentBadge: {
    backgroundColor: panel,
    borderColor: '#DCE7CD',
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  currentBadgeText: {
    color: success,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  tierPrice: {
    color: ink,
    fontSize: 25,
    fontWeight: '800',
    letterSpacing: -0.6,
    lineHeight: 30,
  },
  tierPriceSelected: {
    color: activeDeep,
  },
  tierPeriod: {
    color: muted,
    fontSize: 13,
    lineHeight: 18,
  },
  tierPeriodSelected: {
    color: '#7D4630',
  },
  tierUnavailable: {
    color: active,
    fontSize: 11,
    fontWeight: '700',
    lineHeight: 15,
    marginTop: 4,
  },
  billingBlock: {
    gap: 8,
  },
  segment: {
    backgroundColor: inset,
    borderColor: border,
    borderRadius: 16,
    borderWidth: 1,
    flexDirection: 'row',
    padding: 4,
  },
  segmentOption: {
    alignItems: 'center',
    borderRadius: 12,
    flex: 1,
    justifyContent: 'center',
    minHeight: 44,
    paddingHorizontal: 12,
  },
  segmentOptionSelected: {
    backgroundColor: panel,
    shadowColor: '#3A2518',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 5,
    elevation: 2,
  },
  segmentText: {
    color: muted,
    fontSize: 15,
    fontWeight: '700',
  },
  segmentTextSelected: {
    color: ink,
  },
  detailsCard: {
    backgroundColor: panel,
    borderColor: border,
    borderRadius: 24,
    borderWidth: 1,
    gap: 4,
    padding: 10,
  },
  detailsHeader: {
    alignItems: 'baseline',
    flexDirection: 'row',
    gap: 12,
    justifyContent: 'space-between',
    marginBottom: 2,
  },
  detailsTitle: {
    color: ink,
    fontSize: 18,
    fontWeight: '800',
  },
  detailsPrice: {
    color: activeDeep,
    fontSize: 14,
    fontWeight: '700',
  },
  detailRow: {
    alignItems: 'flex-start',
    flexDirection: 'row',
    gap: 10,
  },
  detailBullet: {
    backgroundColor: active,
    borderRadius: 3,
    height: 6,
    marginTop: 7,
    width: 6,
  },
  detailText: {
    color: ink,
    flex: 1,
    fontSize: 13,
    lineHeight: 17,
  },
  loadingRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8,
    paddingTop: 2,
  },
  loadingText: {
    color: muted,
    fontSize: 13,
    lineHeight: 18,
  },
  errorBox: {
    alignItems: 'flex-start',
    backgroundColor: '#FFF1EC',
    borderColor: '#F3C9B9',
    borderRadius: 18,
    borderWidth: 1,
    gap: 10,
    padding: 9,
  },
  errorText: {
    color: '#8E3218',
    fontSize: 14,
    lineHeight: 20,
  },
  retryButton: {
    backgroundColor: panel,
    borderColor: '#E8B8A5',
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  retryButtonPressed: {
    backgroundColor: peach,
  },
  retryButtonText: {
    color: activeDeep,
    fontSize: 13,
    fontWeight: '800',
  },
  noticeBox: {
    backgroundColor: inset,
    borderColor: border,
    borderRadius: 18,
    borderWidth: 1,
    padding: 14,
  },
  noticeText: {
    color: ink,
    fontSize: 14,
    lineHeight: 20,
  },
  actions: {
    gap: 2,
  },
  secondaryActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  primaryButton: {
    alignItems: 'center',
    backgroundColor: active,
    borderRadius: 18,
    flexDirection: 'row',
    justifyContent: 'center',
    minHeight: 50,
    paddingHorizontal: 20,
    paddingVertical: 14,
    shadowColor: '#8A2D0C',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.2,
    shadowRadius: 14,
    elevation: 4,
  },
  primaryButtonPressed: {
    backgroundColor: activeDeep,
  },
  primaryButtonDisabled: {
    backgroundColor: '#D9B7A8',
    shadowOpacity: 0,
    elevation: 0,
  },
  primarySpinner: {
    marginRight: 8,
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '800',
  },
  restoreButton: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'center',
    minHeight: 48,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  restoreButtonPressed: {
    opacity: 0.62,
  },
  restoreSpinner: {
    marginRight: 8,
  },
  restoreButtonText: {
    color: activeDeep,
    fontSize: 15,
    fontWeight: '700',
  },
  restoreButtonTextDisabled: {
    color: '#B9ADA5',
  },
  legalText: {
    color: muted,
    fontSize: 12,
    lineHeight: 18,
    paddingHorizontal: 4,
    textAlign: 'center',
  },
  notNowButton: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 44,
    paddingHorizontal: 16,
  },
  notNowButtonPressed: {
    opacity: 0.6,
  },
  notNowText: {
    color: muted,
    fontSize: 15,
    fontWeight: '700',
    textDecorationLine: 'underline',
  },
});
