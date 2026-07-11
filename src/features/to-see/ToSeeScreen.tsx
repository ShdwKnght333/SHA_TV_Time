import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, SafeAreaView, ScrollView, StyleSheet, Text, View } from 'react-native';

import { getToSeeShows, TrackedShowListItem } from '../../lib/repositories/shows';
import { colors, radii, shadows, spacing } from '../../theme/tokens';

interface ToSeeScreenProps {
  onOpenShow: (showId: number) => void;
}

export default function ToSeeScreen({ onOpenShow }: ToSeeScreenProps) {
  const [shows, setShows] = useState<TrackedShowListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        setLoading(true);
        setError(null);
        const rows = await getToSeeShows();
        if (!cancelled) {
          setShows(rows);
        }
      } catch (loadError) {
        if (!cancelled) {
          setError(loadError instanceof Error ? loadError.message : 'Failed to load unwatched shows.');
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.header}>To See</Text>
        <Text style={styles.subheader}>Tracked shows with unwatched episodes.</Text>
        {loading && <ActivityIndicator size="small" color={colors.accent} />}
        {!!error && <Text style={styles.errorText}>{error}</Text>}
        {!loading && !error && shows.length === 0 && (
          <View style={styles.card}>
            <Text style={styles.emptyText}>Nothing pending. You are caught up.</Text>
          </View>
        )}
        {shows.map((show) => (
          <Pressable
            key={show.showId}
            style={styles.card}
            onPress={() => (show.tmdbShowId ? onOpenShow(show.tmdbShowId) : undefined)}
            disabled={!show.tmdbShowId}
          >
            <Text style={styles.title}>{show.title}</Text>
            <Text style={styles.meta}>
              {show.unwatchedEpisodes} episode(s) to watch • {show.watchedEpisodes}/{show.releasedEpisodes}{' '}
              watched
            </Text>
            <Text style={styles.status}>{show.tmdbShowId ? 'Continue' : 'TMDB mapping missing'}</Text>
          </Pressable>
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
  status: {
    color: colors.accent,
    marginTop: spacing.sm,
    fontWeight: '700',
  },
  emptyText: {
    color: colors.textSecondary,
  },
  errorText: {
    color: '#FF8B8B',
  },
});
