import React, { useMemo, useState } from 'react';
import { Platform, Pressable, SafeAreaView, StyleSheet, Text, View } from 'react-native';

import ArchivedShowsScreen from '../features/archived/ArchivedShowsScreen';
import DashboardScreen from '../features/dashboard/DashboardScreen';
import EpisodeDetailsScreen from '../features/episode/EpisodeDetailsScreen';
import MyShowsScreen from '../features/my-shows/MyShowsScreen';
import SearchScreen from '../features/search/SearchScreen';
import ShowDetailsScreen from '../features/show/ShowDetailsScreen';
import ToSeeScreen from '../features/to-see/ToSeeScreen';
import { colors, radii, spacing } from '../theme/tokens';
import { AppRoute } from './routes';

const HOME_ROUTE: AppRoute = { name: 'dashboard' };
const ROOT_TABS: AppRoute[] = [
  { name: 'dashboard' },
  { name: 'myShows' },
  { name: 'toSee' },
  { name: 'archived' },
  { name: 'search' },
];

export default function AppNavigator() {
  const [stack, setStack] = useState<AppRoute[]>([HOME_ROUTE]);
  const currentRoute = stack[stack.length - 1];

  function push(route: AppRoute) {
    setStack((previous) => [...previous, route]);
  }

  function pop() {
    setStack((previous) => (previous.length > 1 ? previous.slice(0, -1) : previous));
  }

  function goHome() {
    setStack([HOME_ROUTE]);
  }

  function switchTab(tabName: 'dashboard' | 'myShows' | 'toSee' | 'archived' | 'search') {
    setStack([{ name: tabName }]);
  }

  const title = useMemo(() => {
    switch (currentRoute.name) {
      case 'dashboard':
        return 'Home';
      case 'myShows':
        return 'My Shows';
      case 'toSee':
        return 'To See';
      case 'archived':
        return 'Archived';
      case 'search':
        return 'Search';
      case 'show':
        return `Show #${currentRoute.showId}`;
      case 'episode':
        return `S${String(currentRoute.seasonNumber).padStart(2, '0')}E${String(
          currentRoute.episodeNumber
        ).padStart(2, '0')}`;
      default:
        return 'TVTime';
    }
  }, [currentRoute]);

  const onShowOpen = (showId: number) => push({ name: 'show', showId });
  const isRootRoute = ROOT_TABS.some((tab) => tab.name === currentRoute.name);

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.header}>
        <Pressable onPress={pop} disabled={stack.length === 1} style={styles.headerButton}>
          <Text style={[styles.headerButtonText, stack.length === 1 && styles.headerButtonTextDisabled]}>
            Back
          </Text>
        </Pressable>
        <Text style={styles.title}>{title}</Text>
        <Pressable onPress={goHome} style={styles.headerButton}>
          <Text style={styles.headerButtonText}>Home</Text>
        </Pressable>
      </View>

      <View style={styles.content}>
        {currentRoute.name === 'dashboard' && (
          <DashboardScreen onOpenShow={(showId) => push({ name: 'show', showId, fromToSee: true })} />
        )}
        {currentRoute.name === 'myShows' && <MyShowsScreen onOpenShow={onShowOpen} />}
        {currentRoute.name === 'toSee' && (
          <ToSeeScreen onOpenShow={(showId) => push({ name: 'show', showId, fromToSee: true })} />
        )}
        {currentRoute.name === 'archived' && (
          <ArchivedShowsScreen
            onOpenShow={(showId) => push({ name: 'show', showId, fromArchived: true })}
          />
        )}
        {currentRoute.name === 'search' && <SearchScreen onOpenShow={onShowOpen} />}
        {currentRoute.name === 'show' && (
          <ShowDetailsScreen
            showId={currentRoute.showId}
            initialTrackingStatus={currentRoute.fromArchived ? 'archived' : null}
            initialEpisodeTab={currentRoute.fromToSee ? 'unwatched' : 'season'}
            onUntracked={pop}
            onOpenEpisode={(seasonNumber, episodeNumber) =>
              push({
                name: 'episode',
                showId: currentRoute.showId,
                seasonNumber,
                episodeNumber,
              })
            }
          />
        )}
        {currentRoute.name === 'episode' && (
          <EpisodeDetailsScreen
            showId={currentRoute.showId}
            seasonNumber={currentRoute.seasonNumber}
            episodeNumber={currentRoute.episodeNumber}
            onProgressSaved={pop}
          />
        )}
      </View>

      {isRootRoute && (
        <View style={styles.tabBar}>
          <Pressable style={styles.tabButton} onPress={() => switchTab('dashboard')}>
            <Text
              style={[
                styles.tabLabel,
                currentRoute.name === 'dashboard' && styles.tabLabelSelected,
              ]}
            >
              Home
            </Text>
          </Pressable>
          <Pressable style={styles.tabButton} onPress={() => switchTab('myShows')}>
            <Text style={[styles.tabLabel, currentRoute.name === 'myShows' && styles.tabLabelSelected]}>
              My Shows
            </Text>
          </Pressable>
          <Pressable style={styles.tabButton} onPress={() => switchTab('toSee')}>
            <Text style={[styles.tabLabel, currentRoute.name === 'toSee' && styles.tabLabelSelected]}>
              To See
            </Text>
          </Pressable>
          <Pressable style={styles.tabButton} onPress={() => switchTab('archived')}>
            <Text style={[styles.tabLabel, currentRoute.name === 'archived' && styles.tabLabelSelected]}>
              Archived
            </Text>
          </Pressable>
          <Pressable style={styles.tabButton} onPress={() => switchTab('search')}>
            <Text style={[styles.tabLabel, currentRoute.name === 'search' && styles.tabLabelSelected]}>
              Search
            </Text>
          </Pressable>
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  header: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    backgroundColor: colors.surface,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: {
    color: colors.textPrimary,
    fontWeight: '700',
    fontSize: 16,
  },
  headerButton: {
    minWidth: 60,
  },
  headerButtonText: {
    color: colors.accent,
    fontWeight: '700',
  },
  headerButtonTextDisabled: {
    color: colors.textSecondary,
  },
  content: {
    flex: 1,
  },
  tabBar: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.surface,
    flexDirection: 'row',
    paddingTop: spacing.xs,
    paddingBottom: Platform.OS === 'android' ? spacing.lg : spacing.xs,
  },
  tabButton: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: spacing.xs,
    borderRadius: radii.sm,
  },
  tabLabel: {
    color: colors.textSecondary,
    fontWeight: '600',
  },
  tabLabelSelected: {
    color: colors.accent,
    fontWeight: '800',
  },
});
