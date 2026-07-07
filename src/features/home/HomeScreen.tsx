import { StatusBar } from 'expo-status-bar';
import React, { useMemo, useState } from 'react';
import {
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { colors, radii, shadows, spacing } from '../../theme/tokens';
import { TrackedShow, TrendingShow } from '../../types/domain';

type TabKey = 'tracked' | 'search' | 'settings';

const trackedShows: TrackedShow[] = [
  {
    id: '1',
    title: 'Severance',
    nextEpisode: 'S02E06 airs Jul 14',
    progressLabel: '5 / 12 watched',
    posterColor: '#1E3A5F',
    totalUnwatched: 7,
    status: 'returning',
  },
  {
    id: '2',
    title: 'The Bear',
    nextEpisode: 'Season completed',
    progressLabel: '24 / 30 watched',
    posterColor: '#8C3A3A',
    totalUnwatched: 6,
    status: 'in_production',
  },
  {
    id: '3',
    title: 'Silo',
    nextEpisode: 'S02E01 airs Aug 02',
    progressLabel: '10 / 10 watched',
    posterColor: '#315C4C',
    totalUnwatched: 0,
    status: 'returning',
  },
];

const trendingStub: TrendingShow[] = [
  { id: 't1', title: 'House of the Dragon', rank: 1, network: 'HBO' },
  { id: 't2', title: 'The Boys', rank: 2, network: 'Prime Video' },
  { id: 't3', title: 'One Piece', rank: 3, network: 'Netflix' },
];

const tabs: Array<{ key: TabKey; label: string }> = [
  { key: 'tracked', label: 'Tracked' },
  { key: 'search', label: 'Search' },
  { key: 'settings', label: 'Settings' },
];

export default function HomeScreen() {
  const [tab, setTab] = useState<TabKey>('tracked');
  const [query, setQuery] = useState('');

  const filteredShows = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      return trackedShows;
    }
    return trackedShows.filter((show) => show.title.toLowerCase().includes(q));
  }, [query]);

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar style="dark" />
      <View style={styles.hero}>
        <Text style={styles.eyebrow}>TV TRACKING</Text>
        <Text style={styles.title}>TVTime Reboot</Text>
        <Text style={styles.subtitle}>Daily synced episodes for the shows you follow.</Text>
      </View>

      <View style={styles.tabBar}>
        {tabs.map((item) => {
          const selected = tab === item.key;
          return (
            <Pressable
              key={item.key}
              onPress={() => setTab(item.key)}
              style={[styles.tabButton, selected && styles.tabButtonActive]}
            >
              <Text style={[styles.tabLabel, selected && styles.tabLabelActive]}>{item.label}</Text>
            </Pressable>
          );
        })}
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        {tab === 'tracked' && (
          <>
            <View style={styles.cardPrimary}>
              <Text style={styles.cardPrimaryTitle}>Today</Text>
              <Text style={styles.cardPrimaryCopy}>
                2 new episodes available, 13 episodes left to watch.
              </Text>
            </View>

            {filteredShows.map((show) => (
              <View key={show.id} style={styles.showCard}>
                <View style={[styles.posterStub, { backgroundColor: show.posterColor }]} />
                <View style={styles.showMeta}>
                  <Text style={styles.showTitle}>{show.title}</Text>
                  <Text style={styles.showDetail}>{show.nextEpisode}</Text>
                  <Text style={styles.showDetail}>{show.progressLabel}</Text>
                </View>
                <View style={styles.badge}>
                  <Text style={styles.badgeText}>{show.totalUnwatched}</Text>
                </View>
              </View>
            ))}
          </>
        )}

        {tab === 'search' && (
          <>
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Search tracked shows"
              placeholderTextColor={colors.textSecondary}
              style={styles.searchInput}
            />
            <Text style={styles.sectionTitle}>Trending (Phase 2)</Text>
            {trendingStub.map((item) => (
              <View key={item.id} style={styles.trendingRow}>
                <Text style={styles.rank}>#{item.rank}</Text>
                <View style={styles.trendingMeta}>
                  <Text style={styles.trendingTitle}>{item.title}</Text>
                  <Text style={styles.trendingSub}>{item.network}</Text>
                </View>
                <Text style={styles.phaseTag}>Later</Text>
              </View>
            ))}
          </>
        )}

        {tab === 'settings' && (
          <View style={styles.settingsCard}>
            <Text style={styles.sectionTitle}>Sync Plan</Text>
            <Text style={styles.settingsText}>Source: TMDB (primary), TVMaze fallback.</Text>
            <Text style={styles.settingsText}>User mode: single local user (no auth yet).</Text>
            <Text style={styles.settingsText}>Background sync: Supabase cron once every 24h.</Text>
            <Text style={styles.settingsText}>Widgets: planned in Phase 2.</Text>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  hero: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing.sm,
    backgroundColor: '#E8F3F5',
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
  },
  eyebrow: {
    color: '#3A5863',
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 1,
    marginBottom: spacing.xs,
  },
  title: {
    color: colors.textPrimary,
    fontSize: 31,
    fontWeight: '800',
  },
  subtitle: {
    color: colors.textSecondary,
    fontSize: 14,
    marginTop: spacing.xs,
    marginBottom: spacing.sm,
  },
  tabBar: {
    flexDirection: 'row',
    marginHorizontal: spacing.lg,
    marginTop: spacing.md,
    marginBottom: spacing.sm,
    backgroundColor: colors.surfaceMuted,
    borderRadius: radii.pill,
    padding: spacing.xs,
  },
  tabButton: {
    flex: 1,
    borderRadius: radii.pill,
    paddingVertical: spacing.sm,
    alignItems: 'center',
  },
  tabButtonActive: {
    backgroundColor: colors.surface,
    ...shadows.card,
  },
  tabLabel: {
    color: colors.textSecondary,
    fontWeight: '600',
  },
  tabLabelActive: {
    color: colors.textPrimary,
    fontWeight: '700',
  },
  content: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xl,
    paddingTop: spacing.sm,
    gap: spacing.md,
  },
  cardPrimary: {
    backgroundColor: '#114B5F',
    borderRadius: radii.lg,
    padding: spacing.lg,
  },
  cardPrimaryTitle: {
    color: '#E6FAFF',
    fontWeight: '700',
    marginBottom: spacing.xs,
    fontSize: 15,
  },
  cardPrimaryCopy: {
    color: '#D4EEF4',
    lineHeight: 20,
  },
  showCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    padding: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.card,
  },
  posterStub: {
    width: 48,
    height: 68,
    borderRadius: radii.sm,
    marginRight: spacing.md,
  },
  showMeta: {
    flex: 1,
    gap: spacing.xxs,
  },
  showTitle: {
    color: colors.textPrimary,
    fontWeight: '700',
    fontSize: 16,
  },
  showDetail: {
    color: colors.textSecondary,
    fontSize: 13,
  },
  badge: {
    minWidth: 30,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.pill,
    backgroundColor: colors.accentSoft,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
  },
  badgeText: {
    color: colors.accent,
    fontWeight: '700',
  },
  searchInput: {
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    color: colors.textPrimary,
  },
  sectionTitle: {
    color: colors.textPrimary,
    fontWeight: '700',
    fontSize: 18,
    marginBottom: spacing.xs,
    marginTop: spacing.sm,
  },
  trendingRow: {
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  rank: {
    color: colors.warning,
    fontWeight: '800',
    width: 32,
  },
  trendingMeta: {
    flex: 1,
  },
  trendingTitle: {
    color: colors.textPrimary,
    fontWeight: '700',
  },
  trendingSub: {
    color: colors.textSecondary,
    marginTop: spacing.xxs,
  },
  phaseTag: {
    color: '#6E5A00',
    backgroundColor: '#FFF4C7',
    borderRadius: radii.pill,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xxs,
    overflow: 'hidden',
  },
  settingsCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  settingsText: {
    color: colors.textSecondary,
    lineHeight: 20,
  },
});
