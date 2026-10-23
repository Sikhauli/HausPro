// import React, { useMemo, useCallback, useState } from 'react';
// import {
//   View, Text, StyleSheet, Pressable, ScrollView, RefreshControl,
// } from 'react-native';
// import { useRouter } from 'expo-router';
// import { Ionicons } from '@expo/vector-icons';
// import { useSafeAreaInsets } from 'react-native-safe-area-context';

// import AppHeader from '../../src/components/AppHeader';
// import { useAuth } from '../../src/providers/AuthProvider';
// import { useAppTheme } from '../../src/theme/ThemeProvider';
// import { StatusPill } from '../../src/components/ui';
// import { withAlpha } from '../../src/lib/color';
import { useRefreshOnFocus } from '../../src/hooks/useRefreshOnFocus';

// export default function Home() {
//   const r = useRouter();
//   const { colors: C, radius, isDark } = useAppTheme();
//   const insets = useSafeAreaInsets();
//   const { profile, refreshProfile } = useAuth();

//   const [refreshing, setRefreshing] = useState(false);

//   const status = useMemo(() => {
//     const s = (profile?.verification_status || 'unverified').toLowerCase();
//     if (s === 'approved' || s === 'verified') return null; // verified = no banner
//     if (s === 'rejected')
//       return { tone: 'danger', label: 'ACTION NEEDED', icon: 'alert-circle',
//         title: 'Verification failed',
//         blurb: 'We couldn’t verify your documents. Retry to unlock escrow payments.' };
//     if (s === 'pending' || s === 'pending_review' || s === 'in_review')
//       return { tone: 'warning', label: 'UNDER REVIEW', icon: 'time-outline',
//         title: 'Verification in review',
//         blurb: 'Usually completes in a few minutes. You can still browse pros.' };
//     return { tone: 'info', label: 'UNVERIFIED', icon: 'information-circle-outline',
//       title: 'Verify to unlock payments',
//       blurb: 'Escrow and milestone payments stay gated until you verify.' };
//   }, [profile?.verification_status]);

//   const toneColor = status
//     ? { success: C.success, warning: C.warning, danger: C.danger, info: C.info }[status.tone]
//     : C.success;

//   const greeting = useMemo(() => {
//     const h = new Date().getHours();
//     if (h < 12) return 'Good morning';
//     if (h < 18) return 'Good afternoon';
//     return 'Good evening';
//   }, []);

//   const firstName = useMemo(() => {
//     const name = profile?.full_name?.split(' ')[0];
//     return name ? `, ${name}` : '';
//   }, [profile?.full_name]);

//   const onRefresh = useCallback(async () => {
//     setRefreshing(true);
//     try { await refreshProfile?.(); }
//     finally { setRefreshing(false); }
//   }, [refreshProfile]);

//   return (
//     <View style={[styles.root, { backgroundColor: C.bg }]}>
//       <AppHeader
//         title="Home"
//         subtitle={`${greeting.toUpperCase()}${firstName.toUpperCase()}`}
//         right={
//           <View style={styles.headerActions}>
//             <HeaderIconButton C={C} icon="search-outline" onPress={() => r.push('/search')} />
//             <HeaderIconButton C={C} icon="notifications-outline" onPress={() => r.push('/notifications')} dot />
//           </View>
//         }
//       />

//       <ScrollView
//         contentContainerStyle={[
//           styles.scroll,
//           { paddingBottom: insets.bottom + 100 },
//         ]}
//         showsVerticalScrollIndicator={false}
//         refreshControl={
//           <RefreshControl
//             refreshing={refreshing}
//             onRefresh={onRefresh}
//             tintColor={C.muted}
//             colors={[C.primary]}
//           />
//         }
//       >
//         {/* ── Verification banner (only when action needed) ── */}
//         {status && (
//           <Pressable
//             onPress={() => r.push('/(onboarding)/verify/id-upload')}
//             accessibilityRole="button"
//             style={({ pressed }) => [
//               styles.banner,
//               {
//                 backgroundColor: withAlpha(toneColor, isDark ? 0.14 : 0.08),
//                 borderColor: withAlpha(toneColor, 0.28),
//                 opacity: pressed ? 0.9 : 1,
//               },
//             ]}
//           >
//             <View style={[styles.bannerIcon, { backgroundColor: withAlpha(toneColor, isDark ? 0.24 : 0.16) }]}>
//               <Ionicons name={status.icon} size={18} color={toneColor} />
//             </View>
//             <View style={{ flex: 1, gap: 2 }}>
//               <Text style={[styles.bannerTitle, { color: C.text }]}>{status.title}</Text>
//               <Text style={[styles.bannerBlurb, { color: C.muted }]} numberOfLines={2}>
//                 {status.blurb}
//               </Text>
//             </View>
//             <Ionicons name="chevron-forward" size={18} color={toneColor} />
//           </Pressable>
//         )}

//         {/* ── Compact hero ── */}
//         <View style={styles.heroBlock}>
//           <Text style={[styles.headline, { color: C.text }]}>
//             Get work done.
//           </Text>
//           <Text style={[styles.sub, { color: C.muted }]}>
//             Post a request, compare verified pros, and keep every milestone visible.
//           </Text>
//         </View>

//         {/* ── Primary CTA ── */}
//         <Pressable
//           onPress={() => r.push('/job/post')}
//           accessibilityRole="button"
//           accessibilityLabel="Post a job"
//           style={({ pressed }) => [
//             styles.primaryCard,
//             {
//               backgroundColor: C.primary,
//               borderRadius: radius.xl,
//               opacity: pressed ? 0.94 : 1,
//               transform: [{ scale: pressed ? 0.995 : 1 }],
//               shadowColor: C.primary,
//               shadowOpacity: 0.30,
//               shadowRadius: 16,
//               shadowOffset: { width: 0, height: 10 },
//               elevation: 6,
//             },
//           ]}
//         >
//           <View style={styles.primaryLeft}>
//             <View style={[styles.primaryIcon, { backgroundColor: 'rgba(255,255,255,0.18)' }]}>
//               <Ionicons name="add" size={22} color="#fff" />
//             </View>
//             <View style={{ flex: 1, gap: 2 }}>
//               <Text style={styles.primaryTitle}>Post a job</Text>
//               <Text style={styles.primarySub}>Takes about 2 minutes</Text>
//             </View>
//           </View>
//           <Ionicons name="arrow-forward" size={18} color="#fff" />
//         </Pressable>

//         {/* ── Section head ── */}
//         <View style={styles.sectionHead}>
//           <Text style={[styles.sectionTitle, { color: C.muted }]}>QUICK ACTIONS</Text>
//         </View>

//         {/* ── Quick actions ── */}
//         <View style={styles.quickGrid}>
//           <QuickAction
//             C={C} radius={radius} icon="layers-outline" label="Active jobs"
//             sub="Track milestones"
//             onPress={() => r.push('/(tabs-client)/jobs')}
//           />
//           <QuickAction
//             C={C} radius={radius} icon="pricetags-outline" label="Quotes"
//             sub="Compare bids"
//             onPress={() => r.push('/job/quotes')}
//           />
//           <QuickAction
//             C={C} radius={radius} icon="chatbubble-ellipses-outline" label="Messages"
//             onPress={() => r.push('/chats/index')}
//           />
//           <QuickAction
//             C={C} radius={radius} icon="receipt-outline" label="Payments"
//             onPress={() => r.push('/payments')}
//           />
//         </View>

//         {/* ── Account status card (only for verified, as a subtle badge row) ── */}
//         {!status && (
//           <View
//             style={[
//               styles.verifiedRow,
//               {
//                 backgroundColor: withAlpha(C.success, isDark ? 0.10 : 0.06),
//                 borderColor: withAlpha(C.success, 0.22),
//                 borderRadius: radius.lg,
//               },
//             ]}
//           >
//             <Ionicons name="shield-checkmark" size={16} color={C.success} />
//             <Text style={[styles.verifiedText, { color: C.success }]}>
//               You’re verified · escrow payments enabled
//             </Text>
//           </View>
//         )}

//         <View style={{ height: 32 }} />
//       </ScrollView>
//     </View>
//   );
// }

// /* ── Header icon button ── */
// function HeaderIconButton({ C, icon, onPress, dot }) {
//   return (
//     <Pressable
//       onPress={onPress}
//       hitSlop={10}
//       accessibilityRole="button"
//       style={({ pressed }) => [
//         styles.headerIconBtn,
//         { backgroundColor: C.surfaceAlt, opacity: pressed ? 0.8 : 1 },
//       ]}
//     >
//       <Ionicons name={icon} size={17} color={C.text} />
//       {dot && (
//         <View style={[styles.headerDot, { backgroundColor: C.danger, borderColor: C.bg }]} />
//       )}
//     </Pressable>
//   );
// }

// /* ── QuickAction ── */
// function QuickAction({ C, radius, icon, label, sub, onPress }) {
//   return (
//     <Pressable
//       onPress={onPress}
//       accessibilityRole="button"
//       accessibilityLabel={label}
//       style={({ pressed }) => [
//         styles.quickCard,
//         {
//           backgroundColor: C.surface,
//           borderColor: C.border,
//           borderRadius: radius.lg,
//           opacity: pressed ? 0.92 : 1,
//           transform: [{ scale: pressed ? 0.99 : 1 }],
//         },
//       ]}
//     >
//       <View
//         style={[
//           styles.quickIcon,
//           { backgroundColor: C.surfaceAlt, borderRadius: radius.md },
//         ]}
//       >
//         <Ionicons name={icon} size={18} color={C.primary} />
//       </View>
//       <View style={{ gap: 2 }}>
//         <Text style={[styles.quickLabel, { color: C.text }]}>{label}</Text>
//         {sub ? <Text style={[styles.quickSub, { color: C.muted }]}>{sub}</Text> : null}
//       </View>
//     </Pressable>
//   );
// }

// const styles = StyleSheet.create({
//   root: { flex: 1 },
//   scroll: { paddingTop: 4 },

//   /* Header */
//   headerActions: { flexDirection: 'row', gap: 8 },
//   headerIconBtn: {
//     width: 34, height: 34, borderRadius: 10,
//     alignItems: 'center', justifyContent: 'center',
//   },
//   headerDot: {
//     position: 'absolute', top: 7, right: 7,
//     width: 7, height: 7, borderRadius: 4, borderWidth: 1.5,
//   },

//   /* Verification banner */
//   banner: {
//     flexDirection: 'row', alignItems: 'center', gap: 12,
//     marginHorizontal: 20, marginTop: 12, padding: 12,
//     borderRadius: 14, borderWidth: StyleSheet.hairlineWidth,
//   },
//   bannerIcon: {
//     width: 34, height: 34, borderRadius: 10,
//     alignItems: 'center', justifyContent: 'center',
//   },
//   bannerTitle: { fontSize: 13, fontWeight: '800', letterSpacing: -0.1 },
//   bannerBlurb: { fontSize: 11.5, lineHeight: 15.5 },

//   /* Hero */
//   heroBlock: {
//     paddingHorizontal: 20,
//     paddingTop: 18,
//     paddingBottom: 16,
//     gap: 6,
//   },
//   headline: {
//     fontSize: 28,
//     fontWeight: '800',
//     letterSpacing: -0.8,
//     lineHeight: 32,
//   },
//   sub: {
//     fontSize: 13,
//     lineHeight: 18,
//     maxWidth: 320,
//   },

//   /* Primary CTA */
//   primaryCard: {
//     marginHorizontal: 20,
//     padding: 16,
//     flexDirection: 'row',
//     alignItems: 'center',
//     gap: 12,
//   },
//   primaryLeft: {
//     flex: 1,
//     flexDirection: 'row',
//     alignItems: 'center',
//     gap: 12,
//   },
//   primaryIcon: {
//     width: 40,
//     height: 40,
//     borderRadius: 12,
//     alignItems: 'center',
//     justifyContent: 'center',
//   },
//   primaryTitle: {
//     color: '#fff',
//     fontSize: 15,
//     fontWeight: '800',
//     letterSpacing: -0.2,
//   },
//   primarySub: {
//     color: 'rgba(255,255,255,0.85)',
//     fontSize: 11.5,
//     fontWeight: '600',
//   },

//   /* Section head */
//   sectionHead: {
//     paddingHorizontal: 20,
//     marginTop: 24,
//     marginBottom: 10,
//   },
//   sectionTitle: {
//     fontSize: 10,
//     fontWeight: '800',
//     letterSpacing: 1.3,
//   },

//   /* Quick grid */
//   quickGrid: {
//     flexDirection: 'row',
//     flexWrap: 'wrap',
//     gap: 10,
//     paddingHorizontal: 20,
//   },
//   quickCard: {
//     flexBasis: '48%',
//     flexGrow: 1,
//     borderWidth: StyleSheet.hairlineWidth,
//     padding: 14,
//     gap: 12,
//     minHeight: 96,
//     justifyContent: 'space-between',
//   },
//   quickIcon: {
//     width: 34, height: 34,
//     alignItems: 'center', justifyContent: 'center',
//   },
//   quickLabel: {
//     fontSize: 13,
//     fontWeight: '800',
//     letterSpacing: -0.1,
//   },
//   quickSub: {
//     fontSize: 10.5,
//     fontWeight: '600',
//   },

//   /* Verified row (replaces the old always-on status card) */
//   verifiedRow: {
//     flexDirection: 'row',
//     alignItems: 'center',
//     gap: 8,
//     marginHorizontal: 20,
//     marginTop: 20,
//     paddingHorizontal: 14,
//     paddingVertical: 12,
//     borderRadius: 14,
//     borderWidth: StyleSheet.hairlineWidth,
//   },
//   verifiedText: {
//     fontSize: 12,
//     fontWeight: '700',
//     letterSpacing: -0.1,
//   },
// });



import React, { useMemo, useCallback, useState } from 'react';
import {
  View, Text, StyleSheet, Pressable, ScrollView, RefreshControl,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import AppHeader from '../../src/components/AppHeader';
import { useAuth } from '../../src/providers/AuthProvider';
import { useAppTheme } from '../../src/theme/ThemeProvider';
import { StatusPill } from '../../src/components/ui';
import { withAlpha } from '../../src/lib/color';

export default function Home() {
  const r = useRouter();
  const { colors: C, radius, isDark } = useAppTheme();
  const insets = useSafeAreaInsets();
  const { profile, refreshProfile } = useAuth();

  const [refreshing, setRefreshing] = useState(false);

  const status = useMemo(() => {
    const s = (profile?.verification_status || 'unverified').toLowerCase();
    if (s === 'approved' || s === 'verified') return null; // verified = no banner
    if (s === 'rejected')
      return { tone: 'danger', label: 'ACTION NEEDED', icon: 'alert-circle',
        title: 'Verification failed',
        blurb: 'We couldn’t verify your documents. Retry to unlock escrow payments.' };
    if (s === 'pending' || s === 'pending_review' || s === 'in_review')
      return { tone: 'warning', label: 'UNDER REVIEW', icon: 'time-outline',
        title: 'Verification in review',
        blurb: 'Usually completes in a few minutes. You can still browse pros.' };
    return { tone: 'info', label: 'UNVERIFIED', icon: 'information-circle-outline',
      title: 'Verify to unlock payments',
      blurb: 'Escrow and milestone payments stay gated until you verify.' };
  }, [profile?.verification_status]);

  const toneColor = status
    ? { success: C.success, warning: C.warning, danger: C.danger, info: C.info }[status.tone]
    : C.success;

  const greeting = useMemo(() => {
    const h = new Date().getHours();
    if (h < 12) return 'Good morning';
    if (h < 18) return 'Good afternoon';
    return 'Good evening';
  }, []);

  const firstName = useMemo(() => {
    const name = profile?.full_name?.split(' ')[0];
    return name ? `, ${name}` : '';
  }, [profile?.full_name]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try { await refreshProfile?.(); }
    finally { setRefreshing(false); }
  }, [refreshProfile]);

  const refreshHome = useCallback(() => refreshProfile?.(), [refreshProfile]);
  useRefreshOnFocus(refreshHome);

  return (
    <View style={[styles.root, { backgroundColor: C.bg }]}>
      <AppHeader
        title="Home"
        subtitle={`${greeting.toUpperCase()}${firstName.toUpperCase()}`}
        right={
          <View style={styles.headerActions}>
            <HeaderIconButton C={C} icon="search-outline" onPress={() => r.push('/search')} />
            <HeaderIconButton C={C} icon="notifications-outline" onPress={() => r.push('/notifications')} dot />
          </View>
        }
      />

      <ScrollView
        contentContainerStyle={[
          styles.scroll,
          { paddingBottom: insets.bottom + 100 },
        ]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={C.muted}
            colors={[C.primary]}
          />
        }
      >
        {/* ── Verification banner (only when action needed) ── */}
        {status && (
          <Pressable
            onPress={() => r.push('/(onboarding)/verify/id-upload')}
            accessibilityRole="button"
            style={({ pressed }) => [
              styles.banner,
              {
                backgroundColor: withAlpha(toneColor, isDark ? 0.14 : 0.08),
                borderColor: withAlpha(toneColor, 0.28),
                opacity: pressed ? 0.9 : 1,
              },
            ]}
          >
            <View style={[styles.bannerIcon, { backgroundColor: withAlpha(toneColor, isDark ? 0.24 : 0.16) }]}>
              <Ionicons name={status.icon} size={18} color={toneColor} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[styles.bannerTitle, { color: C.text }]}>{status.title}</Text>
              <Text style={[styles.bannerBlurb, { color: C.muted }]} numberOfLines={2}>
                {status.blurb}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={toneColor} />
          </Pressable>
        )}

        {/* ── Compact hero ── */}
        <View style={styles.heroBlock}>
          <Text style={[styles.headline, { color: C.text }]}>
            Get work done.
          </Text>
          <Text style={[styles.sub, { color: C.muted }]}>
            Post a request, compare verified pros, and keep every milestone visible.
          </Text>
        </View>

        {/* ── Primary CTA ── */}
        <Pressable
          onPress={() => r.push('/job/post')}
          accessibilityRole="button"
          accessibilityLabel="Post a job"
          style={({ pressed }) => [
            styles.primaryCard,
            {
              backgroundColor: C.primary,
              borderRadius: radius.xl,
              opacity: pressed ? 0.94 : 1,
              transform: [{ scale: pressed ? 0.995 : 1 }],
              shadowColor: C.primary,
              shadowOpacity: 0.30,
              shadowRadius: 16,
              shadowOffset: { width: 0, height: 10 },
              elevation: 6,
            },
          ]}
        >
          <View style={styles.primaryLeft}>
            <View style={[styles.primaryIcon, { backgroundColor: 'rgba(255,255,255,0.18)' }]}>
              <Ionicons name="add" size={22} color="#fff" />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={styles.primaryTitle}>Post a job</Text>
              <Text style={styles.primarySub}>Takes about 2 minutes</Text>
            </View>
          </View>
          <Ionicons name="arrow-forward" size={18} color="#fff" />
        </Pressable>

        {/* ── Section head ── */}
        <View style={styles.sectionHead}>
          <Text style={[styles.sectionTitle, { color: C.muted }]}>QUICK ACTIONS</Text>
        </View>

        {/* ── Quick actions ── */}
        <View style={styles.quickGrid}>
          <QuickAction
            C={C} radius={radius} icon="layers-outline" label="Active jobs"
            sub="Track milestones"
            onPress={() => r.push('/(tabs-client)/jobs')}
          />
          <QuickAction
            C={C} radius={radius} icon="pricetags-outline" label="Quotes"
            sub="Compare bids"
            onPress={() => r.push('/job/quotes')}
          />
          <QuickAction
            C={C} radius={radius} icon="chatbubble-ellipses-outline" label="Messages"
            onPress={() => r.push('/chats')}
          />
          <QuickAction
            C={C} radius={radius} icon="receipt-outline" label="Payments"
            onPress={() => r.push('/payments')}
          />
        </View>

        {/* ── Account status card (only for verified, as a subtle badge row) ── */}
        {!status && (
          <View
            style={[
              styles.verifiedRow,
              {
                backgroundColor: withAlpha(C.success, isDark ? 0.10 : 0.06),
                borderColor: withAlpha(C.success, 0.22),
                borderRadius: radius.lg,
              },
            ]}
          >
            <Ionicons name="shield-checkmark" size={16} color={C.success} />
            <Text style={[styles.verifiedText, { color: C.success }]}>
              You’re verified · escrow payments enabled
            </Text>
          </View>
        )}

        <View style={{ height: 32 }} />
      </ScrollView>
    </View>
  );
}

/* ── Header icon button ── */
function HeaderIconButton({ C, icon, onPress, dot }) {
  return (
    <Pressable
      onPress={onPress}
      hitSlop={10}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.headerIconBtn,
        { backgroundColor: C.surfaceAlt, opacity: pressed ? 0.8 : 1 },
      ]}
    >
      <Ionicons name={icon} size={17} color={C.text} />
      {dot && (
        <View style={[styles.headerDot, { backgroundColor: C.danger, borderColor: C.bg }]} />
      )}
    </Pressable>
  );
}

/* ── QuickAction ── */
function QuickAction({ C, radius, icon, label, sub, onPress }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [
        styles.quickCard,
        {
          backgroundColor: C.surface,
          borderColor: C.border,
          borderRadius: radius.lg,
          opacity: pressed ? 0.92 : 1,
          transform: [{ scale: pressed ? 0.99 : 1 }],
        },
      ]}
    >
      <View
        style={[
          styles.quickIcon,
          { backgroundColor: C.surfaceAlt, borderRadius: radius.md },
        ]}
      >
        <Ionicons name={icon} size={18} color={C.primary} />
      </View>
      <View style={{ gap: 2 }}>
        <Text style={[styles.quickLabel, { color: C.text }]}>{label}</Text>
        {sub ? <Text style={[styles.quickSub, { color: C.muted }]}>{sub}</Text> : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { paddingTop: 4 },

  /* Header */
  headerActions: { flexDirection: 'row', gap: 8 },
  headerIconBtn: {
    width: 34, height: 34, borderRadius: 10,
    alignItems: 'center', justifyContent: 'center',
  },
  headerDot: {
    position: 'absolute', top: 7, right: 7,
    width: 7, height: 7, borderRadius: 4, borderWidth: 1.5,
  },

  /* Verification banner */
  banner: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    marginHorizontal: 20, marginTop: 12, padding: 12,
    borderRadius: 14, borderWidth: StyleSheet.hairlineWidth,
  },
  bannerIcon: {
    width: 34, height: 34, borderRadius: 10,
    alignItems: 'center', justifyContent: 'center',
  },
  bannerTitle: { fontSize: 13, fontWeight: '800', letterSpacing: -0.1 },
  bannerBlurb: { fontSize: 11.5, lineHeight: 15.5 },

  /* Hero */
  heroBlock: {
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 16,
    gap: 6,
  },
  headline: {
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: -0.8,
    lineHeight: 32,
  },
  sub: {
    fontSize: 13,
    lineHeight: 18,
    maxWidth: 320,
  },

  /* Primary CTA */
  primaryCard: {
    marginHorizontal: 20,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  primaryLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  primaryIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryTitle: {
    color: '#fff',
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  primarySub: {
    color: 'rgba(255,255,255,0.85)',
    fontSize: 11.5,
    fontWeight: '600',
  },

  /* Section head */
  sectionHead: {
    paddingHorizontal: 20,
    marginTop: 24,
    marginBottom: 10,
  },
  sectionTitle: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.3,
  },

  /* Quick grid */
  quickGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    paddingHorizontal: 20,
  },
  quickCard: {
    flexBasis: '48%',
    flexGrow: 1,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 14,
    gap: 12,
    minHeight: 96,
    justifyContent: 'space-between',
  },
  quickIcon: {
    width: 34, height: 34,
    alignItems: 'center', justifyContent: 'center',
  },
  quickLabel: {
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: -0.1,
  },
  quickSub: {
    fontSize: 10.5,
    fontWeight: '600',
  },

  /* Verified row (replaces the old always-on status card) */
  verifiedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 20,
    marginTop: 20,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
  },
  verifiedText: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: -0.1,
  },
});