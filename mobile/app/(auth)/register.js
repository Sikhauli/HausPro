// app/(auth)/register.js
import React, { useState, useRef, useMemo, useCallback } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { Link, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

import { API } from '../../src/lib/api';
import { useAuth } from '../../src/providers/AuthProvider';
import { useAppTheme } from '../../src/theme/ThemeProvider';
import { AuthShell, Field, Button } from '../../src/components/ui';
import { ErrorRow, SecureRow } from './login';

export default function Register() {
  const { colors: C } = useAppTheme();
  const router = useRouter();
  const { refreshProfile } = useAuth();
  const phoneRef = useRef(null);
  const passwordRef = useRef(null);

  const [email, setEmail]       = useState('');
  const [phone, setPhone]       = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading]   = useState(false);
  const [error, setError]       = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [focused, setFocused]   = useState(null);
  const [agreed, setAgreed]     = useState(false);

  const emailValid = useMemo(
    () => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()),
    [email],
  );
  const phoneValid = useMemo(() => {
    const d = phone.replace(/\D/g, '');
    return d.length >= 7 && d.length <= 15;
  }, [phone]);
  const strength = useMemo(() => scorePassword(password), [password]);

  const canSubmit =
    emailValid && phoneValid && strength.score >= 2 && agreed && !loading;

  const submit = useCallback(async () => {
    if (!canSubmit) return;
    setLoading(true);
    setError('');
    try {
      await API.auth.signUp({
        email: email.trim().toLowerCase(),
        password,
        phone: phone.trim(),
      });
      await refreshProfile();
      router.replace('/(onboarding)/role');
    } catch (e) {
      setError(e?.userMessage || e?.message || 'Unable to create account.');
    } finally {
      setLoading(false);
    }
  }, [canSubmit, email, password, phone, router, refreshProfile]);

  return (
    <AuthShell>
      <View style={styles.heading}>
        <Text style={[styles.title, { color: C.text }]}>Create account</Text>
        <Text style={[styles.subtitle, { color: C.muted }]}>
          Manage your account
        </Text>
      </View>

      <View
        style={[
          styles.card,
          { backgroundColor: C.surface, borderColor: C.border },
        ]}
      >
        <Field
          label="EMAIL"
          icon="mail-outline"
          placeholder="you@company.com"
          value={email}
          onChangeText={v => { setEmail(v); if (error) setError(''); }}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="email-address"
          textContentType="emailAddress"
          autoComplete="email"
          returnKeyType="next"
          onSubmitEditing={() => phoneRef.current?.focus()}
          focused={focused === 'email'}
          onFocus={() => setFocused('email')}
          onBlur={() => setFocused(null)}
        />

        <Field
          ref={phoneRef}
          label="PHONE"
          icon="call-outline"
          placeholder="+27 82 000 0000"
          value={phone}
          onChangeText={v => { setPhone(v); if (error) setError(''); }}
          keyboardType="phone-pad"
          textContentType="telephoneNumber"
          autoComplete="tel"
          returnKeyType="next"
          onSubmitEditing={() => passwordRef.current?.focus()}
          focused={focused === 'phone'}
          onFocus={() => setFocused('phone')}
          onBlur={() => setFocused(null)}
        />

        <Field
          ref={passwordRef}
          label="PASSWORD"
          icon="lock-closed-outline"
          placeholder="••••••••••••"
          value={password}
          onChangeText={v => { setPassword(v); if (error) setError(''); }}
          secureTextEntry={!showPassword}
          textContentType="newPassword"
          autoComplete="password-new"
          returnKeyType="go"
          onSubmitEditing={submit}
          focused={focused === 'pw'}
          onFocus={() => setFocused('pw')}
          onBlur={() => setFocused(null)}
          rightAccessory={
            <Pressable
              onPress={() => setShowPassword(s => !s)}
              hitSlop={12}
              accessibilityRole="button"
              accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
            >
              <Ionicons
                name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                size={17}
                color={C.muted}
              />
            </Pressable>
          }
        />

        {password.length > 0 && (
          <View style={styles.strengthWrap}>
            <View style={styles.strengthBars}>
              {[0, 1, 2, 3].map(i => (
                <View
                  key={i}
                  style={[
                    styles.strengthBar,
                    {
                      backgroundColor:
                        i < strength.score ? strength.color(C) : C.border,
                    },
                  ]}
                />
              ))}
            </View>
            <Text
              style={[
                styles.strengthLabel,
                { color: strength.color(C) },
              ]}
            >
              {strength.label}
            </Text>
          </View>
        )}

        <Pressable
          onPress={() => setAgreed(v => !v)}
          style={styles.termsRow}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: agreed }}
          hitSlop={6}
        >
          <View
            style={[
              styles.checkbox,
              {
                borderColor: agreed ? C.primary : C.borderStrong,
                backgroundColor: agreed ? C.primary : 'transparent',
              },
            ]}
          >
            {agreed && <Ionicons name="checkmark" size={11} color="#fff" />}
          </View>
          <Text style={[styles.termsText, { color: C.muted }]}>
            I agree to the{' '}
            <Text style={{ color: C.primary, fontWeight: '700' }}>Terms</Text>
            {' '}and{' '}
            <Text style={{ color: C.primary, fontWeight: '700' }}>Privacy Policy</Text>.
          </Text>
        </Pressable>

        {!!error && <ErrorRow message={error} />}

        <Button
          onPress={submit}
          disabled={!canSubmit}
          loading={loading}
        >
          Sign up
        </Button>
      </View>

      <View style={styles.footer}>
        <Text style={[styles.footerText, { color: C.muted }]}>
          Already have an account?
        </Text>
        <Link href="/(auth)/login" asChild>
          <Pressable hitSlop={8}>
            <Text style={[styles.footerLink, { color: C.primary }]}>
              {'  '}Log in
            </Text>
          </Pressable>
        </Link>
      </View>

      <SecureRow />
    </AuthShell>
  );
}

/* ── Password strength ── */
function scorePassword(pw) {
  if (!pw) return { score: 0, label: '', color: () => '#4A5368' };
  let s = 0;
  if (pw.length >= 8) s++;
  if (pw.length >= 12) s++;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) s++;
  if (/\d/.test(pw)) s++;
  if (/[^A-Za-z0-9]/.test(pw)) s++;
  if (s <= 1) return { score: 1, label: 'Weak',   color: C => C.danger };
  if (s <= 3) return { score: 2, label: 'Fair',   color: C => C.warning };
  if (s <= 4) return { score: 3, label: 'Good',   color: C => C.success };
  return       { score: 4, label: 'Strong', color: C => C.success };
}

const styles = StyleSheet.create({
  heading: { alignItems: 'center', marginBottom: 28 },
  title: {
    fontSize: 30,
    fontWeight: '800',
    letterSpacing: -0.9,
    lineHeight: 34,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 12.5,
    fontWeight: '500',
    marginTop: 8,
    textAlign: 'center',
  },

  card: {
    padding: 20,
    gap: 18,
    borderRadius: 22,
    borderWidth: StyleSheet.hairlineWidth,
    shadowColor: '#000',
    shadowOpacity: 0.35,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 12 },
    elevation: 8,
  },

  strengthWrap: { gap: 6, marginTop: -8 },
  strengthBars: { flexDirection: 'row', gap: 5 },
  strengthBar: { flex: 1, height: 3, borderRadius: 2 },
  strengthLabel: { fontSize: 10, fontWeight: '700', letterSpacing: 0.4 },

  termsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 2,
  },
  checkbox: {
    width: 18,
    height: 18,
    borderRadius: 5,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  termsText: { flex: 1, fontSize: 11.5, lineHeight: 16 },

  footer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 24,
  },
  footerText: { fontSize: 12, fontWeight: '500' },
  footerLink: { fontSize: 12, fontWeight: '800' },
});