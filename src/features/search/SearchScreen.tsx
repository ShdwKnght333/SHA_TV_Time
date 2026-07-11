import React, { useState } from 'react';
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

import { searchShows, TmdbShowSearchResult } from '../../lib/providers/tmdb';
import { colors, radii, shadows, spacing } from '../../theme/tokens';

interface SearchScreenProps {
  onOpenShow: (showId: number) => void;
}

export default function SearchScreen({ onOpenShow }: SearchScreenProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<TmdbShowSearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSearch() {
    const q = query.trim();
    if (!q) {
      setResults([]);
      setError(null);
      return;
    }

    try {
      setLoading(true);
      setError(null);
      const shows = await searchShows(q);
      setResults(shows);
    } catch (searchError) {
      setError(searchError instanceof Error ? searchError.message : 'Search failed.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.searchRow}>
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search TV shows on TMDB"
            placeholderTextColor={colors.textSecondary}
            style={styles.searchInput}
            onSubmitEditing={handleSearch}
            autoCapitalize="none"
            autoCorrect={false}
          />
          <Pressable style={styles.searchButton} onPress={handleSearch}>
            <Text style={styles.searchButtonText}>Go</Text>
          </Pressable>
        </View>

        {loading && <ActivityIndicator size="small" color={colors.accent} />}
        {!!error && <Text style={styles.errorText}>{error}</Text>}

        {results.map((show) => (
          <Pressable key={show.id} style={styles.resultCard} onPress={() => onOpenShow(show.id)}>
            <Text style={styles.resultTitle}>{show.name}</Text>
            <Text style={styles.resultMeta}>First air date: {show.firstAirDate ?? 'Unknown'}</Text>
            {!!show.overview && (
              <Text style={styles.resultOverview} numberOfLines={2}>
                {show.overview}
              </Text>
            )}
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
  searchRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  searchInput: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    color: colors.textPrimary,
  },
  searchButton: {
    borderRadius: radii.md,
    backgroundColor: colors.accent,
    paddingHorizontal: spacing.md,
    justifyContent: 'center',
  },
  searchButtonText: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  resultCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    ...shadows.card,
  },
  resultTitle: {
    color: colors.textPrimary,
    fontWeight: '700',
    fontSize: 16,
  },
  resultMeta: {
    color: colors.textSecondary,
    marginTop: spacing.xs,
  },
  resultOverview: {
    color: colors.textSecondary,
    marginTop: spacing.sm,
    lineHeight: 20,
  },
  errorText: {
    color: '#A12F2F',
  },
});
