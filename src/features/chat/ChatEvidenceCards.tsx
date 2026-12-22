import { router, type Href } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/design/components';
import { spacing } from '@/design/tokens';
import { colors } from '@/features/auth/AuthBrand';
import type { ChatEvidence, ChatFact } from '../../../supabase/functions/_shared/coachChat';

export function factValue(fact: ChatFact, units: 'metric' | 'imperial'): string {
  if (fact.value === null) return 'Not available';
  const v = fact.value;
  if (fact.unit === 'm') return `${(v / (units === 'imperial' ? 1609.344 : 1000)).toFixed(2)} ${units === 'imperial' ? 'mi' : 'km'}`;
  if (fact.unit === 's/km') { const seconds = Math.round(v * (units === 'imperial' ? 1.609344 : 1)); return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')} /${units === 'imperial' ? 'mi' : 'km'}`; }
  if (fact.unit === 's') { const seconds = Math.round(v); return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`; }
  return `${fact.unit === '%' && v > 0 ? '+' : ''}${v.toFixed(fact.unit === '%' ? 1 : 0)}${fact.unit === '%' ? '%' : ''}`;
}
export function FactCards({ evidence, ids }: { evidence: ChatEvidence; ids: readonly string[] }) {
  const labels: Record<string,string> = { recent_count:'Runs', recent_distance:'Distance', previous_distance:'Previous distance', distance_change:'Change', recent_pace:'Avg pace', previous_pace:'Previous avg pace', recent_active:'Active time', latest_distance:'Distance', latest_active:'Active time', latest_pace:'Avg pace' };
  return <View style={styles.facts}>{ids.map(id => evidence.facts.find(f => f.id === id)).filter((f): f is ChatFact => !!f).map(f => <View key={f.id} style={styles.fact}><AppText variant="meta" style={styles.muted}>{f.id === 'recent_distance' && f.label.includes('partial') ? 'Distance · partial' : labels[f.id] ?? f.label}</AppText><AppText style={styles.value}>{factValue(f, evidence.context.units)}</AppText></View>)}</View>;
}
export function ChatEvidenceCards({ evidence }: { evidence: ChatEvidence }) {
  const max = Math.max(1, ...evidence.daily.map(d => d.distanceMeters ?? 0));
  return <View style={{ gap: spacing.md }}>
    <AppText variant="meta" style={styles.muted}>{evidence.window.from} — {evidence.window.through} · {evidence.context.timezone}</AppText>
    <FactCards evidence={evidence} ids={['recent_count', 'recent_distance', 'recent_pace']} />
    <AppText variant="label" style={styles.ink}>Recorded running distance</AppText>
    <View style={styles.chart} accessible accessibilityLabel={evidence.daily.map(d => `${d.date}: ${d.distanceMeters === null ? 'no recorded distance' : `${(d.distanceMeters / 1000).toFixed(2)} kilometres recorded`}`).join('. ')}>{evidence.daily.map(d => <View key={d.date} style={styles.column}><View style={styles.barTrack}><View style={[styles.bar, { height: (d.distanceMeters ?? 0) > 0 ? Math.max(4, d.distanceMeters! / max * 72) : 2, opacity: (d.distanceMeters ?? 0) > 0 ? 1 : 0.2 }]} /></View><AppText style={styles.day}>{d.date.slice(8)}</AppText></View>)}</View>
    <AppText style={styles.caption}>Recorded runs · complete days</AppText>
    {evidence.latestRun && <View style={{ gap: spacing.sm }}><AppText variant="label" style={styles.ink}>Latest recorded run</AppText><FactCards evidence={evidence} ids={['latest_distance', 'latest_active', 'latest_pace']} />{evidence.latestRun.splits.length > 0 && <View style={styles.table}>{evidence.latestRun.splits.slice(-8).map(s => <View key={s.kilometre} style={styles.row}><AppText style={styles.ink}>KM {s.kilometre}</AppText><AppText style={styles.ink}>{factValue({ id: '', label: '', value: s.paceSecPerKm, unit: 's/km' }, evidence.context.units)}</AppText><AppText style={styles.caption}>{s.gpsCoverage === 'gaps' ? 'GPS gaps' : 'Complete'}</AppText></View>)}<AppText style={styles.caption}>Kilometre boundaries · completed splits only</AppText></View>}</View>}
    {evidence.context.plan?.sessions[0] && <View style={{ gap: spacing.xs }}><AppText variant="label" style={styles.ink}>Next authored workout · {evidence.context.plan.state}</AppText><AppText style={styles.ink}>{evidence.context.plan.sessions[0].title} · {evidence.context.plan.sessions[0].date}</AppText><FactCards evidence={evidence} ids={['next_duration', 'next_distance']} />{evidence.context.plan.sessions[0].guidance && <AppText style={styles.ink}>{evidence.context.plan.sessions[0].guidance}</AppText>}<FactCards evidence={evidence} ids={['plan_completed', 'plan_partial', 'plan_skipped', 'plan_unreported']} /></View>}
  </View>;
}
export function EvidenceLinks({ evidence, ids, routes = {} }: { evidence: ChatEvidence; ids: string[]; routes?: Record<string, string> }) {
  if (evidence.context.dataMode === 'synthetic') return null;
  return <View style={{ gap: spacing.xs }}><AppText style={styles.caption}>Snapshot · {new Date(evidence.capturedAtMs).toLocaleDateString()}</AppText>{ids.map(id => evidence.sources.find(s => s.id === id)).filter((s): s is ChatEvidence['sources'][number] => !!s).map(source => <Pressable key={source.id} accessibilityRole="link" onPress={() => router.push((routes[source.id] ?? (source.id === 'context' ? '/profile' : '/history')) as Href)} style={styles.link}><AppText style={styles.linkText}>{source.label}{source.date ? ` · ${source.date}` : ''} ↗</AppText></Pressable>)}</View>;
}
const styles = StyleSheet.create({ ink: { color: colors.ink }, facts: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }, fact: { flexGrow: 1, minWidth: 130, flexBasis: '45%', backgroundColor: colors.porcelain, borderRadius: 18, padding: spacing.sm, gap: spacing.xxs }, muted: { color: colors.muted, fontSize: 10, letterSpacing: 0.5 }, value: { fontSize: 19, fontWeight: '800', color: colors.ink }, chart: { flexDirection: 'row', gap: 8, height: 100 }, column: { flex: 1, alignItems: 'center', gap: 5 }, barTrack: { height: 76, width: '100%', alignItems: 'center', justifyContent: 'flex-end' }, bar: { width: '65%', maxWidth: 32, backgroundColor: '#AC3B13', borderRadius: 20 }, day: { fontSize: 11, color: colors.muted }, caption: { color: colors.muted, fontSize: 12, lineHeight: 18 }, table: { gap: spacing.xs }, row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border, paddingVertical: spacing.xs }, link: { minHeight: 44, justifyContent: 'center' }, linkText: { color: '#AC3B13', fontSize: 13, fontWeight: '700' } });
