import React from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { useRouter, useSegments } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppTheme } from '../theme/ThemeProvider';
import { useAuth } from '../providers/AuthProvider';

export default function AppHeader({
  title,
  subtitle,
  action,              // React node rendered before the overflow button
  right,               // Backwards-compatible alias used by older screens
  showBack,
  onBackPress,
  showOverflow = true,
  onOverflowPress,
}) {
  const { colors: C, radius } = useAppTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { user } = useAuth();
  const segments = useSegments();
  const isTabRootScreen = segments.some((segment) => segment === '(tabs-client)' || segment === '(tabs-pro)') && segments.length <= 2;
  const shouldShowBack = showBack ?? (router.canGoBack() && !isTabRootScreen);

  const goBack = () => {
    if (onBackPress) return onBackPress();
    if (router.canGoBack()) router.back();
    else router.replace(String(user?.role || '').toLowerCase() === 'pro' ? '/(tabs-pro)' : '/(tabs-client)');
  };

  const openOverflow = () => {
    if (onOverflowPress) return onOverflowPress();
    router.push('/settings');
  };

  return (
    <View
      style={[
        styles.wrap,
        {
          paddingTop: insets.top + 10,
          backgroundColor: C.bg,
          borderBottomColor: C.border,
        },
      ]}
    >
      <View style={styles.row}>
        {shouldShowBack && (
          <Pressable
            onPress={goBack}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel="Go back"
            style={({ pressed }) => [
              styles.iconBtn,
              {
                borderColor: C.border,
                backgroundColor: C.surface,
                borderRadius: radius.md,
                opacity: pressed ? 0.7 : 1,
                transform: [{ scale: pressed ? 0.96 : 1 }],
              },
            ]}
          >
            <Ionicons name="chevron-back" size={18} color={C.text} />
          </Pressable>
        )}

        <View style={{ flex: 1, gap: 3 }}>
          <Text
            style={[styles.title, { color: C.text }]}
            numberOfLines={1}
            accessibilityRole="header"
          >
            {title}
          </Text>
          {!!subtitle && (
            <Text
              style={[styles.subtitle, { color: C.muted }]}
              numberOfLines={1}
            >
              {String(subtitle).toUpperCase()}
            </Text>
          )}
        </View>

        <View style={styles.actions}>
          {action ?? right}
          {showOverflow && (
            <Pressable
              onPress={openOverflow}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel="More options"
              style={({ pressed }) => [
                styles.iconBtn,
                {
                  borderColor: C.border,
                  backgroundColor: C.surface,
                  borderRadius: radius.md,
                  opacity: pressed ? 0.7 : 1,
                  transform: [{ scale: pressed ? 0.96 : 1 }],
                },
              ]}
            >
              <Ionicons name="ellipsis-horizontal" size={16} color={C.text} />
            </Pressable>
          )}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    paddingBottom: 14,
    paddingHorizontal: 20,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  title: {
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: -0.5,
    lineHeight: 24,
  },
  subtitle: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.4,
    lineHeight: 12,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  iconBtn: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
  },
});