import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { colors, radii, spacing } from '../../theme/tokens';

interface BadgeProps {
  label: string;
  tone?: 'accent' | 'success' | 'warning' | 'muted';
}

export default function Badge({ label, tone = 'accent' }: BadgeProps) {
  return (
    <View
      style={[
        styles.base,
        tone === 'accent' && styles.accent,
        tone === 'success' && styles.success,
        tone === 'warning' && styles.warning,
        tone === 'muted' && styles.muted,
      ]}
    >
      <Text
        style={[
          styles.label,
          tone === 'accent' && styles.accentLabel,
          tone === 'success' && styles.successLabel,
          tone === 'warning' && styles.warningLabel,
          tone === 'muted' && styles.mutedLabel,
        ]}
      >
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  base: {
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xxs,
    borderRadius: radii.pill,
    borderWidth: 1,
    alignSelf: 'flex-start',
  },
  accent: {
    backgroundColor: colors.accentSoft,
    borderColor: colors.accent,
  },
  success: {
    backgroundColor: '#15382D',
    borderColor: colors.success,
  },
  warning: {
    backgroundColor: '#4A3918',
    borderColor: colors.warning,
  },
  muted: {
    backgroundColor: colors.surfaceMuted,
    borderColor: colors.border,
  },
  label: {
    fontWeight: '700',
    fontSize: 12,
  },
  accentLabel: {
    color: colors.accent,
  },
  successLabel: {
    color: colors.success,
  },
  warningLabel: {
    color: colors.warning,
  },
  mutedLabel: {
    color: colors.textSecondary,
  },
});
