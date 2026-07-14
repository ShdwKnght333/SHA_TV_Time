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
  TmdbEpisodeSummary,
  TmdbSeasonDetails,
  TmdbShowDetails,
} from '../../lib/providers/tmdb';
import {
  getSeasonEpisodeWatchMap,
  getTrackingStatusForTmdbShow,
  trackShowByTmdbId,
  setTrackingStatus,
  untrackShowByTmdbId,
  invalidateTrackedShowsCache,
} from '../../lib/repositories/shows';
import { ensureShowIdForTmdb, markEpisodeWatchedBySummary } from '../../lib/repositories/episodeProgress';
import { colors, radii, shadows, spacing } from '../../theme/tokens';

interface ShowDetailsScreenProps {
  showId: number;
  initialTrackingStatus?: 'watching' | 'archived' | 'paused' | null;
  initialEpisodeTab?: 'season' | 'unwatched';
  onOpenEpisode: (seasonNumber: number, episodeNumber: number) => void;
  onUntracked?: () => void;
}

function isEpisodeReleased(airDate?: string): boolean {
  if (!airDate) {
    return true;
  }
  return airDate <= new Date().toISOString().slice(0, 10);
}

export default function ShowDetailsScreen({
  showId,
  initialTrackingStatus = null,
  initialEpisodeTab = 'season',
  onOpenEpisode,
  onUntracked,
}: ShowDetailsScreenProps) {
  const [details, setDetails] = useState<TmdbShowDetails | null>(null);
  const [season, setSeason] = useState<TmdbSeasonDetails | null>(null);
  const [selectedSeason, setSelectedSeason] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [seasonLoading, setSeasonLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [watchedMap, setWatchedMap] = useState<Map<number, boolean>>(new Map());
  const [archiving, setArchiving] = useState(false);
  const [archiveMessage, setArchiveMessage] = useState<string | null>(null);
  const [trackingStatus, setTrackingStatusState] = useState<'watching' | 'archived' | 'paused' | null>(
    initialTrackingStatus
  );
  const [episodeTab, setEpisodeTab] = useState<'season' | 'unwatched'>(initialEpisodeTab);
  const [unwatchedEpisodes, setUnwatchedEpisodes] = useState<TmdbEpisodeSummary[]>([]);
  const [unwatchedLoading, setUnwatchedLoading] = useState(false);
  const [untracking, setUntracking] = useState(false);
  const [tracking, setTracking] = useState(false);
  const [markingEpisodeKey, setMarkingEpisodeKey] = useState<string | null>(null);
  const [recentlyWatchedKeys, setRecentlyWatchedKeys] = useState<Set<string>>(new Set());

  useEffect(() => {
    let cancelled = false;

    async function loadShow() {
      try {
        setLoading(true);
        setError(null);
        const showDetails = await getShowDetails(showId);
        const showTrackingStatus = await getTrackingStatusForTmdbShow(showId, showDetails.name);
        if (cancelled) {
          return;
        }

        setDetails(showDetails);
        setTrackingStatusState((prev) => showTrackingStatus ?? prev);

        const firstSeason = showDetails.seasons.find((item) => item.seasonNumber > 0);
        if (firstSeason) {
          setSelectedSeason(firstSeason.seasonNumber);
        }
      } catch (loadError) {
        console.error('[ShowDetails] loadShow failed', {
          showId,
          error: loadError instanceof Error ? loadError.message : String(loadError),
        });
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
    if (episodeTab !== 'season' || selectedSeason === null) {
      return;
    }
    const seasonNumber = selectedSeason;
    let cancelled = false;

    async function loadSeason() {
      try {
        setSeasonLoading(true);
        const seasonDetails = await getSeasonDetails(showId, seasonNumber);
        const watchMap = await getSeasonEpisodeWatchMap(showId, seasonNumber, seasonDetails.episodes, details?.name);
        if (!cancelled) {
          setSeason(seasonDetails);
          setWatchedMap(watchMap);
        }
      } catch (loadError) {
        console.error('[ShowDetails] loadSeason failed', {
          showId,
          seasonNumber,
          error: loadError instanceof Error ? loadError.message : String(loadError),
        });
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
  }, [episodeTab, selectedSeason, showId]);

  useEffect(() => {
    if (!details || episodeTab !== 'unwatched') {
      return;
    }
    const showDetails = details;

    let cancelled = false;

    async function loadUnwatchedEpisodes() {
      try {
        setUnwatchedLoading(true);
        const allUnwatched: TmdbEpisodeSummary[] = [];
        const regularSeasons = showDetails.seasons.filter(
          (item) => item.seasonNumber > 0 && item.episodeCount > 0
        );
        const latestSeason = regularSeasons.reduce<number | null>(
          (max, season) => (max === null || season.seasonNumber > max ? season.seasonNumber : max),
          null
        );

        if (latestSeason === null) {
          if (!cancelled) {
            setUnwatchedEpisodes([]);
          }
          return;
        }

        // Fast path for To See / Dashboard flow: only fetch latest season first.
        const seasonDetails = await getSeasonDetails(showId, latestSeason);
        const watchMap = await getSeasonEpisodeWatchMap(
          showId,
          latestSeason,
          seasonDetails.episodes,
          showDetails.name
        );

        for (const episode of seasonDetails.episodes) {
          if (!isEpisodeReleased(episode.airDate)) {
            continue;
          }
          if (!watchMap.get(episode.episodeNumber)) {
            allUnwatched.push(episode);
          }
        }

        allUnwatched.sort((a, b) => {
          const aDate = a.airDate ?? '9999-12-31';
          const bDate = b.airDate ?? '9999-12-31';
          if (aDate !== bDate) {
            return aDate < bDate ? -1 : 1;
          }
          if (a.seasonNumber !== b.seasonNumber) {
            return a.seasonNumber - b.seasonNumber;
          }
          return a.episodeNumber - b.episodeNumber;
        });

        if (!cancelled) {
          setUnwatchedEpisodes(allUnwatched);
        }
      } catch (loadError) {
        console.error('[ShowDetails] loadUnwatchedEpisodes failed', {
          showId,
          error: loadError instanceof Error ? loadError.message : String(loadError),
        });
        if (!cancelled) {
          setError(loadError instanceof Error ? loadError.message : 'Unable to load unwatched episodes.');
        }
      } finally {
        if (!cancelled) {
          setUnwatchedLoading(false);
        }
      }
    }

    loadUnwatchedEpisodes();
    return () => {
      cancelled = true;
    };
  }, [details, episodeTab, showId]);

  const seasonButtons = useMemo(
    () => details?.seasons.filter((item) => item.seasonNumber > 0 && item.episodeCount > 0) ?? [],
    [details]
  );

  async function handleArchive() {
    try {
      setArchiving(true);
      setArchiveMessage(null);
      const dbShowId = await ensureShowIdForTmdb(showId, details?.name);
      await setTrackingStatus(dbShowId, 'archived');
      await invalidateTrackedShowsCache();
      setTrackingStatusState('archived');
      setArchiveMessage('Show archived. It will no longer appear in To See.');
    } catch (e) {
      setArchiveMessage(e instanceof Error ? e.message : 'Failed to archive show.');
    } finally {
      setArchiving(false);
    }
  }

  async function handleUnarchive() {
    try {
      setArchiving(true);
      setArchiveMessage(null);
      const dbShowId = await ensureShowIdForTmdb(showId, details?.name);
      await setTrackingStatus(dbShowId, 'watching');
      await invalidateTrackedShowsCache();
      setTrackingStatusState('watching');
      setArchiveMessage('Show restored to watching.');
    } catch (e) {
      setArchiveMessage(e instanceof Error ? e.message : 'Failed to restore show.');
    } finally {
      setArchiving(false);
    }
  }

  async function handleUntrack() {
    try {
      setUntracking(true);
      setArchiveMessage(null);
      const removed = await untrackShowByTmdbId(showId);
      if (!removed) {
        setArchiveMessage('This show is not currently tracked.');
        return;
      }
      await invalidateTrackedShowsCache();
      onUntracked?.();
    } catch (e) {
      setArchiveMessage(e instanceof Error ? e.message : 'Failed to untrack show.');
    } finally {
      setUntracking(false);
    }
  }

  async function handleTrack() {
    try {
      setTracking(true);
      setArchiveMessage(null);
      await trackShowByTmdbId(showId, details?.name);
      setTrackingStatusState('watching');
      setArchiveMessage('Show added to your tracked list.');
    } catch (e) {
      setArchiveMessage(e instanceof Error ? e.message : 'Failed to track show.');
    } finally {
      setTracking(false);
    }
  }

  async function handleQuickMarkWatched(episode: TmdbEpisodeSummary) {
    const key = `${episode.seasonNumber}-${episode.episodeNumber}`;
    try {
      setMarkingEpisodeKey(key);
      setError(null);
      await markEpisodeWatchedBySummary({
        showTmdbId: showId,
        showName: details?.name,
        episode,
      });

      setUnwatchedEpisodes((prev) =>
        prev.filter(
          (item) =>
            !(
              item.seasonNumber === episode.seasonNumber &&
              item.episodeNumber === episode.episodeNumber
            )
        )
      );
      setWatchedMap((prev) => {
        const next = new Map(prev);
        if (selectedSeason === episode.seasonNumber) {
          next.set(episode.episodeNumber, true);
        }
        return next;
      });
      setRecentlyWatchedKeys((prev) => {
        const next = new Set(prev);
        next.add(key);
        return next;
      });
      // Keep it visible briefly so the user sees the yellow->green transition.
      setTimeout(() => {
        setUnwatchedEpisodes((prev) =>
          prev.filter(
            (item) =>
              !(
                item.seasonNumber === episode.seasonNumber &&
                item.episodeNumber === episode.episodeNumber
              )
          )
        );
        setRecentlyWatchedKeys((prev) => {
          const next = new Set(prev);
          next.delete(key);
          return next;
        });
      }, 450);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to mark episode as watched.');
    } finally {
      setMarkingEpisodeKey(null);
    }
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
          <View style={styles.archiveRow}>
            {trackingStatus === null ? (
              <Pressable
                style={[styles.trackButton, tracking && styles.archiveButtonDisabled]}
                onPress={handleTrack}
                disabled={tracking}
              >
                <Text style={styles.trackButtonText}>{tracking ? 'Tracking...' : 'Track show'}</Text>
              </Pressable>
            ) : (
              <>
                {trackingStatus === 'archived' ? (
                  <Pressable
                    style={[styles.unarchiveButton, archiving && styles.archiveButtonDisabled]}
                    onPress={handleUnarchive}
                    disabled={archiving}
                  >
                    <Text style={styles.unarchiveButtonText}>
                      {archiving ? 'Restoring...' : 'Unarchive show'}
                    </Text>
                  </Pressable>
                ) : (
                  <Pressable
                    style={[styles.archiveButton, archiving && styles.archiveButtonDisabled]}
                    onPress={handleArchive}
                    disabled={archiving}
                  >
                    <Text style={styles.archiveButtonText}>
                      {archiving ? 'Archiving...' : 'Archive show'}
                    </Text>
                  </Pressable>
                )}
                <Pressable
                  style={[styles.untrackButton, untracking && styles.archiveButtonDisabled]}
                  onPress={handleUntrack}
                  disabled={untracking}
                >
                  <Text style={styles.untrackButtonText}>
                    {untracking ? 'Untracking...' : 'Untrack show'}
                  </Text>
                </Pressable>
              </>
            )}
          </View>
          {!!archiveMessage && (
            <Text style={styles.archiveMessage}>{archiveMessage}</Text>
          )}
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Episodes View</Text>
          <View style={styles.modeTabs}>
            <Pressable
              style={[styles.modeTab, episodeTab === 'unwatched' && styles.modeTabSelected]}
              onPress={() => setEpisodeTab('unwatched')}
            >
              <Text style={[styles.modeTabText, episodeTab === 'unwatched' && styles.modeTabTextSelected]}>
                Unwatched
              </Text>
            </Pressable>
            <Pressable
              style={[styles.modeTab, episodeTab === 'season' && styles.modeTabSelected]}
              onPress={() => setEpisodeTab('season')}
            >
              <Text style={[styles.modeTabText, episodeTab === 'season' && styles.modeTabTextSelected]}>
                By Season
              </Text>
            </Pressable>
          </View>

          {episodeTab === 'season' && (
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
          )}
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>
            {episodeTab === 'unwatched' ? 'Unwatched Episodes' : 'Episodes'}
          </Text>
          {episodeTab === 'season' && seasonLoading && <ActivityIndicator size="small" color={colors.accent} />}
          {episodeTab === 'unwatched' && unwatchedLoading && (
            <ActivityIndicator size="small" color={colors.accent} />
          )}

          {episodeTab === 'season' &&
            !seasonLoading &&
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

          {episodeTab === 'unwatched' && !unwatchedLoading && unwatchedEpisodes.length === 0 && (
            <Text style={styles.emptyHint}>No released unwatched episodes.</Text>
          )}

          {episodeTab === 'unwatched' &&
            !unwatchedLoading &&
            unwatchedEpisodes.map((episode) => {
              const key = `${episode.seasonNumber}-${episode.episodeNumber}`;
              const saving = markingEpisodeKey === key;
              const watchedNow = recentlyWatchedKeys.has(key);
              return (
                <View
                  key={key}
                  style={styles.episodeRow}
                >
                  <Pressable
                    style={styles.unwatchedOpenArea}
                    onPress={() => onOpenEpisode(episode.seasonNumber, episode.episodeNumber)}
                  >
                    <Text style={styles.episodeTitle}>
                      S{String(episode.seasonNumber).padStart(2, '0')}E
                      {String(episode.episodeNumber).padStart(2, '0')} {episode.name}
                    </Text>
                    <Text style={styles.episodeDate}>
                      Air date: {episode.airDate ?? 'Unknown'}
                    </Text>
                  </Pressable>
                  <View style={styles.unwatchedActions}>
                    <Pressable
                      style={[
                        styles.tickButton,
                        watchedNow ? styles.tickButtonWatched : styles.tickButtonUnwatched,
                        saving && styles.archiveButtonDisabled,
                      ]}
                      onPress={() => handleQuickMarkWatched(episode)}
                      disabled={saving || watchedNow}
                    >
                      <Text style={styles.tickButtonText}>{saving ? '…' : '✓'}</Text>
                    </Pressable>
                    <Text style={[styles.episodeHint, watchedNow ? styles.watchedHint : styles.unwatchedHint]}>
                      {watchedNow ? 'Watched' : 'To watch'}
                    </Text>
                  </View>
                </View>
              );
            })}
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
  modeTabs: {
    flexDirection: 'row',
    gap: spacing.xs,
    marginBottom: spacing.sm,
  },
  modeTab: {
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceMuted,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
  },
  modeTabSelected: {
    borderColor: colors.accent,
    backgroundColor: colors.accentSoft,
  },
  modeTabText: {
    color: colors.textSecondary,
    fontWeight: '600',
  },
  modeTabTextSelected: {
    color: colors.accent,
    fontWeight: '700',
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
  episodeMetaBlock: {
    flex: 1,
    marginRight: spacing.sm,
  },
  unwatchedOpenArea: {
    flex: 1,
    marginRight: spacing.sm,
  },
  unwatchedActions: {
    alignItems: 'flex-end',
    gap: spacing.xxs,
  },
  tickButton: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  tickButtonUnwatched: {
    borderColor: colors.warning,
    backgroundColor: '#5B4A16',
  },
  tickButtonWatched: {
    borderColor: colors.success,
    backgroundColor: colors.success,
  },
  tickButtonText: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 15,
    lineHeight: 16,
  },
  episodeDate: {
    color: colors.textSecondary,
    marginTop: spacing.xxs,
    fontSize: 12,
  },
  emptyHint: {
    color: colors.textSecondary,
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
  archiveRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.md,
    flexWrap: 'wrap',
  },
  archiveButton: {
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.warning,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
  unarchiveButton: {
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.accent,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
  untrackButton: {
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: '#D13F3F',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
  trackButton: {
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.success,
    backgroundColor: colors.success,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
  archiveButtonDisabled: {
    opacity: 0.5,
  },
  archiveButtonText: {
    color: colors.warning,
    fontWeight: '700',
    fontSize: 13,
  },
  unarchiveButtonText: {
    color: colors.accent,
    fontWeight: '700',
    fontSize: 13,
  },
  untrackButtonText: {
    color: '#D13F3F',
    fontWeight: '700',
    fontSize: 13,
  },
  trackButtonText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 13,
  },
  archiveMessage: {
    color: colors.textSecondary,
    marginTop: spacing.sm,
    fontSize: 13,
  },
});
