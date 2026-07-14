import React from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';

import { colors, radii, shadows, spacing } from '../../theme/tokens';

interface CardProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  variant?: 'default' | 'muted' | 'elevated';
  padded?: boolean;
}

export default function Card({ children, style, variant = 'default', padded = true }: CardProps) {
  return (
    <View
      style={[
        styles.base,
        padded && styles.padded,
        variant === 'muted' && styles.muted,
        variant === 'elevated' && styles.elevated,
        style,
      ]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  base: {
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.card,
  },
  padded: {
    padding: spacing.md,
  },
  muted: {
    backgroundColor: colors.surfaceMuted,
  },
  elevated: {
    backgroundColor: colors.surfaceElevated,
    borderColor: colors.borderStrong,
    ...shadows.elevated,
  },
});
