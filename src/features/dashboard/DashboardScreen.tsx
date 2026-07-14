import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, SafeAreaView, ScrollView, StyleSheet, Text, View } from 'react-native';

import Badge from '../../components/ui/Badge';
import Card from '../../components/ui/Card';
import { getDashboardShows, TrackedShowListItem, invalidateTrackedShowsCache } from '../../lib/repositories/shows';
import { syncTrackedShowsEpisodes } from '../../lib/services/syncService';
import { colors, radii, spacing, typography } from '../../theme/tokens';

interface DashboardScreenProps {
  onOpenShow: (showId: number) => void;
}

export default function DashboardScreen({ onOpenShow }: DashboardScreenProps) {
  const [toSee, setToSee] = useState<TrackedShowListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function loadData(options?: { showLoader?: boolean }) {
    const showLoader = options?.showLoader ?? true;
    try {
      if (showLoader) {
        setLoading(true);
      }
      setError(null);
      const rows = await getDashboardShows();
      setToSee(rows);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Failed to load dashboard.');
    } finally {
      if (showLoader) {
        setLoading(false);
      }
    }
  }

  useEffect(() => {
    let cancelled = false;

    async function bootstrapDashboard() {
      // 1) Load current To See data immediately (fast path)
      await loadData({ showLoader: true });
      if (cancelled) {
        return;
      }

      // 2) Sync in background and refresh after it completes
      try {
        setSyncing(true);
        await syncTrackedShowsEpisodes();
        await invalidateTrackedShowsCache();
        if (!cancelled) {
          await loadData({ showLoader: false });
        }
      } catch (syncError) {
        if (!cancelled) {
          setError(syncError instanceof Error ? syncError.message : 'Background sync failed.');
        }
      } finally {
        if (!cancelled) {
          setSyncing(false);
        }
      }
    }

    bootstrapDashboard();
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleRefresh() {
    try {
      setSyncing(true);
      // Sync episodes from TMDB, then reload dashboard
      await syncTrackedShowsEpisodes({ force: true });
      // Invalidate cache to force fresh load
      await invalidateTrackedShowsCache();
      await loadData({ showLoader: false });
    } catch (refreshError) {
      setError(refreshError instanceof Error ? refreshError.message : 'Failed to refresh.');
    } finally {
      setSyncing(false);
    }
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView 
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={syncing} onRefresh={handleRefresh} tintColor={colors.accent} />}
      >
        <View style={styles.hero}>
          <Text style={styles.eyebrow}>HOME</Text>
          <Text style={styles.title}>Dashboard</Text>
          <Text style={styles.subtitle}>Track progress, jump back to shows, and keep watching.</Text>
        </View>

        <Card>
          <View style={styles.cardHeader}>
            <Text style={styles.cardTitle}>Pending Episodes</Text>
            {syncing && (
              <Badge label="Syncing..." tone="accent" />
            )}
          </View>
          {loading && <ActivityIndicator size="small" color={colors.accent} />}
          {!!error && <Text style={styles.errorText}>{error}</Text>}
          {!loading && !error && toSee.length === 0 && (
            <Text style={styles.subtitle}>No recent activity — pull to refresh or check To See for all pending shows.</Text>
          )}
          {!loading &&
            !error &&
            toSee.map((show) => (
              <Pressable
                key={show.showId}
                style={styles.actionRow}
                onPress={() => (show.tmdbShowId ? onOpenShow(show.tmdbShowId) : undefined)}
                disabled={!show.tmdbShowId}
              >
                <View>
                  <Text style={styles.actionLabel}>{show.title}</Text>
                  <Text style={styles.progressText}>
                    {show.watchedEpisodes}/{show.releasedEpisodes} watched • {show.unwatchedEpisodes} left
                  </Text>
                  {!!show.latestReleasedAirDate && (
                    <Text style={styles.latestReleaseText}>Latest release: {show.latestReleasedAirDate}</Text>
                  )}
                </View>
                <Badge label={show.tmdbShowId ? 'Resume' : 'TMDB N/A'} tone="accent" />
              </Pressable>
          ))}
        </Card>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    padding: spacing.lg,
    gap: spacing.lg,
  },
  hero: {
    backgroundColor: colors.surfaceMuted,
    borderRadius: radii.lg,
    padding: spacing.lg,
  },
  eyebrow: {
    color: colors.accent,
    fontWeight: '700',
    fontSize: 12,
    letterSpacing: 1,
    marginBottom: spacing.xs,
  },
  title: {
    color: colors.textPrimary,
    ...typography.title,
  },
  subtitle: {
    color: colors.textSecondary,
    marginTop: spacing.sm,
    lineHeight: 20,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  cardTitle: {
    color: colors.textPrimary,
    ...typography.sectionTitle,
  },
  actionRow: {
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  actionLabel: {
    color: colors.textPrimary,
    fontWeight: '600',
  },
  actionHint: {
    color: colors.textSecondary,
  },
  progressText: {
    color: colors.textSecondary,
    marginTop: spacing.xxs,
  },
  latestReleaseText: {
    color: colors.textSecondary,
    marginTop: spacing.xxs,
    fontSize: 12,
  },
  errorText: {
    color: '#FF8B8B',
  },
});
