import React from 'react';
import { ScrollView, Text, Pressable, View } from 'react-native';
import { Link } from 'expo-router';
import { useAppTheme } from '../../src/theme/ThemeProvider';
import { POLICY_LINKS } from '../../src/legal/policies';

export default function LegalIndexScreen() {
  const { colors: C } = useAppTheme();
  return (
    <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 28, gap: 16, maxWidth: 840, width: '100%', alignSelf: 'center' }} style={{ flex: 1, backgroundColor: C.bg }}>
      <Link href="/" style={{ color: C.primary, fontSize: 13, fontWeight: '700' }}>← Back to HausPro</Link>
      <View style={{ gap: 6 }}>
        <Text style={{ color: C.text, fontSize: 26, fontWeight: '800' }}>Legal & privacy</Text>
        <Text style={{ color: C.textSecondary, fontSize: 14, lineHeight: 21 }}>Review the policies that apply when using HausPro.</Text>
      </View>
      {POLICY_LINKS.map((policy) => (
        <Link key={policy.slug} href={('/legal/' + policy.slug)} asChild>
          <Pressable accessibilityRole="link" style={{ padding: 16, borderRadius: 14, borderWidth: 1, borderColor: C.border, backgroundColor: C.surface, gap: 6 }}>
            <Text style={{ color: C.text, fontSize: 16, fontWeight: '800' }}>{policy.title}</Text>
            <Text style={{ color: C.textSecondary, fontSize: 13, lineHeight: 19 }}>{policy.description}</Text>
            <Text style={{ color: C.primary, fontSize: 12, fontWeight: '700' }}>Read policy →</Text>
          </Pressable>
        </Link>
      ))}
      <Text style={{ color: C.muted, fontSize: 11 }}>Effective date: 25 October 2026</Text>
    </ScrollView>
  );
}
