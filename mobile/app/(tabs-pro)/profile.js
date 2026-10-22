// import React, { useMemo, useState, useCallback } from 'react';
// import {
//   View,
//   Text,
//   StyleSheet,
//   Pressable,
//   Alert,
//   ActivityIndicator,
// } from 'react-native';
// import { useRouter } from 'expo-router';
// import { Ionicons } from '@expo/vector-icons';
// import { Screen, Card, TextLabel, Badge } from '../../src/components/ui';
// import AppHeader from '../../src/components/AppHeader';
// import { useAuth } from '../../src/providers/AuthProvider';
// import { useAppTheme } from '../../src/theme/ThemeProvider';
// 
// const MENU = [
//   { icon: 'person-outline', label: 'Personal details', route: '/settings/profile' },
//   { icon: 'shield-checkmark-outline', label: 'Verification', route: '/(onboarding)/verify/id-upload' },
//   { icon: 'card-outline', label: 'Payment methods', route: '/settings/payments' },
//   { icon: 'notifications-outline', label: 'Notifications', route: '/settings/notifications' },
//   { icon: 'lock-closed-outline', label: 'Privacy & security', route: '/settings/security' },
//   { icon: 'help-circle-outline', label: 'Help & support', route: '/support' },
// ];

// export default function Profile() {
//   const r = useRouter();
//   const { colors: C, isDark } = useAppTheme();
//   const { user, profile, signOut } = useAuth();
//   const [signingOut, setSigningOut] = useState(false);

//   const displayName = profile?.full_name || user?.email?.split('@')[0] || 'Haus user';
//   const initial = (displayName[0] || 'H').toUpperCase();

//   const status = useMemo(() => {
//     const s = (profile?.verification_status || 'unverified').toLowerCase();
//     if (s === 'approved' || s === 'verified') return { tone: 'success', label: 'VERIFIED', color: C.success };
//     if (s === 'rejected') return { tone: 'danger', label: 'ACTION NEEDED', color: C.danger };
//     if (s === 'pending' || s === 'pending_review' || s === 'in_review') return { tone: 'warning', label: 'UNDER REVIEW', color: C.warning };
//     return { tone: 'info', label: 'UNVERIFIED', color: C.info };
//   }, [profile?.verification_status, C]);

//   const confirmSignOut = useCallback(() => {
//     Alert.alert(
//       'Sign out?',
//       'You’ll need to sign in again to access your account.',
//       [
//         { text: 'Cancel', style: 'cancel' },
//         {
//           text: 'Sign out',
//           style: 'destructive',
//           onPress: async () => {
//             setSigningOut(true);
//             try {
//               await supabase.auth.signOut();
//             } finally {
//               setSigningOut(false);
//             }
//           },
//         },
//       ]
//     );
//   }, []);

//   return (
//     <Screen>
//       <AppHeader title="Profile" subtitle="ACCOUNT" />

//       {/* Identity card */}
//       <Card style={{ marginTop: 6 }}>
//         <View style={styles.identityRow}>
//           <View
//             style={[
//               styles.avatar,
//               { backgroundColor: withAlpha(C.primary, isDark ? 0.22 : 0.12) },
//             ]}
//           >
//             <Text style={[styles.avatarText, { color: C.primary }]}>{initial}</Text>
//           </View>
//           <View style={{ flex: 1 }}>
//             <Text style={[styles.name, { color: C.text }]} numberOfLines={1}>
//               {displayName}
//             </Text>
//             {!!user?.email && (
//               <Text style={[styles.email, { color: C.muted }]} numberOfLines={1}>
//                 {user.email}
//               </Text>
//             )}
//             <View style={styles.badgeRow}>
//               <Badge tone={status.tone}>{status.label}</Badge>
//               {!!profile?.role && (
//                 <Badge>{String(profile.role).toUpperCase()}</Badge>
//               )}
//             </View>
//           </View>
//         </View>
//       </Card>

//       {/* Menu */}
//       <Card style={{ paddingVertical: 4, marginTop: 14 }}>
//         {MENU.map((m, i) => (
//           <View key={m.route}>
//             <Pressable
//               onPress={() => r.push(m.route)}
//               accessibilityRole="button"
//               style={({ pressed }) => [
//                 styles.menuRow,
//                 { opacity: pressed ? 0.7 : 1 },
//               ]}
//             >
//               <View style={[styles.menuIcon, { backgroundColor: C.surfaceAlt }]}>
//                 <Ionicons name={m.icon} size={16} color={C.primary} />
//               </View>
//               <Text style={[styles.menuLabel, { color: C.text }]}>{m.label}</Text>
//               <Ionicons name="chevron-forward" size={16} color={C.muted} />
//             </Pressable>
//             {i < MENU.length - 1 && (
//               <View
//                 style={[
//                   styles.menuDivider,
//                   { backgroundColor: C.border, marginLeft: 62 },
//                 ]}
//               />
//             )}
//           </View>
//         ))}
//       </Card>

//       {/* Sign out */}
//       <Pressable
//         onPress={confirmSignOut}
//         disabled={signingOut}
//         accessibilityRole="button"
//         accessibilityState={{ disabled: signingOut, busy: signingOut }}
//         style={({ pressed }) => [
//           styles.signOut,
//           {
//             backgroundColor: withAlpha(C.danger, isDark ? 0.12 : 0.08),
//             borderColor: withAlpha(C.danger, 0.25),
//             opacity: pressed || signingOut ? 0.8 : 1,
//           },
//         ]}
//       >
//         {signingOut ? (
//           <ActivityIndicator color={C.danger} />
//         ) : (
//           <>
//             <Ionicons name="log-out-outline" size={18} color={C.danger} />
//             <Text style={[styles.signOutText, { color: C.danger }]}>Sign out</Text>
//           </>
//         )}
//       </Pressable>

//       <Text style={[styles.version, { color: C.muted }]}>
//         HAUS · v1.0.0 · #0000
//       </Text>
//     </Screen>
//   );
// }

// function withAlpha(hex, alpha) {
//   const m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex || '');
//   if (!m) return hex;
//   return `rgba(${parseInt(m[1], 16)},${parseInt(m[2], 16)},${parseInt(m[3], 16)},${alpha})`;
// }

// const styles = StyleSheet.create({
//   identityRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
//   avatar: {
//     width: 56, height: 56, borderRadius: 18,
//     alignItems: 'center', justifyContent: 'center',
//   },
//   avatarText: { fontSize: 22, fontWeight: '900' },
//   name: { fontSize: 16.5, fontWeight: '800', letterSpacing: -0.2 },
//   email: { fontSize: 12.5, marginTop: 2, fontWeight: '600' },
//   badgeRow: { flexDirection: 'row', gap: 6, marginTop: 8, flexWrap: 'wrap' },

//   menuRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14 },
//   menuIcon: { width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
//   menuLabel: { flex: 1, fontSize: 14, fontWeight: '700' },
//   menuDivider: { height: StyleSheet.hairlineWidth },

//   signOut: {
//     flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
//     height: 52, borderRadius: 16, borderWidth: StyleSheet.hairlineWidth,
//     marginTop: 14,
//   },
//   signOutText: { fontSize: 14, fontWeight: '800', letterSpacing: 0.4 },

//   version: { textAlign: 'center', fontSize: 11, marginTop: 20, fontWeight: '600' },
// });


import React, { useMemo, useState, useCallback } from 'react';
import {
  View, Text, StyleSheet, Pressable, Alert,
  ActivityIndicator, ScrollView,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import AppHeader from '../../src/components/AppHeader';
import { useAuth } from '../../src/providers/AuthProvider';
import { useAppTheme } from '../../src/theme/ThemeProvider';
import { StatusPill } from '../../src/components/ui';
import { withAlpha } from '../../src/lib/color';

const MENU = [
  { icon: 'person-outline',            label: 'Personal details',    route: '/settings/profile' },
  { icon: 'shield-checkmark-outline',  label: 'Verification',        route: '/(onboarding)/verify/id-upload' },
  { icon: 'card-outline',              label: 'Payment methods',     route: '/settings/payments' },
  { icon: 'notifications-outline',     label: 'Notifications',       route: '/settings/notifications' },
  { icon: 'lock-closed-outline',       label: 'Privacy & security',  route: '/settings/security' },
  { icon: 'help-circle-outline',       label: 'Help & support',      route: '/support' },
];

export default function Profile() {
  const r = useRouter();
  const { colors: C, isDark, radius } = useAppTheme();
  const insets = useSafeAreaInsets();
  const { user, profile, signOut } = useAuth();
  const [signingOut, setSigningOut] = useState(false);

  const displayName =
    profile?.full_name || user?.email?.split('@')[0] || 'Haus user';
  const initial = (displayName[0] || 'H').toUpperCase();

  const status = useMemo(() => {
    const s = (profile?.verification_status || 'unverified').toLowerCase();
    if (s === 'approved' || s === 'verified')
      return { tone: 'success', label: 'Verified' };
    if (s === 'rejected')
      return { tone: 'danger', label: 'Action needed' };
    if (s === 'pending' || s === 'pending_review' || s === 'in_review')
      return { tone: 'warning', label: 'Under review' };
    return { tone: 'info', label: 'Unverified' };
  }, [profile?.verification_status]);

  const confirmSignOut = useCallback(() => {
    Alert.alert(
      'Sign out?',
      'You’ll need to sign in again to access your account.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Sign out',
          style: 'destructive',
          onPress: async () => {
            setSigningOut(true);
            try { await signOut(); r.replace('/(auth)/login'); }
            finally { setSigningOut(false); }
          },
        },
      ],
    );
  }, [signOut, r]);

  return (
    <View style={[styles.root, { backgroundColor: C.bg }]}>
      <AppHeader title="Profile" subtitle="Account" />

      <ScrollView
        contentContainerStyle={[
          styles.scroll,
          { paddingBottom: insets.bottom + 100 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* ── Identity card ── */}
        <View
          style={[
            styles.card,
            {
              backgroundColor: C.surface,
              borderColor: C.border,
              borderRadius: radius.xl,
            },
          ]}
        >
          <View style={styles.identityRow}>
            <View
              style={[
                styles.avatar,
                {
                  backgroundColor: withAlpha(C.primary, isDark ? 0.22 : 0.12),
                  borderRadius: radius.lg,
                },
              ]}
            >
              <Text style={[styles.avatarText, { color: C.primary }]}>
                {initial}
              </Text>
            </View>
            <View style={{ flex: 1, gap: 3 }}>
              <Text
                style={[styles.name, { color: C.text }]}
                numberOfLines={1}
              >
                {displayName}
              </Text>
              {!!user?.email && (
                <Text
                  style={[styles.email, { color: C.muted }]}
                  numberOfLines={1}
                >
                  {user.email}
                </Text>
              )}
              <View style={styles.badgeRow}>
                <StatusPill tone={status.tone} label={status.label} />
                {!!user?.role && (
                  <StatusPill tone="neutral" label={user.role} />
                )}
              </View>
            </View>
          </View>
        </View>

        {/* ── Menu ── */}
        <View
          style={[
            styles.menuCard,
            {
              backgroundColor: C.surface,
              borderColor: C.border,
              borderRadius: radius.xl,
            },
          ]}
        >
          {MENU.map((m, i) => (
            <View key={m.route}>
              <Pressable
                onPress={() => r.push(m.route)}
                accessibilityRole="button"
                accessibilityLabel={m.label}
                style={({ pressed }) => [
                  styles.menuRow,
                  { opacity: pressed ? 0.7 : 1 },
                ]}
              >
                <View
                  style={[
                    styles.menuIcon,
                    { backgroundColor: C.surfaceAlt, borderRadius: radius.md },
                  ]}
                >
                  <Ionicons name={m.icon} size={15} color={C.primary} />
                </View>
                <Text style={[styles.menuLabel, { color: C.text }]}>
                  {m.label}
                </Text>
                <Ionicons name="chevron-forward" size={15} color={C.faint} />
              </Pressable>
              {i < MENU.length - 1 && (
                <View
                  style={[
                    styles.menuDivider,
                    { backgroundColor: C.border, marginLeft: 58 },
                  ]}
                />
              )}
            </View>
          ))}
        </View>

        {/* ── Sign out ── */}
        <Pressable
          onPress={confirmSignOut}
          disabled={signingOut}
          accessibilityRole="button"
          accessibilityState={{ disabled: signingOut, busy: signingOut }}
          style={({ pressed }) => [
            styles.signOut,
            {
              backgroundColor: withAlpha(C.danger, isDark ? 0.10 : 0.07),
              borderColor: withAlpha(C.danger, 0.22),
              borderRadius: radius.lg,
              opacity: pressed || signingOut ? 0.8 : 1,
            },
          ]}
        >
          {signingOut ? (
            <ActivityIndicator color={C.danger} />
          ) : (
            <>
              <Ionicons name="log-out-outline" size={17} color={C.danger} />
              <Text style={[styles.signOutText, { color: C.danger }]}>
                Sign out
              </Text>
            </>
          )}
        </Pressable>

        <Text style={[styles.version, { color: C.faint }]}>
          HAUS · v1.0.0
        </Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { paddingHorizontal: 20, paddingTop: 12 },

  card: {
    padding: 16,
    borderWidth: StyleSheet.hairlineWidth,
    shadowColor: '#000',
    shadowOpacity: 0.06, shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 3,
  },
  identityRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  avatar: {
    width: 56, height: 56,
    alignItems: 'center', justifyContent: 'center',
  },
  avatarText: { fontSize: 22, fontWeight: '800', letterSpacing: -0.4 },
  name: { fontSize: 16, fontWeight: '800', letterSpacing: -0.2 },
  email: { fontSize: 12, fontWeight: '600' },
  badgeRow: { flexDirection: 'row', gap: 6, marginTop: 6, flexWrap: 'wrap' },

  menuCard: {
    marginTop: 12,
    paddingVertical: 4,
    borderWidth: StyleSheet.hairlineWidth,
    shadowColor: '#000',
    shadowOpacity: 0.06, shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 3,
    overflow: 'hidden',
  },
  menuRow: {
    flexDirection: 'row', alignItems: 'center',
    gap: 12, paddingVertical: 12, paddingHorizontal: 12,
  },
  menuIcon: {
    width: 32, height: 32,
    alignItems: 'center', justifyContent: 'center',
  },
  menuLabel: { flex: 1, fontSize: 13.5, fontWeight: '700' },
  menuDivider: { height: StyleSheet.hairlineWidth },

  signOut: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: 8, height: 48, marginTop: 14,
    borderWidth: StyleSheet.hairlineWidth,
  },
  signOutText: { fontSize: 13, fontWeight: '800', letterSpacing: 0.4 },

  version: {
    textAlign: 'center',
    fontSize: 10,
    marginTop: 24,
    fontWeight: '700',
    letterSpacing: 1.2,
  },
});