import React from 'react';
import { ScrollView, Text, View, Pressable } from 'react-native';
import { Link, useLocalSearchParams } from 'expo-router';
import { useAppTheme } from '../../src/theme/ThemeProvider';
import { POLICY_CONTENT } from '../../src/legal/policies';
import { openCookiePreferences } from '../../src/components/legal/CookieConsentBanner';

export default function LegalPolicyScreen() {
  const { policy } = useLocalSearchParams();
  const slug = Array.isArray(policy) ? policy[0] : policy;
  const content = POLICY_CONTENT[slug];
  const { colors: C } = useAppTheme();

  if (!content) {
    return (
      <View style={{ flex: 1, backgroundColor: C.bg, padding: 24, gap: 12 }}>
        <Text style={{ color: C.text, fontSize: 22, fontWeight: '800' }}>Policy not found</Text>
        <Link href="/legal" style={{ color: C.primary }}>View all policies</Link>
      </View>
    );
  }

  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ padding: 20, paddingTop: 28, gap: 18, maxWidth: 840, width: '100%', alignSelf: 'center' }}>
      <Link href="/legal" style={{ color: C.primary, fontSize: 13, fontWeight: '700' }}>← All policies</Link>
      <View style={{ gap: 8 }}>
        <Text style={{ color: C.text, fontSize: 27, fontWeight: '800' }}>{content.title}</Text>
        <Text style={{ color: C.muted, fontSize: 12 }}>Effective date: 25 October 2026</Text>
        <Text style={{ color: C.textSecondary, fontSize: 14, lineHeight: 22 }}>{content.intro}</Text>
      </View>
      {content.sections.map((section) => (
        <View key={section.heading} style={{ gap: 8 }}>
          <Text style={{ color: C.text, fontSize: 16, fontWeight: '800' }}>{section.heading}</Text>
          {section.paragraphs.map((paragraph, index) => <Text key={index} style={{ color: C.textSecondary, fontSize: 13, lineHeight: 21 }}>{paragraph}</Text>)}
        </View>
      ))}
      {slug === 'cookies' ? (
        <Pressable accessibilityRole="button" onPress={openCookiePreferences} style={{ alignSelf: 'flex-start', backgroundColor: C.primary, paddingHorizontal: 16, paddingVertical: 12, borderRadius: 10 }}>
          <Text style={{ color: '#FFFFFF', fontWeight: '800', fontSize: 13 }}>Manage cookie preferences</Text>
        </Pressable>
      ) : null}
      <View style={{ height: 1, backgroundColor: C.border, marginTop: 4 }} />
      <Text style={{ color: C.muted, fontSize: 12, lineHeight: 18 }}>For questions or requests, use the support/contact channel made available in HausPro. These policies should be reviewed against the final operating entity, payment flows and deployed analytics before public launch.</Text>
      <Link href="/legal" style={{ color: C.primary, fontSize: 13, fontWeight: '700' }}>Back to Legal & privacy</Link>
    </ScrollView>
  );
}
