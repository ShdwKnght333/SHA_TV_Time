import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, SafeAreaView, ScrollView, StyleSheet, Text, View } from 'react-native';

import { getArchivedShows, setTrackingStatus, TrackedShowListItem, invalidateTrackedShowsCache } from '../../lib/repositories/shows';
import { colors, radii, shadows, spacing } from '../../theme/tokens';

interface ArchivedShowsScreenProps {
  onOpenShow: (showId: number) => void;
}

export default function ArchivedShowsScreen({ onOpenShow }: ArchivedShowsScreenProps) {
  const [shows, setShows] = useState<TrackedShowListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [unarchiving, setUnarchiving] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        setLoading(true);
        setError(null);
        const rows = await getArchivedShows();
        if (!cancelled) setShows(rows);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : 'Failed to load archived shows.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => { cancelled = true; };
  }, []);

  async function handleUnarchive(show: TrackedShowListItem) {
    try {
      setUnarchiving(show.showId);
      await setTrackingStatus(show.showId, 'watching');
      await invalidateTrackedShowsCache();
      setShows((prev) => prev.filter((s) => s.showId !== show.showId));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to unarchive show.');
    } finally {
      setUnarchiving(null);
    }
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.header}>Archived</Text>
        <Text style={styles.subheader}>Shows you set aside — no longer shown in To See.</Text>
        {loading && <ActivityIndicator size="small" color={colors.accent} />}
        {!!error && <Text style={styles.errorText}>{error}</Text>}
        {!loading && !error && shows.length === 0 && (
          <View style={styles.card}>
            <Text style={styles.emptyText}>No archived shows.</Text>
          </View>
        )}
        {shows.map((show) => (
          <View key={show.showId} style={styles.card}>
            <Pressable
              onPress={() => (show.tmdbShowId ? onOpenShow(show.tmdbShowId) : undefined)}
              disabled={!show.tmdbShowId}
            >
              <Text style={styles.title}>{show.title}</Text>
              <Text style={styles.meta}>
                {show.watchedEpisodes}/{show.releasedEpisodes} watched • {show.unwatchedEpisodes} left
              </Text>
            </Pressable>
            <Pressable
              style={styles.unarchiveButton}
              onPress={() => handleUnarchive(show)}
              disabled={unarchiving === show.showId}
            >
              <Text style={styles.unarchiveText}>
                {unarchiving === show.showId ? 'Restoring...' : 'Restore to watching'}
              </Text>
            </Pressable>
          </View>
        ))}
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
    gap: spacing.md,
  },
  header: {
    color: colors.textPrimary,
    fontSize: 28,
    fontWeight: '800',
    marginBottom: spacing.xs,
  },
  subheader: {
    color: colors.textSecondary,
    marginBottom: spacing.xs,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.sm,
    ...shadows.card,
  },
  title: {
    color: colors.textPrimary,
    fontSize: 17,
    fontWeight: '700',
  },
  meta: {
    color: colors.textSecondary,
    marginTop: spacing.xs,
  },
  unarchiveButton: {
    alignSelf: 'flex-start',
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.accent,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
  unarchiveText: {
    color: colors.accent,
    fontWeight: '700',
    fontSize: 13,
  },
  emptyText: {
    color: colors.textSecondary,
  },
  errorText: {
    color: '#FF8B8B',
  },
});
