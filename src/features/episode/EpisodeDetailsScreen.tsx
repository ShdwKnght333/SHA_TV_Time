import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { getEpisodeDetails, TmdbEpisodeDetails } from '../../lib/providers/tmdb';
import {
  ensureEpisodeId,
  getEpisodeProgress,
  saveEpisodeProgress,
} from '../../lib/repositories/episodeProgress';
import { colors, radii, shadows, spacing } from '../../theme/tokens';

interface EpisodeDetailsScreenProps {
  showId: number;
  seasonNumber: number;
  episodeNumber: number;
  onProgressSaved?: () => void;
}

export default function EpisodeDetailsScreen({
  showId,
  seasonNumber,
  episodeNumber,
  onProgressSaved,
}: EpisodeDetailsScreenProps) {
  const [episode, setEpisode] = useState<TmdbEpisodeDetails | null>(null);
  const [episodeId, setEpisodeId] = useState<number | null>(null);
  const [dbShowId, setDbShowId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [watched, setWatched] = useState(false);
  const [ratingInput, setRatingInput] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function loadEpisode() {
      try {
        setLoading(true);
        setError(null);
        const details = await getEpisodeDetails(showId, seasonNumber, episodeNumber);
        const { episodeId: ensuredEpisodeId, dbShowId: ensuredDbShowId } = await ensureEpisodeId({
          showTmdbId: showId,
          seasonNumber,
          episodeNumber,
          episode: details,
        });
        const progress = await getEpisodeProgress(ensuredEpisodeId);
        if (!cancelled) {
          setEpisode(details);
          setEpisodeId(ensuredEpisodeId);
          setDbShowId(ensuredDbShowId);
          setWatched(progress?.watched ?? false);
          setRatingInput(progress?.rating === null || progress?.rating === undefined ? '' : String(progress.rating));
        }
      } catch (loadError) {
        if (!cancelled) {
          setError(loadError instanceof Error ? loadError.message : 'Unable to load episode details.');
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    loadEpisode();
    return () => {
      cancelled = true;
    };
  }, [showId, seasonNumber, episodeNumber]);

  function parseRating(): number | null {
    const trimmed = ratingInput.trim();
    const parsedRating = trimmed === '' ? null : Number(trimmed);
    if (parsedRating !== null && (!Number.isInteger(parsedRating) || parsedRating < 0 || parsedRating > 10)) {
      throw new Error('Rating must be an integer between 0 and 10.');
    }
    return parsedRating;
  }

  async function persistProgress(nextWatched: boolean, shouldGoBack: boolean): Promise<void> {
    if (!episodeId || !dbShowId) {
      setError('Episode persistence setup is not ready yet.');
      return;
    }

    try {
      setSaving(true);
      setError(null);
      const parsedRating = parseRating();
      await saveEpisodeProgress(episodeId, dbShowId, nextWatched, parsedRating, {
        showTmdbId: showId,
        seasonNumber,
        episodeNumber,
      });
      setSaveMessage('Progress saved.');
      if (shouldGoBack) {
        onProgressSaved?.();
      }
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Failed to save progress.');
    } finally {
      setSaving(false);
    }
  }

  async function handleSave() {
    await persistProgress(watched, false);
  }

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

  if (!episode) {
    return (
      <SafeAreaView style={styles.centered}>
        <Text style={styles.errorText}>Episode not found.</Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.card}>
          <Text style={styles.title}>
            S{String(episode.seasonNumber).padStart(2, '0')}E
            {String(episode.episodeNumber).padStart(2, '0')} {episode.name}
          </Text>
          <Text style={styles.meta}>
            Air date: {episode.airDate ?? 'Unknown'} • Runtime: {episode.runtime ?? 'N/A'} min
          </Text>
          {!!episode.overview && <Text style={styles.overview}>{episode.overview}</Text>}
          <Text style={styles.meta}>TMDB vote average: {episode.voteAverage?.toFixed(1) ?? 'N/A'}</Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Your Progress</Text>
          <Pressable
            style={[styles.toggleButton, watched && styles.toggleButtonActive]}
            onPress={async () => {
              setSaveMessage(null);
              const nextWatched = !watched;
              setWatched(nextWatched);
              // If user marks watched and already has a rating entered, auto-save and return.
              if (nextWatched && ratingInput.trim().length > 0) {
                await persistProgress(nextWatched, true);
              }
            }}
          >
            <Text style={[styles.toggleButtonText, watched && styles.toggleButtonTextActive]}>
              {watched ? 'Watched' : 'Mark as watched'}
            </Text>
          </Pressable>

          <Text style={styles.ratingLabel}>Rating (0-10)</Text>
          <TextInput
            value={ratingInput}
            onChangeText={(value) => {
              setSaveMessage(null);
              setRatingInput(value);
            }}
            placeholder="Optional"
            placeholderTextColor={colors.textSecondary}
            keyboardType="number-pad"
            style={styles.ratingInput}
            maxLength={2}
          />

          <Pressable style={styles.saveButton} onPress={handleSave} disabled={saving}>
            <Text style={styles.saveButtonText}>{saving ? 'Saving...' : 'Save progress'}</Text>
          </Pressable>
          {!!saveMessage && <Text style={styles.successText}>{saveMessage}</Text>}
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
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    ...shadows.card,
  },
  title: {
    color: colors.textPrimary,
    fontWeight: '800',
    fontSize: 22,
  },
  meta: {
    color: colors.textSecondary,
    marginTop: spacing.sm,
  },
  overview: {
    color: colors.textSecondary,
    marginTop: spacing.md,
    lineHeight: 20,
  },
  sectionTitle: {
    color: colors.textPrimary,
    fontWeight: '700',
    marginBottom: spacing.sm,
  },
  body: {
    color: colors.textSecondary,
    lineHeight: 20,
  },
  toggleButton: {
    alignSelf: 'flex-start',
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceMuted,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  toggleButtonActive: {
    borderColor: colors.success,
    backgroundColor: '#DDF5EA',
  },
  toggleButtonText: {
    color: colors.textSecondary,
    fontWeight: '700',
  },
  toggleButtonTextActive: {
    color: colors.success,
  },
  ratingLabel: {
    color: colors.textPrimary,
    fontWeight: '600',
    marginTop: spacing.md,
    marginBottom: spacing.xs,
  },
  ratingInput: {
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    color: colors.textPrimary,
    width: 120,
  },
  saveButton: {
    marginTop: spacing.md,
    borderRadius: radii.md,
    backgroundColor: colors.accent,
    paddingVertical: spacing.sm,
    alignItems: 'center',
  },
  saveButtonText: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  successText: {
    marginTop: spacing.sm,
    color: colors.success,
    fontWeight: '600',
  },
  errorText: {
    color: '#A12F2F',
    textAlign: 'center',
  },
});
