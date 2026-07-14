import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, SafeAreaView, ScrollView, StyleSheet, Text, View } from 'react-native';

import Badge from '../../components/ui/Badge';
import Card from '../../components/ui/Card';
import { getToSeeShows, TrackedShowListItem } from '../../lib/repositories/shows';
import { colors, spacing, typography } from '../../theme/tokens';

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
          <Card>
            <Text style={styles.emptyText}>Nothing pending. You are caught up.</Text>
          </Card>
        )}
        {shows.map((show) => (
          <Pressable
            key={show.showId}
            style={styles.cardPressable}
            onPress={() => (show.tmdbShowId ? onOpenShow(show.tmdbShowId) : undefined)}
            disabled={!show.tmdbShowId}
          >
            <Card variant="elevated">
              <Text style={styles.title}>{show.title}</Text>
              <Text style={styles.meta}>
                {show.unwatchedEpisodes} episode(s) to watch • {show.watchedEpisodes}/{show.releasedEpisodes}{' '}
                watched
              </Text>
              <Badge label={show.tmdbShowId ? 'Continue' : 'TMDB mapping missing'} tone="warning" />
            </Card>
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
    ...typography.title,
  },
  subheader: {
    color: colors.textSecondary,
    marginBottom: spacing.xs,
  },
  cardPressable: {
    borderRadius: 14,
  },
  title: {
    color: colors.textPrimary,
    ...typography.sectionTitle,
  },
  meta: {
    color: colors.textSecondary,
    marginTop: spacing.xs,
  },
  emptyText: {
    color: colors.textSecondary,
    ...typography.body,
  },
  errorText: {
    color: '#FF8B8B',
  },
});
