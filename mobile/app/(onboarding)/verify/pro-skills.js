// import React,{useState} from 'react';import {useRouter} from 'expo-router';import {Screen,Field,Card,Button,TextLabel} from '../../../src/components/ui';import {API} from '../../../src/lib/api';
// export default function Skills(){const r=useRouter();const [skills,setSkills]=useState('');const [loading,setLoading]=useState(false);async function go(){setLoading(true);try{await API.verification.submit({skills:skills.split(',').map(s=>s.trim()).filter(Boolean)});r.push('/(onboarding)/verify/review')}finally{setLoading(false)}}return <Screen scroll contentStyle={{justifyContent:'center'}}><TextLabel size="xxl" weight="900">Professional profile</TextLabel><Card style={{gap:14}}><Field label="SKILLS · COMMA SEPARATED" value={skills} onChangeText={setSkills} placeholder="Cleaning, plumbing, electrical"/><Button onPress={go} loading={loading}>SUBMIT VERIFICATION</Button></Card></Screen>}


import React, { useState, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  ScrollView,
  TextInput,
  KeyboardAvoidingView,
  Platform,
  useWindowDimensions,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { API } from '../../../src/lib/api';
import { useAppTheme } from '../../../src/theme/ThemeProvider';
import { Hero, StickyCTA, ErrorBox, styles as S, withAlpha } from '../../../src/components/verify/_kit.js';

const SUGGESTIONS = [
  'Cleaning', 'Plumbing', 'Electrical', 'Painting',
  'Carpentry', 'Moving', 'Handyman', 'HVAC',
];

export default function Skills() {
  const { colors: C, isDark } = useAppTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();

  const [skills, setSkills] = useState([]);
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const canContinue = useMemo(
    () => skills.length >= 1 && skills.length <= 10 && !loading,
    [skills, loading]
  );

  const add = useCallback((raw) => {
    const value = raw.trim();
    if (!value) return;
    if (value.length > 30) return;
    setSkills((prev) => {
      if (prev.length >= 10) return prev;
      if (prev.some((s) => s.toLowerCase() === value.toLowerCase())) return prev;
      return [...prev, value];
    });
    setDraft('');
    setError('');
  }, []);

  const remove = useCallback((skill) => {
    setSkills((prev) => prev.filter((s) => s !== skill));
  }, []);

  const submit = useCallback(async () => {
    if (!canContinue) return;
    setLoading(true);
    setError('');
    try {
      await API.verification.submit({ skills });
      router.push('/(onboarding)/verify/review');
    } catch (e) {
      setError(e?.userMessage || e?.message || 'Unable to submit. Please try again.');
    } finally {
      setLoading(false);
    }
  }, [canContinue, skills, router]);

  return (
    <View style={[S.root, { backgroundColor: C.background }]}>
      <Hero
        C={C}
        isDark={isDark}
        insets={insets}
        height={height}
        step={4}
        total={5}
        onBack={() => router.back()}
        title="Professional profile"
        subtitle="Add the skills you want to be matched with. You can add more later."
      />

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1 }}
      >
        <ScrollView
          contentContainerStyle={[S.scrollContent, { paddingBottom: insets.bottom + 160 }]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={S.cardsWrap}>
            {/* Selected skills */}
            <View style={[S.card, { backgroundColor: C.surface, borderColor: C.border }]}>
              <View style={styles.headRow}>
                <Text style={[S.sectionLabel, { color: C.muted }]}>YOUR SKILLS</Text>
                <Text style={[styles.count, { color: C.muted }]}>
                  {skills.length}/10
                </Text>
              </View>

              {skills.length === 0 ? (
                <View
                  style={[
                    styles.emptyBox,
                    { backgroundColor: C.surfaceAlt, borderColor: C.border },
                  ]}
                >
                  <Ionicons name="pricetags-outline" size={28} color={C.muted} />
                  <Text style={[styles.emptyText, { color: C.muted }]}>
                    Add at least one skill to continue
                  </Text>
                </View>
              ) : (
                <View style={styles.chipWrap}>
                  {skills.map((s) => (
                    <View
                      key={s}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: withAlpha(C.primary, isDark ? 0.2 : 0.1),
                          borderColor: withAlpha(C.primary, 0.35),
                        },
                      ]}
                    >
                      <Text style={[styles.chipText, { color: C.primary }]}>{s}</Text>
                      <Pressable
                        onPress={() => remove(s)}
                        hitSlop={8}
                        accessibilityRole="button"
                        accessibilityLabel={`Remove ${s}`}
                      >
                        <Ionicons name="close" size={14} color={C.primary} />
                      </Pressable>
                    </View>
                  ))}
                </View>
              )}
            </View>

            {/* Add skill */}
            <View style={[S.card, { backgroundColor: C.surface, borderColor: C.border }]}>
              <Text style={[S.sectionLabel, { color: C.muted }]}>ADD A SKILL</Text>

              <View
                style={[
                  styles.inputWrap,
                  { backgroundColor: C.surfaceAlt, borderColor: C.border },
                ]}
              >
                <Ionicons name="add-circle-outline" size={18} color={C.muted} />
                <TextInput
                  value={draft}
                  onChangeText={setDraft}
                  onSubmitEditing={() => add(draft)}
                  placeholder="Type a skill and press enter"
                  placeholderTextColor={C.muted}
                  maxLength={30}
                  returnKeyType="done"
                  blurOnSubmit={false}
                  style={[styles.input, { color: C.text }]}
                />
                <Pressable
                  onPress={() => add(draft)}
                  disabled={!draft.trim()}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel="Add skill"
                >
                  <Ionicons
                    name="arrow-forward-circle"
                    size={22}
                    color={draft.trim() ? C.primary : C.border}
                  />
                </Pressable>
              </View>

              <Text style={[S.sectionLabel, { color: C.muted, marginTop: 6 }]}>
                POPULAR
              </Text>
              <View style={styles.chipWrap}>
                {SUGGESTIONS.filter(
                  (sug) => !skills.some((s) => s.toLowerCase() === sug.toLowerCase())
                ).map((sug) => (
                  <Pressable
                    key={sug}
                    onPress={() => add(sug)}
                    style={({ pressed }) => [
                      styles.suggestion,
                      {
                        borderColor: C.border,
                        opacity: pressed ? 0.7 : 1,
                      },
                    ]}
                  >
                    <Ionicons name="add" size={13} color={C.primary} />
                    <Text style={[styles.suggestionText, { color: C.text }]}>
                      {sug}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>

            {!!error && <ErrorBox C={C} message={error} />}
          </View>
        </ScrollView>

        <StickyCTA
          C={C}
          insets={insets}
          label="SUBMIT VERIFICATION"
          onPress={submit}
          disabled={!canContinue}
          loading={loading}
          helper={
            skills.length === 0
              ? 'Add at least one skill to continue'
              : `${skills.length} skill${skills.length > 1 ? 's' : ''} selected`
          }
        />
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  headRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  count: { fontSize: 11, fontWeight: '800', letterSpacing: 0.6 },
  emptyBox: {
    padding: 20, borderRadius: 14, alignItems: 'center', gap: 8,
    borderWidth: 1, borderStyle: 'dashed',
  },
  emptyText: { fontSize: 12.5, fontWeight: '600' },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, borderWidth: 1,
  },
  chipText: { fontSize: 12.5, fontWeight: '700' },
  inputWrap: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    paddingHorizontal: 14, height: 50, borderRadius: 14, borderWidth: 1,
  },
  input: { flex: 1, fontSize: 14, fontWeight: '600', paddingVertical: 0 },
  suggestion: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, borderWidth: 1,
  },
  suggestionText: { fontSize: 12.5, fontWeight: '700' },
});