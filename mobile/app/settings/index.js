import React, { useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  ScrollView,
  Switch,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import AppHeader from '../../src/components/AppHeader';
import { StatusPill } from '../../src/components/ui';
import { useAppTheme } from '../../src/theme/ThemeProvider';
import { useNetwork } from '../../src/providers/NetworkProvider';
import { useAuth } from '../../src/providers/AuthProvider';
import { withAlpha } from '../../src/lib/color';

const APP_VERSION = 'v1.0.0';
const BUILD_HASH = 'a3f9c2';

export default function Settings() {
  const r = useRouter();
  const { colors: C, radius, isDark, mode, toggle } = useAppTheme();
  const { online } = useNetwork();
  const { user } = useAuth();
  const isPro = user?.role === 'pro';
  const insets = useSafeAreaInsets();

  // Placeholder: wire this to your queue count when available
  const pendingCount = 0;

  const themeValue = useMemo(() => {
    if (mode === 'system') return 'System · follows device';
    if (mode === 'dark') return 'Dark appearance';
    return 'Light appearance';
  }, [mode]);

  return (
    <View style={[styles.root, { backgroundColor: C.bg }]}>
      <AppHeader title="Settings" subtitle="Preferences" showBack />

      <ScrollView
        contentContainerStyle={[
          styles.scroll,
          { paddingBottom: insets.bottom + 48 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* ──────────────── APPEARANCE ──────────────── */}

        <SectionLabel C={C} text="APPEARANCE" />

        <SettingGroup C={C} radius={radius}>
          <SettingRow
            icon={mode === 'dark' ? 'moon' : 'sunny'}
            iconColor={C.primary}
            title="Theme"
            value={themeValue}
            accessibilityHint="Toggles between light and dark appearance"
            onPress={toggle}
            trailing={
              <Switch
                value={mode === 'dark'}
                onValueChange={toggle}
                trackColor={{
                  false: C.border,
                  true: withAlpha(C.primary, 0.55),
                }}
                thumbColor={mode === 'dark' ? C.primary : C.surface}
                ios_backgroundColor={C.border}
                accessibilityLabel="Theme"
                accessibilityRole="switch"
                accessibilityState={{ checked: mode === 'dark' }}
              />
            }
          />
        </SettingGroup>

        {/* ──────────────── SYNC ──────────────── */}

        <SectionLabel C={C} text="SYNC" />

        <SettingGroup C={C} radius={radius}>
          <SettingRow
            icon={online ? 'wifi' : 'cloud-offline'}
            iconColor={online ? C.success : C.warning}
            title="Connection"
            value={
              online
                ? 'Connected · syncing live'
                : 'Offline · actions will queue'
            }
            trailing={
              <StatusPill
                tone={online ? 'success' : 'warning'}
                label={online ? 'Online' : 'Offline'}
              />
            }
          />

          <RowDivider C={C} />

          <SettingRow
            icon="sync-outline"
            iconColor={C.info}
            title="Pending actions"
            value={
              pendingCount > 0
                ? `${pendingCount} waiting to sync`
                : 'Everything is up to date'
            }
            accessibilityHint="Opens the synchronization queue"
            onPress={() => r.push('/settings/queue')}
          />
        </SettingGroup>

        {/* ──────────────── ACCOUNT ──────────────── */}

        <SectionLabel C={C} text="ACCOUNT" />

        <SettingGroup C={C} radius={radius}>
          <SettingRow
            icon="person-outline"
            iconColor={C.primary}
            title="Profile"
            value="Name, contact, avatar"
            accessibilityHint="Opens your profile settings"
            onPress={() => r.push('/settings/profile')}
          />

          {isPro && (
            <>
              <RowDivider C={C} />
              <SettingRow
                icon="wallet-outline"
                iconColor={C.primary}
                title="Payments & payouts"
                value="Bank details and transaction history"
                accessibilityHint="Opens payment and payout settings"
                onPress={() => r.push('/settings/payments')}
              />
            </>
          )}

          <RowDivider C={C} />

          <SettingRow
            icon="lock-closed-outline"
            iconColor={C.primary}
            title="Security"
            value="Password, 2FA, sessions"
            accessibilityHint="Opens security settings"
            onPress={() => r.push('/settings/security')}
          />

          <RowDivider C={C} />

          <SettingRow
            icon="notifications-outline"
            iconColor={C.primary}
            title="Notifications"
            value="Push, email, SMS"
            accessibilityHint="Opens notification preferences"
            onPress={() => r.push('/settings/notifications')}
          />

          {isPro && (
            <>
              <RowDivider C={C} />

              <SettingRow
                icon="images-outline"
                iconColor={C.primary}
                title="My portfolio"
                value="Photos of your best work"
                accessibilityHint="Opens your work portfolio"
                onPress={() => r.push(`/portfolio/${user.id}`)}
              />
            </>
          )}
        </SettingGroup>

        {/* ──────────────── DANGER ZONE ──────────────── */}

        <SectionLabel C={C} text="DANGER ZONE" />

        <SettingGroup C={C} radius={radius}>
          <SettingRow
            icon="log-out-outline"
            iconColor={C.text}
            title="Sign out"
            value="End this session"
            accessibilityHint="Signs you out of the app"
            onPress={() => r.push('/settings/sign-out')}
          />

          <RowDivider C={C} />

          <SettingRow
            icon="trash-outline"
            iconColor={C.danger}
            title="Delete account"
            value="Permanently remove your data"
            accessibilityHint="Opens account deletion flow"
            onPress={() => r.push('/settings/delete-account')}
          />
        </SettingGroup>

        {/* ──────────────── FOOTER ──────────────── */}

        <View style={styles.footer}>
          <View
            style={[
              styles.footerMark,
              {
                backgroundColor: withAlpha(C.primary, isDark ? 0.12 : 0.06),
                borderRadius: radius.sm,
              },
            ]}
          >
            <Ionicons name="shield-checkmark-outline" size={13} color={C.primary} />
          </View>

          <Text style={[styles.footerText, { color: C.faint }]}>HAUS</Text>
          <View style={[styles.footerDot, { backgroundColor: C.faint }]} />
          <Text style={[styles.footerVersion, { color: C.faint }]}>
            {APP_VERSION}
          </Text>
          <View style={[styles.footerDot, { backgroundColor: C.faint }]} />
          <Text style={[styles.footerVersion, { color: C.faint }]}>
            {BUILD_HASH}
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}

/* ─────────────────────────────────────────────
   Section label
───────────────────────────────────────────── */

function SectionLabel({ text, C }) {
  return (
    <Text
      style={[styles.sectionLabel, { color: C.muted }]}
      accessibilityRole="header"
    >
      {text}
    </Text>
  );
}

/* ─────────────────────────────────────────────
   Group container
───────────────────────────────────────────── */

function SettingGroup({ children, C, radius }) {
  return (
    <View
      style={[
        styles.group,
        {
          backgroundColor: C.surface,
          borderColor: C.border,
          borderRadius: radius.xl,
        },
      ]}
    >
      {children}
    </View>
  );
}

/* ─────────────────────────────────────────────
   Divider
───────────────────────────────────────────── */

function RowDivider({ C }) {
  return (
    <View
      style={[
        styles.rowDivider,
        { backgroundColor: C.border, marginLeft: 58 },
      ]}
    />
  );
}

/* ─────────────────────────────────────────────
   Setting row
───────────────────────────────────────────── */

function SettingRow({
  icon,
  iconColor,
  title,
  value,
  onPress,
  trailing,
  accessibilityHint,
}) {
  const { colors: C, radius, isDark } = useAppTheme();

  // Icon background is uniformly tinted with the row's icon color
  const iconBg = withAlpha(iconColor || C.primary, isDark ? 0.16 : 0.10);

  const content = ({ pressed } = {}) => (
    <View
      style={[
        styles.row,
        pressed && onPress
          ? {
              backgroundColor: withAlpha(
                C.primary,
                isDark ? 0.08 : 0.04,
              ),
            }
          : null,
      ]}
    >
      {/* Icon */}
      <View
        style={[
          styles.rowIcon,
          { backgroundColor: iconBg, borderRadius: radius.md },
        ]}
      >
        <Ionicons name={icon} size={17} color={iconColor || C.primary} />
      </View>

      {/* Content */}
      <View style={styles.rowContent}>
        <Text
          style={[styles.rowTitle, { color: C.text }]}
          numberOfLines={1}
        >
          {title}
        </Text>
        {!!value && (
          <Text
            style={[styles.rowValue, { color: C.muted }]}
            numberOfLines={1}
          >
            {value}
          </Text>
        )}
      </View>

      {/* Trailing */}
      {trailing ??
        (onPress && (
          <View style={styles.chevronContainer}>
            <Ionicons name="chevron-forward" size={16} color={C.muted} />
          </View>
        ))}
    </View>
  );

  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={value ? `${title}, ${value}` : title}
        accessibilityHint={accessibilityHint}
        android_ripple={{ color: withAlpha(C.primary, 0.12) }}
      >
        {({ pressed }) => content({ pressed })}
      </Pressable>
    );
  }

  return content();
}

/* ─────────────────────────────────────────────
   Styles
───────────────────────────────────────────── */

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { paddingHorizontal: 20, paddingTop: 14 },

  /* Section header */
  sectionLabel: {
    marginLeft: 3,
    marginTop: 26,
    marginBottom: 8,
    fontSize: 10,
    lineHeight: 14,
    fontWeight: '800',
    letterSpacing: 1.5,
  },

  /* Group container */
  group: {
    borderWidth: StyleSheet.hairlineWidth,
    shadowColor: '#000',
    shadowOpacity: 0.045,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 5 },
    elevation: 2,
    overflow: 'hidden',
  },

  /* Row */
  row: {
    minHeight: 68,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 12,
  },
  rowIcon: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  rowContent: {
    flex: 1,
    minWidth: 0,
    justifyContent: 'center',
  },
  rowTitle: {
    fontSize: 13.5,
    lineHeight: 18,
    fontWeight: '700',
    letterSpacing: -0.1,
  },
  rowValue: {
    marginTop: 2,
    fontSize: 11.5,
    lineHeight: 16,
    fontWeight: '500',
  },
  rowDivider: {
    height: StyleSheet.hairlineWidth,
  },

  /* Trailing chevron */
  chevronContainer: {
    width: 24,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },

  /* Footer */
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 34,
    gap: 7,
  },
  footerMark: {
    width: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  footerText: {
    fontSize: 9.5,
    lineHeight: 13,
    fontWeight: '800',
    letterSpacing: 1.3,
  },
  footerDot: {
    width: 3,
    height: 3,
    borderRadius: 2,
    opacity: 0.5,
  },
  footerVersion: {
    fontSize: 9.5,
    lineHeight: 13,
    fontWeight: '600',
    letterSpacing: 0.2,
  },
});