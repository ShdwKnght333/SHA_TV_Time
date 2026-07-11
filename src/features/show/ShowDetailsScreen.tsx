import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import {
  getSeasonDetails,
  getShowDetails,
  TmdbSeasonDetails,
  TmdbShowDetails,
} from '../../lib/providers/tmdb';
import { getSeasonEpisodeWatchMap } from '../../lib/repositories/shows';
import { colors, radii, shadows, spacing } from '../../theme/tokens';

interface ShowDetailsScreenProps {
  showId: number;
  onOpenEpisode: (seasonNumber: number, episodeNumber: number) => void;
}

export default function ShowDetailsScreen({ showId, onOpenEpisode }: ShowDetailsScreenProps) {
  const [details, setDetails] = useState<TmdbShowDetails | null>(null);
  const [season, setSeason] = useState<TmdbSeasonDetails | null>(null);
  const [selectedSeason, setSelectedSeason] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [seasonLoading, setSeasonLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [watchedMap, setWatchedMap] = useState<Map<number, boolean>>(new Map());

  useEffect(() => {
    let cancelled = false;

    async function loadShow() {
      try {
        setLoading(true);
        setError(null);
        const showDetails = await getShowDetails(showId);
        if (cancelled) {
          return;
        }

        setDetails(showDetails);

        const firstSeason = showDetails.seasons.find((item) => item.seasonNumber > 0) ?? showDetails.seasons[0];
        if (firstSeason) {
          setSelectedSeason(firstSeason.seasonNumber);
        }
      } catch (loadError) {
        if (!cancelled) {
          setError(loadError instanceof Error ? loadError.message : 'Unable to load show details.');
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    loadShow();
    return () => {
      cancelled = true;
    };
  }, [showId]);

  useEffect(() => {
    if (selectedSeason === null) {
      return;
    }
    const seasonNumber = selectedSeason;
    let cancelled = false;

    async function loadSeason() {
      try {
        setSeasonLoading(true);
        const seasonDetails = await getSeasonDetails(showId, seasonNumber);
        const watchMap = await getSeasonEpisodeWatchMap(showId, seasonNumber, seasonDetails.episodes);
        if (!cancelled) {
          setSeason(seasonDetails);
          setWatchedMap(watchMap);
        }
      } catch (loadError) {
        if (!cancelled) {
          setError(loadError instanceof Error ? loadError.message : 'Unable to load season details.');
        }
      } finally {
        if (!cancelled) {
          setSeasonLoading(false);
        }
      }
    }

    loadSeason();
    return () => {
      cancelled = true;
    };
  }, [selectedSeason, showId]);

  const seasonButtons = useMemo(() => details?.seasons.filter((item) => item.episodeCount > 0) ?? [], [details]);

  if (loading) {
    return (
      <SafeAreaView style={styles.centered}>
        <ActivityIndicator size="large" color={colors.accent} />
      </SafeAreaView>
    );
  }

  if (error) {
    return (
      <SafeAreaView style={styles.centered}>
        <Text style={styles.errorText}>{error}</Text>
      </SafeAreaView>
    );
  }

  if (!details) {
    return (
      <SafeAreaView style={styles.centered}>
        <Text style={styles.errorText}>Show not found.</Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.hero}>
          <Text style={styles.title}>{details.name}</Text>
          <Text style={styles.meta}>
            Status: {details.status} • Seasons: {details.numberOfSeasons}
          </Text>
          {!!details.overview && <Text style={styles.overview}>{details.overview}</Text>}
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Seasons</Text>
          <View style={styles.seasonTabs}>
            {seasonButtons.map((item) => {
              const selected = item.seasonNumber === selectedSeason;
              return (
                <Pressable
                  key={item.id}
                  style={[styles.seasonTab, selected && styles.seasonTabSelected]}
                  onPress={() => setSelectedSeason(item.seasonNumber)}
                >
                  <Text style={[styles.seasonTabText, selected && styles.seasonTabTextSelected]}>
                    S{String(item.seasonNumber).padStart(2, '0')}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Episodes</Text>
          {seasonLoading && <ActivityIndicator size="small" color={colors.accent} />}
          {!seasonLoading &&
            season?.episodes.map((episode) => (
              <Pressable
                key={episode.id}
                style={styles.episodeRow}
                onPress={() => onOpenEpisode(episode.seasonNumber, episode.episodeNumber)}
              >
                <Text style={styles.episodeTitle}>
                  S{String(episode.seasonNumber).padStart(2, '0')}E
                  {String(episode.episodeNumber).padStart(2, '0')} {episode.name}
                </Text>
                <Text
                  style={[
                    styles.episodeHint,
                    watchedMap.get(episode.episodeNumber) ? styles.watchedHint : styles.unwatchedHint,
                  ]}
                >
                  {watchedMap.get(episode.episodeNumber) ? 'Watched' : 'To watch'}
                </Text>
              </Pressable>
            ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.background,
    padding: spacing.lg,
  },
  content: {
    padding: spacing.lg,
    gap: spacing.md,
  },
  hero: {
    backgroundColor: colors.surfaceMuted,
    borderRadius: radii.lg,
    padding: spacing.lg,
  },
  title: {
    color: colors.textPrimary,
    fontSize: 26,
    fontWeight: '800',
  },
  meta: {
    marginTop: spacing.xs,
    color: colors.textSecondary,
    fontWeight: '600',
  },
  overview: {
    marginTop: spacing.sm,
    color: colors.textSecondary,
    lineHeight: 20,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    ...shadows.card,
  },
  sectionTitle: {
    color: colors.textPrimary,
    fontWeight: '700',
    marginBottom: spacing.sm,
  },
  seasonTabs: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  seasonTab: {
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceMuted,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
  },
  seasonTabSelected: {
    backgroundColor: colors.accentSoft,
    borderColor: colors.accent,
  },
  seasonTabText: {
    color: colors.textSecondary,
    fontWeight: '600',
  },
  seasonTabTextSelected: {
    color: colors.accent,
  },
  episodeRow: {
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
  },
  episodeTitle: {
    flex: 1,
    color: colors.textPrimary,
    fontWeight: '600',
  },
  episodeHint: {
    fontWeight: '700',
  },
  watchedHint: {
    color: colors.success,
  },
  unwatchedHint: {
    color: colors.warning,
  },
  errorText: {
    color: '#A12F2F',
    textAlign: 'center',
  },
});
