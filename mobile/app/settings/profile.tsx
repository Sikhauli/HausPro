import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useMutation } from '@tanstack/react-query';
import AppHeader from '../../src/components/AppHeader';
import { useAppTheme } from '../../src/theme/ThemeProvider';
import { useAuth } from '../../src/providers/AuthProvider';
import { typedApi } from '../../src/core/api/client';

const MAX_SKILLS = 20;

export default function ProfileSettings() {
  const { colors: C, radius } = useAppTheme();
  const { user, profile, refresh } = useAuth();
  const [fullName, setFullName] = useState('');
  const [skillsText, setSkillsText] = useState('');

  useEffect(() => {
    setFullName(profile?.fullName || profile?.full_name || '');
    setSkillsText(Array.isArray(profile?.skills) ? profile.skills.join(', ') : '');
  }, [profile?.fullName, profile?.full_name, profile?.skills]);

  const skills = useMemo(
    () => Array.from(new Set(skillsText.split(',').map((skill) => skill.trim()).filter(Boolean))),
    [skillsText],
  );
  const nameLength = fullName.trim().length;
  const tooManySkills = skills.length > MAX_SKILLS;
  const canSave = nameLength >= 2 && nameLength <= 100 && !tooManySkills;

  const mutation = useMutation({
    mutationFn: () => typedApi.profile.update({
      fullName: fullName.trim(),
      skills,
    }),
    onSuccess: async () => {
      await refresh();
      Alert.alert('Profile saved', 'Your personal details have been updated.');
    },
    onError: (error: any) => {
      Alert.alert('Could not save profile', error?.userMessage || error?.message || 'Please try again.');
    },
  });

  const field = {
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: radius.md,
    color: C.text,
    backgroundColor: C.surface,
    padding: 13,
    fontSize: 14,
  } as const;

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <AppHeader title="Personal details" subtitle="ACCOUNT PROFILE" showBack />
      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: 40 }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View
          style={{
            padding: 16,
            borderWidth: 1,
            borderColor: C.border,
            borderRadius: radius.lg,
            backgroundColor: C.surface,
            marginBottom: 20,
          }}
        >
          <Text style={{ color: C.muted, fontSize: 11, fontWeight: '800', letterSpacing: 0.7 }}>
            ACCOUNT EMAIL
          </Text>
          <Text style={{ color: C.text, fontSize: 14, fontWeight: '700', marginTop: 6 }}>
            {user?.email || 'Not provided'}
          </Text>
          <Text style={{ color: C.muted, fontSize: 12, lineHeight: 18, marginTop: 8 }}>
            Email and phone changes require a separate verification process to protect your account.
          </Text>
        </View>

        <Text style={{ color: C.text, fontWeight: '800', marginBottom: 7 }}>Full name</Text>
        <TextInput
          value={fullName}
          onChangeText={setFullName}
          maxLength={100}
          placeholder="Enter your full name"
          placeholderTextColor={C.muted}
          accessibilityLabel="Full name"
          autoCapitalize="words"
          autoCorrect={false}
          returnKeyType="next"
          style={field}
        />
        <Text style={{ color: C.muted, fontSize: 11, marginTop: 6 }}>
          Use the name you want clients and professionals to see.
        </Text>

        <Text style={{ color: C.text, fontWeight: '800', marginTop: 20, marginBottom: 7 }}>
          Skills <Text style={{ color: C.muted, fontWeight: '500' }}>(optional)</Text>
        </Text>
        <TextInput
          value={skillsText}
          onChangeText={setSkillsText}
          maxLength={1200}
          placeholder="e.g. Plumbing, Painting, Carpentry"
          placeholderTextColor={C.muted}
          accessibilityLabel="Skills, separated by commas"
          autoCapitalize="sentences"
          style={[field, { minHeight: 96, textAlignVertical: 'top' }]}
          multiline
        />
        <Text style={{ color: tooManySkills ? C.danger : C.muted, fontSize: 11, marginTop: 6 }}>
          {skills.length} of {MAX_SKILLS} skills
          {tooManySkills ? ' — remove some skills before saving.' : ' · Separate each skill with a comma.'}
        </Text>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Save profile changes"
          accessibilityState={{ disabled: mutation.isPending || !canSave, busy: mutation.isPending }}
          disabled={mutation.isPending || !canSave}
          onPress={() => mutation.mutate()}
          style={{
            marginTop: 24,
            padding: 15,
            borderRadius: radius.md,
            backgroundColor: C.primary,
            alignItems: 'center',
            opacity: mutation.isPending || !canSave ? 0.5 : 1,
          }}
        >
          {mutation.isPending
            ? <ActivityIndicator color="#fff" />
            : <Text style={{ color: '#fff', fontWeight: '900' }}>Save changes</Text>}
        </Pressable>
      </ScrollView>
    </View>
  );
}
