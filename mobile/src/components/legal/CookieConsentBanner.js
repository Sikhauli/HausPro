import React, { useCallback, useEffect, useState } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Link } from 'expo-router';
import { useAppTheme } from '../../theme/ThemeProvider';

const STORAGE_KEY = '@hauspro/cookie-consent/v1';
const OPEN_EVENT = 'hauspro:open-cookie-preferences';

export function openCookiePreferences() {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    window.dispatchEvent(new Event(OPEN_EVENT));
  }
}

export default function CookieConsentBanner() {
  const { colors: C } = useAppTheme();
  const [choice, setChoice] = useState(null);
  const [visible, setVisible] = useState(false);
  const [customising, setCustomising] = useState(false);
  const [analytics, setAnalytics] = useState(false);
  const [marketing, setMarketing] = useState(false);

  useEffect(() => {
    if (Platform.OS !== 'web') return undefined;
    let active = true;
    AsyncStorage.getItem(STORAGE_KEY).then((raw) => {
      if (!active) return;
      if (raw) {
        try {
          const saved = JSON.parse(raw);
          setChoice(saved);
          setAnalytics(Boolean(saved.analytics));
          setMarketing(Boolean(saved.marketing));
          setVisible(false);
        } catch {
          setVisible(true);
        }
      } else {
        setVisible(true);
      }
    }).catch(() => { if (active) setVisible(true); });

    const reopen = () => { setVisible(true); setCustomising(true); };
    window.addEventListener(OPEN_EVENT, reopen);
    return () => {
      active = false;
      window.removeEventListener(OPEN_EVENT, reopen);
    };
  }, []);

  const save = useCallback(async (next) => {
    const record = { necessary: true, analytics: Boolean(next.analytics), marketing: Boolean(next.marketing), updatedAt: new Date().toISOString(), version: 1 };
    try {
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(record));
      setChoice(record);
      setVisible(false);
      setCustomising(false);
    } catch {
      // Keep the controls visible if the choice could not be persisted.
      setVisible(true);
    }
  }, []);

  if (Platform.OS !== 'web' || !visible) return null;

  const buttonStyle = { minHeight: 40, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 10, alignItems: 'center', justifyContent: 'center' };
  const buttonText = { color: C.text, fontSize: 13, fontWeight: '700' };

  return (
    <View accessibilityRole="dialog" accessibilityLabel="Cookie preferences" style={{ position: 'absolute', left: 12, right: 12, bottom: 12, zIndex: 9999, backgroundColor: C.surface, borderColor: C.borderStrong, borderWidth: 1, borderRadius: 16, padding: 16, gap: 12, shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 18, shadowOffset: { width: 0, height: 6 }, elevation: 8, maxWidth: 760, alignSelf: 'center', width: 'calc(100% - 24px)' }}>
      <View style={{ gap: 5 }}>
        <Text style={{ color: C.text, fontSize: 16, fontWeight: '800' }}>Your privacy choices</Text>
        <Text style={{ color: C.textSecondary, fontSize: 13, lineHeight: 19 }}>HausPro uses essential storage to keep the service secure and remember your choice. Optional analytics and marketing storage stays off unless you allow it.</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
          <Link href="/legal/privacy" style={{ color: C.primary, fontSize: 12, fontWeight: '700' }}>Privacy Policy</Link>
          <Link href="/legal/cookies" style={{ color: C.primary, fontSize: 12, fontWeight: '700' }}>Cookie Policy</Link>
          <Link href="/legal" style={{ color: C.primary, fontSize: 12, fontWeight: '700' }}>All legal policies</Link>
        </View>
      </View>

      {customising ? (
        <View style={{ gap: 10 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={{ color: C.text, fontSize: 13, fontWeight: '700' }}>Essential</Text>
              <Text style={{ color: C.muted, fontSize: 12 }}>Always active for security and core functionality.</Text>
            </View>
            <Text accessibilityLabel="Essential storage always active" style={{ color: C.muted, fontSize: 12 }}>Always on</Text>
          </View>
          {[
            { key: 'analytics', label: 'Analytics', value: analytics, setter: setAnalytics, detail: 'Helps measure usage and improve reliability, if enabled.' },
            { key: 'marketing', label: 'Marketing', value: marketing, setter: setMarketing, detail: 'Supports campaign measurement or advertising, if enabled.' },
          ].map((item) => (
            <Pressable key={item.key} accessibilityRole="checkbox" accessibilityState={{ checked: item.value }} onPress={() => item.setter(!item.value)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 4 }}>
              <View style={{ width: 20, height: 20, borderRadius: 5, borderWidth: 1, borderColor: item.value ? C.primary : C.borderStrong, backgroundColor: item.value ? C.primary : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
                {item.value ? <Text style={{ color: '#fff', fontWeight: '800', fontSize: 13 }}>✓</Text> : null}
              </View>
              <View style={{ flex: 1, gap: 1 }}>
                <Text style={{ color: C.text, fontSize: 13, fontWeight: '700' }}>{item.label}</Text>
                <Text style={{ color: C.muted, fontSize: 12 }}>{item.detail}</Text>
              </View>
            </Pressable>
          ))}
        </View>
      ) : null}

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'flex-end' }}>
        <Pressable accessibilityRole="button" onPress={() => save({ analytics: false, marketing: false })} style={[buttonStyle, { borderWidth: 1, borderColor: C.borderStrong, backgroundColor: C.surface }]}>
          <Text style={buttonText}>Reject optional</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={() => customising ? save({ analytics, marketing }) : setCustomising(true)} style={[buttonStyle, { borderWidth: 1, borderColor: C.borderStrong, backgroundColor: C.surface }]}>
          <Text style={buttonText}>{customising ? 'Save choices' : 'Customise'}</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={() => save({ analytics: true, marketing: true })} style={[buttonStyle, { backgroundColor: C.primary }]}>
          <Text style={[buttonText, { color: '#FFFFFF' }]}>Accept all</Text>
        </Pressable>
      </View>
    </View>
  );
}
