// app/(auth)/login.js
import React, { useState, useRef, useMemo, useCallback } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { Link, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

import { API } from '../../src/lib/api';
import { useAuth } from '../../src/providers/AuthProvider';
import { useAppTheme } from '../../src/theme/ThemeProvider';
import { AuthShell, Field, Button } from '../../src/components/ui';

export default function Login() {
  const { colors: C, type } = useAppTheme();
  const router = useRouter();
  const { refreshProfile } = useAuth();
  const passwordRef = useRef(null);

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword]     = useState('');
  const [loading, setLoading]       = useState(false);
  const [error, setError]           = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [focused, setFocused]       = useState(null);

  const canSubmit = useMemo(
    () => identifier.trim().length > 0 && password.length >= 1 && !loading,
    [identifier, password, loading],
  );

  const submit = useCallback(async () => {
    if (!canSubmit) return;
    setLoading(true);
    setError('');
    try {
      await API.auth.signIn({ identifier: identifier.trim(), password });
      await refreshProfile();
      router.replace('/');
    } catch (e) {
      setError(e?.userMessage || e?.message || 'Unable to sign in.');
    } finally {
      setLoading(false);
    }
  }, [canSubmit, identifier, password, router, refreshProfile]);

  return (
    <AuthShell>
      {/* ── Heading ── */}
      <View style={styles.heading}>
        <Text style={[styles.title, { color: C.text }]}>Welcome back</Text>
        <Text style={[styles.subtitle, { color: C.muted }]}>
          Sign in to continue
        </Text>
      </View>

      {/* ── Card ── */}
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
          value={identifier}
          onChangeText={v => { setIdentifier(v); if (error) setError(''); }}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="email-address"
          textContentType="username"
          autoComplete="username"
          returnKeyType="next"
          onSubmitEditing={() => passwordRef.current?.focus()}
          focused={focused === 'id'}
          onFocus={() => setFocused('id')}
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
          textContentType="password"
          autoComplete="password"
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

        {!!error && <ErrorRow message={error} />}

        <Button
          onPress={submit}
          disabled={!canSubmit}
          loading={loading}
        >
          Log in
        </Button>

        <Link href="/(auth)/forgot-password" asChild>
          <Pressable hitSlop={8} style={styles.forgotBtn}>
            <Text style={[styles.forgotText, { color: C.primary }]}>
              Forgot password?
            </Text>
          </Pressable>
        </Link>
      </View>

      {/* ── Footer ── */}
      <View style={styles.footer}>
        <Text style={[styles.footerText, { color: C.muted }]}>
          New to Haus?
        </Text>
        <Link href="/(auth)/register" asChild>
          <Pressable hitSlop={8}>
            <Text style={[styles.footerLink, { color: C.primary }]}>
              {'  '}Create account
            </Text>
          </Pressable>
        </Link>
      </View>

      <SecureRow />
    </AuthShell>
  );
}

/* ── Shared tiny bits ── */
export function ErrorRow({ message }) {
  const { colors: C } = useAppTheme();
  return (
    <View
      accessibilityLiveRegion="polite"
      style={[styles.errorRow, { backgroundColor: C.dangerSoft }]}
    >
      <Ionicons name="alert-circle" size={14} color={C.danger} />
      <Text style={[styles.errorText, { color: C.danger }]}>{message}</Text>
    </View>
  );
}

export function SecureRow() {
  const { colors: C } = useAppTheme();
  return (
    <View style={styles.secureRow}>
      <Ionicons name="lock-closed" size={10} color={C.faint} />
      <Text style={[styles.secureText, { color: C.faint }]}>
        Secure · Encrypted
      </Text>
    </View>
  );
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

  forgotBtn: { alignSelf: 'center', paddingVertical: 4 },
  forgotText: { fontSize: 12, fontWeight: '700' },

  errorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    borderRadius: 10,
  },
  errorText: { fontSize: 11.5, fontWeight: '600', flex: 1 },

  footer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 24,
  },
  footerText: { fontSize: 12, fontWeight: '500' },
  footerLink: { fontSize: 12, fontWeight: '800' },

  secureRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
    marginTop: 20,
  },
  secureText: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.6,
  },
});