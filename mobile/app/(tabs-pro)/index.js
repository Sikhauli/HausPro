// import React, { useCallback, useMemo } from 'react';
// import {
//   View,
//   Text,
//   StyleSheet,
//   Pressable,
//   ScrollView,
//   RefreshControl,
// } from 'react-native';
// import { useRouter } from 'expo-router';
// import { Ionicons } from '@expo/vector-icons';
// import { useSafeAreaInsets } from 'react-native-safe-area-context';
// import AppHeader from '../../src/components/AppHeader';
// import { useAuth } from '../../src/providers/AuthProvider';
// import { useAppTheme } from '../../src/theme/ThemeProvider';
// import { useAsync } from '../../src/hooks/useAsync';
// import { API } from '../../src/lib/api';
// import { formatMoney } from '../../src/lib/format';
import { useRefreshOnFocus } from '../../src/hooks/useRefreshOnFocus';

// export default function ProHome() {
//   const r = useRouter();
//   const { colors: C, isDark } = useAppTheme();
//   const insets = useSafeAreaInsets();
//   const { profile, refreshProfile } = useAuth();

//   const fetchSummary = useCallback(async () => {
//     const [earnings, bids, jobs] = await Promise.all([
//       API.earnings?.summary?.().then((x) => x.data || {}).catch(() => ({})),
//       API.bids?.list?.().then((x) => x.data || []).catch(() => []),
//       API.jobs?.list?.({ status: 'open' }).then((x) => x.data || []).catch(() => []),
//     ]);
//     return {
//       earnings: earnings || {},
//       bids: bids || [],
//       openJobsCount: Array.isArray(jobs) ? jobs.length : 0,
//     };
//   }, []);

//   const { data, refreshing, refresh } = useAsync(fetchSummary, []);
  const refreshHome = useCallback(async () => {
    await Promise.all([refresh(), refreshProfile?.()]);
  }, [refresh, refreshProfile]);
  useRefreshOnFocus(refreshHome);

//   // Pull-to-refresh pulls BOTH the summary and the user profile
//   const onRefresh = useCallback(async () => {
//     try {
//       await Promise.all([refresh(), refreshProfile?.()]);
//     } catch (e) {
//       // swallow — individual fetches already catch internally
//     }
//   }, [refresh, refreshProfile]);

//   const verification = useMemo(() => {
//     const s = (profile?.verification_status || 'unverified').toLowerCase();
//     if (s === 'approved' || s === 'verified') return null;
//     if (s === 'rejected')
//       return { tone: 'danger', icon: 'alert-circle', title: 'Verification failed',
//         blurb: 'Your documents were rejected. Fix and resubmit to keep receiving payouts.' };
//     if (s === 'pending' || s === 'pending_review' || s === 'in_review')
//       return { tone: 'warning', icon: 'time-outline', title: 'Verification in review',
//         blurb: 'Usually completes in a few minutes. You can still browse jobs.' };
//     return { tone: 'info', icon: 'shield-outline', title: 'Verify to get paid',
//       blurb: 'Verified pros win 3× more jobs and receive protected payouts.' };
//   }, [profile?.verification_status]);

//   const toneColor = verification
//     ? { success: C.success, warning: C.warning, danger: C.danger, info: C.info }[verification.tone]
//     : C.success;

//   const available = data?.earnings?.available ?? 0;
//   const pending = data?.earnings?.pending ?? 0;
//   const openBids = (data?.bids || []).filter(
//     (b) => String(b.status || '').toLowerCase() === 'submitted'
//   ).length;
//   const openJobs = data?.openJobsCount ?? 0;

//   const firstName = profile?.full_name?.split(' ')[0];
//   const greeting = firstName ? `Hi, ${firstName}` : 'Welcome back';

//   return (
//     <View style={[styles.root, { backgroundColor: C.bg }]}>
//       <AppHeader
//         title="Pro workspace"
//         subtitle={greeting.toUpperCase()}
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
//         {verification && (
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
//               <Ionicons name={verification.icon} size={18} color={toneColor} />
//             </View>
//             <View style={{ flex: 1, gap: 2 }}>
//               <Text style={[styles.bannerTitle, { color: C.text }]}>{verification.title}</Text>
//               <Text style={[styles.bannerBlurb, { color: C.muted }]} numberOfLines={2}>
//                 {verification.blurb}
//               </Text>
//             </View>
//             <Ionicons name="chevron-forward" size={18} color={toneColor} />
//           </Pressable>
//         )}

//         {/* ── Earnings hero ── */}
//         <Pressable
//           onPress={() => r.push('/(tabs-pro)/earnings')}
//           accessibilityRole="button"
//           style={({ pressed }) => [
//             styles.earnHero,
//             {
//               backgroundColor: C.surface,
//               borderColor: C.border,
//               opacity: pressed ? 0.96 : 1,
//             },
//           ]}
//         >
//           <View style={styles.earnHeroTop}>
//             <Text style={[styles.eyebrow, { color: C.muted }]}>AVAILABLE TO PAYOUT</Text>
//             <View style={[styles.earnBadge, { backgroundColor: withAlpha(C.success, isDark ? 0.2 : 0.1) }]}>
//               <Ionicons name="trending-up" size={11} color={C.success} />
//               <Text style={[styles.earnBadgeText, { color: C.success }]}>READY</Text>
//             </View>
//           </View>

//           <Text style={[styles.earnNumber, { color: C.text }]}>{formatMoney(available)}</Text>

//           <View style={[styles.earnStats, { borderTopColor: C.border }]}>
//             <View style={styles.earnStatItem}>
//               <Text style={[styles.earnStatLabel, { color: C.muted }]}>In escrow</Text>
//               <Text style={[styles.earnStatValue, { color: C.text }]}>{formatMoney(pending)}</Text>
//             </View>
//             <View style={[styles.earnStatDivider, { backgroundColor: C.border }]} />
//             <View style={styles.earnStatItem}>
//               <Text style={[styles.earnStatLabel, { color: C.muted }]}>Active bids</Text>
//               <Text style={[styles.earnStatValue, { color: C.text }]}>{openBids}</Text>
//             </View>
//             <View style={[styles.earnStatDivider, { backgroundColor: C.border }]} />
//             <View style={styles.earnStatItem}>
//               <Text style={[styles.earnStatLabel, { color: C.muted }]}>Open jobs</Text>
//               <Text style={[styles.earnStatValue, { color: C.text }]}>{openJobs}</Text>
//             </View>
//           </View>
//         </Pressable>

//         {/* ── Primary CTA ── */}
//         <Pressable
//           onPress={() => r.push('/(tabs-pro)/jobs-board')}
//           accessibilityRole="button"
//           style={({ pressed }) => [
//             styles.primaryCard,
//             {
//               backgroundColor: C.primary,
//               opacity: pressed ? 0.94 : 1,
//               transform: [{ scale: pressed ? 0.995 : 1 }],
//               shadowColor: C.primary,
//               shadowOpacity: 0.28,
//               shadowRadius: 16,
//               shadowOffset: { width: 0, height: 10 },
//               elevation: 6,
//             },
//           ]}
//         >
//           <View style={styles.primaryLeft}>
//             <View style={[styles.primaryIcon, { backgroundColor: 'rgba(255,255,255,0.18)' }]}>
//               <Ionicons name="briefcase-outline" size={20} color="#fff" />
//             </View>
//             <View style={{ flex: 1, gap: 2 }}>
//               <Text style={styles.primaryTitle}>Browse open jobs</Text>
//               <Text style={styles.primarySub}>
//                 {openJobs > 0
//                   ? `${openJobs} matching your skills right now`
//                   : 'Send your first bid in under 2 minutes'}
//               </Text>
//             </View>
//           </View>
//           <Ionicons name="arrow-forward" size={18} color="#fff" />
//         </Pressable>

//         {/* ── Quick actions ── */}
//         <View style={styles.sectionHead}>
//           <Text style={[styles.sectionTitle, { color: C.muted }]}>QUICK ACTIONS</Text>
//         </View>

//         <View style={styles.quickGrid}>
//           <QuickAction C={C} icon="pricetags-outline" label="My bids" sub={`${openBids} active`} onPress={() => r.push('/(tabs-pro)/my-bids')} />
//           <QuickAction C={C} icon="chatbubble-ellipses-outline" label="Messages" onPress={() => r.push('/chats/index')} />
//           <QuickAction C={C} icon="cash-outline" label="Earnings" onPress={() => r.push('/(tabs-pro)/earnings')} />
//           <QuickAction C={C} icon="card-outline" label="Bank account" onPress={() => r.push('/(tabs-pro)/bank-account')} />
//         </View>

//         <View style={{ height: 32 }} />
//       </ScrollView>
//     </View>
//   );
// }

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

// function QuickAction({ C, icon, label, sub, onPress }) {
//   return (
//     <Pressable
//       onPress={onPress}
//       accessibilityRole="button"
//       style={({ pressed }) => [
//         styles.quickCard,
//         {
//           backgroundColor: C.surface,
//           borderColor: C.border,
//           opacity: pressed ? 0.9 : 1,
//           transform: [{ scale: pressed ? 0.99 : 1 }],
//         },
//       ]}
//     >
//       <View style={[styles.quickIcon, { backgroundColor: C.surfaceAlt }]}>
//         <Ionicons name={icon} size={18} color={C.primary} />
//       </View>
//       <View style={{ gap: 2 }}>
//         <Text style={[styles.quickLabel, { color: C.text }]}>{label}</Text>
//         {sub ? <Text style={[styles.quickSub, { color: C.muted }]}>{sub}</Text> : null}
//       </View>
//     </Pressable>
//   );
// }

// function withAlpha(hex, alpha) {
//   const m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex || '');
//   if (!m) return hex;
//   return `rgba(${parseInt(m[1], 16)},${parseInt(m[2], 16)},${parseInt(m[3], 16)},${alpha})`;
// }

// const styles = StyleSheet.create({
//   root: { flex: 1 },
//   scroll: { paddingTop: 4 },

//   headerActions: { flexDirection: 'row', gap: 8 },
//   headerIconBtn: {
//     width: 34, height: 34, borderRadius: 10,
//     alignItems: 'center', justifyContent: 'center',
//   },
//   headerDot: {
//     position: 'absolute', top: 7, right: 7,
//     width: 7, height: 7, borderRadius: 4, borderWidth: 1.5,
//   },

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

//   earnHero: {
//     marginHorizontal: 20, marginTop: 16, padding: 18,
//     borderRadius: 20, borderWidth: StyleSheet.hairlineWidth,
//     shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 16,
//     shadowOffset: { width: 0, height: 6 }, elevation: 2,
//   },
//   earnHeroTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
//   eyebrow: { fontSize: 10, fontWeight: '800', letterSpacing: 1.3 },
//   earnBadge: {
//     flexDirection: 'row', alignItems: 'center', gap: 4,
//     paddingHorizontal: 7, paddingVertical: 3, borderRadius: 999,
//   },
//   earnBadgeText: { fontSize: 9, fontWeight: '800', letterSpacing: 0.6 },
//   earnNumber: { fontSize: 34, fontWeight: '800', letterSpacing: -1.2, marginTop: 8, marginBottom: 16 },
//   earnStats: {
//     flexDirection: 'row', alignItems: 'center',
//     borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 14,
//   },
//   earnStatItem: { flex: 1, gap: 3 },
//   earnStatDivider: { width: StyleSheet.hairlineWidth, height: 26, marginHorizontal: 8 },
//   earnStatLabel: { fontSize: 10.5, fontWeight: '600', letterSpacing: 0.1 },
//   earnStatValue: { fontSize: 14, fontWeight: '800', letterSpacing: -0.3 },

//   primaryCard: {
//     marginHorizontal: 20, marginTop: 14, borderRadius: 18,
//     padding: 16, flexDirection: 'row', alignItems: 'center', gap: 12,
//   },
//   primaryLeft: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 },
//   primaryIcon: {
//     width: 42, height: 42, borderRadius: 12,
//     alignItems: 'center', justifyContent: 'center',
//   },
//   primaryTitle: { color: '#fff', fontSize: 15, fontWeight: '800', letterSpacing: -0.2 },
//   primarySub: { color: 'rgba(255,255,255,0.85)', fontSize: 11.5, fontWeight: '600' },

//   sectionHead: { paddingHorizontal: 20, marginTop: 24, marginBottom: 10 },
//   sectionTitle: { fontSize: 10, fontWeight: '800', letterSpacing: 1.3 },

//   quickGrid: {
//     flexDirection: 'row', flexWrap: 'wrap', gap: 10, paddingHorizontal: 20,
//   },
//   quickCard: {
//     flexBasis: '48%', flexGrow: 1, borderRadius: 16,
//     borderWidth: StyleSheet.hairlineWidth, padding: 14, gap: 12,
//     minHeight: 96, justifyContent: 'space-between',
//   },
//   quickIcon: {
//     width: 34, height: 34, borderRadius: 10,
//     alignItems: 'center', justifyContent: 'center',
//   },
//   quickLabel: { fontSize: 13, fontWeight: '800', letterSpacing: -0.1 },
//   quickSub: { fontSize: 10.5, fontWeight: '600' },
// });



import React, { useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  ScrollView,
  RefreshControl,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AppHeader from '../../src/components/AppHeader';
import { useAuth } from '../../src/providers/AuthProvider';
import { useAppTheme } from '../../src/theme/ThemeProvider';
import { useAsync } from '../../src/hooks/useAsync';
import { API } from '../../src/lib/api';
import { formatMoney } from '../../src/lib/format';

export default function ProHome() {
  const r = useRouter();
  const { colors: C, isDark } = useAppTheme();
  const insets = useSafeAreaInsets();
  const { profile, refreshProfile } = useAuth();

  const fetchSummary = useCallback(async () => {
    const [earnings, bids, jobs] = await Promise.all([
      API.earnings?.summary?.().then((x) => x.data || {}).catch(() => ({})),
      API.bids?.list?.().then((x) => x.data || []).catch(() => []),
      API.jobs?.list?.({ status: 'open' }).then((x) => x.data || []).catch(() => []),
    ]);
    return {
      earnings: earnings || {},
      bids: bids || [],
      openJobsCount: Array.isArray(jobs) ? jobs.length : 0,
    };
  }, []);

  const { data, refreshing, refresh } = useAsync(fetchSummary, []);

  // Pull-to-refresh pulls BOTH the summary and the user profile
  const onRefresh = useCallback(async () => {
    try {
      await Promise.all([refresh(), refreshProfile?.()]);
    } catch (e) {
      // swallow — individual fetches already catch internally
    }
  }, [refresh, refreshProfile]);

  const verification = useMemo(() => {
    const s = (profile?.verification_status || 'unverified').toLowerCase();
    if (s === 'approved' || s === 'verified') return null;
    if (s === 'rejected')
      return { tone: 'danger', icon: 'alert-circle', title: 'Verification failed',
        blurb: 'Your documents were rejected. Fix and resubmit to keep receiving payouts.' };
    if (s === 'pending' || s === 'pending_review' || s === 'in_review')
      return { tone: 'warning', icon: 'time-outline', title: 'Verification in review',
        blurb: 'Usually completes in a few minutes. You can still browse jobs.' };
    return { tone: 'info', icon: 'shield-outline', title: 'Verify to get paid',
      blurb: 'Verified pros win 3× more jobs and receive protected payouts.' };
  }, [profile?.verification_status]);

  const toneColor = verification
    ? { success: C.success, warning: C.warning, danger: C.danger, info: C.info }[verification.tone]
    : C.success;

  const available = data?.earnings?.available ?? 0;
  const pending = data?.earnings?.pending ?? 0;
  const openBids = (data?.bids || []).filter(
    (b) => String(b.status || '').toLowerCase() === 'submitted'
  ).length;
  const openJobs = data?.openJobsCount ?? 0;

  const firstName = profile?.full_name?.split(' ')[0];
  const greeting = firstName ? `Hi, ${firstName}` : 'Welcome back';

  return (
    <View style={[styles.root, { backgroundColor: C.bg }]}>
      <AppHeader
        title="Pro workspace"
        subtitle={greeting.toUpperCase()}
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
        {verification && (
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
              <Ionicons name={verification.icon} size={18} color={toneColor} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[styles.bannerTitle, { color: C.text }]}>{verification.title}</Text>
              <Text style={[styles.bannerBlurb, { color: C.muted }]} numberOfLines={2}>
                {verification.blurb}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={toneColor} />
          </Pressable>
        )}

        {/* ── Earnings hero ── */}
        <Pressable
          onPress={() => r.push('/(tabs-pro)/earnings')}
          accessibilityRole="button"
          style={({ pressed }) => [
            styles.earnHero,
            {
              backgroundColor: C.surface,
              borderColor: C.border,
              opacity: pressed ? 0.96 : 1,
            },
          ]}
        >
          <View style={styles.earnHeroTop}>
            <Text style={[styles.eyebrow, { color: C.muted }]}>AVAILABLE TO PAYOUT</Text>
            <View style={[styles.earnBadge, { backgroundColor: withAlpha(C.success, isDark ? 0.2 : 0.1) }]}>
              <Ionicons name="trending-up" size={11} color={C.success} />
              <Text style={[styles.earnBadgeText, { color: C.success }]}>READY</Text>
            </View>
          </View>

          <Text style={[styles.earnNumber, { color: C.text }]}>{formatMoney(available)}</Text>

          <View style={[styles.earnStats, { borderTopColor: C.border }]}>
            <View style={styles.earnStatItem}>
              <Text style={[styles.earnStatLabel, { color: C.muted }]}>In escrow</Text>
              <Text style={[styles.earnStatValue, { color: C.text }]}>{formatMoney(pending)}</Text>
            </View>
            <View style={[styles.earnStatDivider, { backgroundColor: C.border }]} />
            <View style={styles.earnStatItem}>
              <Text style={[styles.earnStatLabel, { color: C.muted }]}>Active bids</Text>
              <Text style={[styles.earnStatValue, { color: C.text }]}>{openBids}</Text>
            </View>
            <View style={[styles.earnStatDivider, { backgroundColor: C.border }]} />
            <View style={styles.earnStatItem}>
              <Text style={[styles.earnStatLabel, { color: C.muted }]}>Open jobs</Text>
              <Text style={[styles.earnStatValue, { color: C.text }]}>{openJobs}</Text>
            </View>
          </View>
        </Pressable>

        {/* ── Primary CTA ── */}
        <Pressable
          onPress={() => r.push('/(tabs-pro)/jobs-board')}
          accessibilityRole="button"
          style={({ pressed }) => [
            styles.primaryCard,
            {
              backgroundColor: C.primary,
              opacity: pressed ? 0.94 : 1,
              transform: [{ scale: pressed ? 0.995 : 1 }],
              shadowColor: C.primary,
              shadowOpacity: 0.28,
              shadowRadius: 16,
              shadowOffset: { width: 0, height: 10 },
              elevation: 6,
            },
          ]}
        >
          <View style={styles.primaryLeft}>
            <View style={[styles.primaryIcon, { backgroundColor: 'rgba(255,255,255,0.18)' }]}>
              <Ionicons name="briefcase-outline" size={20} color="#fff" />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={styles.primaryTitle}>Browse open jobs</Text>
              <Text style={styles.primarySub}>
                {openJobs > 0
                  ? `${openJobs} matching your skills right now`
                  : 'Send your first bid in under 2 minutes'}
              </Text>
            </View>
          </View>
          <Ionicons name="arrow-forward" size={18} color="#fff" />
        </Pressable>

        {/* ── Quick actions ── */}
        <View style={styles.sectionHead}>
          <Text style={[styles.sectionTitle, { color: C.muted }]}>QUICK ACTIONS</Text>
        </View>

        <View style={styles.quickGrid}>
          <QuickAction C={C} icon="pricetags-outline" label="My bids" sub={`${openBids} active`} onPress={() => r.push('/(tabs-pro)/my-bids')} />
          <QuickAction C={C} icon="chatbubble-ellipses-outline" label="Messages" onPress={() => r.push('/chats')} />
          <QuickAction C={C} icon="cash-outline" label="Earnings" onPress={() => r.push('/(tabs-pro)/earnings')} />
          <QuickAction C={C} icon="card-outline" label="Bank account" onPress={() => r.push('/(tabs-pro)/bank-account')} />
        </View>

        <View style={{ height: 32 }} />
      </ScrollView>
    </View>
  );
}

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

function QuickAction({ C, icon, label, sub, onPress }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.quickCard,
        {
          backgroundColor: C.surface,
          borderColor: C.border,
          opacity: pressed ? 0.9 : 1,
          transform: [{ scale: pressed ? 0.99 : 1 }],
        },
      ]}
    >
      <View style={[styles.quickIcon, { backgroundColor: C.surfaceAlt }]}>
        <Ionicons name={icon} size={18} color={C.primary} />
      </View>
      <View style={{ gap: 2 }}>
        <Text style={[styles.quickLabel, { color: C.text }]}>{label}</Text>
        {sub ? <Text style={[styles.quickSub, { color: C.muted }]}>{sub}</Text> : null}
      </View>
    </Pressable>
  );
}

function withAlpha(hex, alpha) {
  const m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex || '');
  if (!m) return hex;
  return `rgba(${parseInt(m[1], 16)},${parseInt(m[2], 16)},${parseInt(m[3], 16)},${alpha})`;
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { paddingTop: 4 },

  headerActions: { flexDirection: 'row', gap: 8 },
  headerIconBtn: {
    width: 34, height: 34, borderRadius: 10,
    alignItems: 'center', justifyContent: 'center',
  },
  headerDot: {
    position: 'absolute', top: 7, right: 7,
    width: 7, height: 7, borderRadius: 4, borderWidth: 1.5,
  },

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

  earnHero: {
    marginHorizontal: 20, marginTop: 16, padding: 18,
    borderRadius: 20, borderWidth: StyleSheet.hairlineWidth,
    shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 }, elevation: 2,
  },
  earnHeroTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  eyebrow: { fontSize: 10, fontWeight: '800', letterSpacing: 1.3 },
  earnBadge: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    paddingHorizontal: 7, paddingVertical: 3, borderRadius: 999,
  },
  earnBadgeText: { fontSize: 9, fontWeight: '800', letterSpacing: 0.6 },
  earnNumber: { fontSize: 34, fontWeight: '800', letterSpacing: -1.2, marginTop: 8, marginBottom: 16 },
  earnStats: {
    flexDirection: 'row', alignItems: 'center',
    borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 14,
  },
  earnStatItem: { flex: 1, gap: 3 },
  earnStatDivider: { width: StyleSheet.hairlineWidth, height: 26, marginHorizontal: 8 },
  earnStatLabel: { fontSize: 10.5, fontWeight: '600', letterSpacing: 0.1 },
  earnStatValue: { fontSize: 14, fontWeight: '800', letterSpacing: -0.3 },

  primaryCard: {
    marginHorizontal: 20, marginTop: 14, borderRadius: 18,
    padding: 16, flexDirection: 'row', alignItems: 'center', gap: 12,
  },
  primaryLeft: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 },
  primaryIcon: {
    width: 42, height: 42, borderRadius: 12,
    alignItems: 'center', justifyContent: 'center',
  },
  primaryTitle: { color: '#fff', fontSize: 15, fontWeight: '800', letterSpacing: -0.2 },
  primarySub: { color: 'rgba(255,255,255,0.85)', fontSize: 11.5, fontWeight: '600' },

  sectionHead: { paddingHorizontal: 20, marginTop: 24, marginBottom: 10 },
  sectionTitle: { fontSize: 10, fontWeight: '800', letterSpacing: 1.3 },

  quickGrid: {
    flexDirection: 'row', flexWrap: 'wrap', gap: 10, paddingHorizontal: 20,
  },
  quickCard: {
    flexBasis: '48%', flexGrow: 1, borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth, padding: 14, gap: 12,
    minHeight: 96, justifyContent: 'space-between',
  },
  quickIcon: {
    width: 34, height: 34, borderRadius: 10,
    alignItems: 'center', justifyContent: 'center',
  },
  quickLabel: { fontSize: 13, fontWeight: '800', letterSpacing: -0.1 },
  quickSub: { fontSize: 10.5, fontWeight: '600' },
});