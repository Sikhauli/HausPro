// app/(auth)/forgot-password.js
import React, {
  useState, useRef, useMemo, useCallback, useEffect,
} from 'react';
import {
  View, Text, Pressable, StyleSheet, ActivityIndicator,
} from 'react-native';
import { Link, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

import { API } from '../../src/lib/api';
import { useAuth } from '../../src/providers/AuthProvider';
import { useAppTheme } from '../../src/theme/ThemeProvider';
import { AuthShell, Field, Button } from '../../src/components/ui';
import { OtpInput } from '../../src/components/ui/OtpInput';
import { ErrorRow, SecureRow } from './login';

const RESEND_COOLDOWN = 30;
const OTP_LENGTH = 6;

export default function ForgotPassword() {
  const { colors: C } = useAppTheme();
  const router = useRouter();
  const { refreshProfile } = useAuth();

  // ── Phase: 'request' | 'verify' | 'reset' | 'done'
  const [phase, setPhase] = useState('request');

  // ── Shared state ──
  const [email, setEmail]       = useState('');
  const [error, setError]       = useState('');
  const [loading, setLoading]   = useState(false);
  const [cooldown, setCooldown] = useState(0);

  // ── OTP state ──
  const [code, setCode] = useState('');
  const [codeError, setCodeError] = useState(false);
  const otpRef = useRef(null);

  // ── Password state ──
  const [password, setPassword]         = useState('');
  const [confirm, setConfirm]           = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [focused, setFocused]           = useState(null);

  /* ──────────────── derived ──────────────── */
  const emailValid = useMemo(
    () => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()),
    [email],
  );
  const strength = useMemo(() => scorePassword(password), [password]);
  const passwordsMatch = password.length > 0 && password === confirm;
  const canSubmitReset =
    strength.score >= 2 && passwordsMatch && !loading;

  /* ──────────────── cooldown tick ──────────────── */
  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown(c => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  /* ──────────────── phase 1: request ──────────────── */
  const requestOtp = useCallback(async () => {
    if (!emailValid || loading) return;
    setLoading(true);
    setError('');
    try {
      await API.auth.requestOtp(email.trim().toLowerCase());
      setPhase('verify');
      setCode('');
      setCodeError(false);
      setCooldown(RESEND_COOLDOWN);
    } catch (e) {
      setError(e?.userMessage || e?.message || 'Unable to send code.');
    } finally {
      setLoading(false);
    }
  }, [emailValid, email, loading]);

  /* ──────────────── phase 2: verify ──────────────── */
  const verifyOtp = useCallback(async (submittedCode) => {
    const c = submittedCode ?? code;
    if (c.length !== OTP_LENGTH || loading) return;
    setLoading(true);
    setError('');
    setCodeError(false);
    try {
      await API.auth.verifyOtp(email.trim().toLowerCase(), c);
      setPhase('reset');
    } catch (e) {
      setCodeError(true);
      setError(e?.userMessage || e?.message || 'Invalid or expired code.');
      // shake-clear the OTP
      setTimeout(() => {
        setCode('');
        otpRef.current?.focus();
      }, 400);
    } finally {
      setLoading(false);
    }
  }, [code, email, loading]);

  const resendOtp = useCallback(async () => {
    if (cooldown > 0 || loading) return;
    setLoading(true);
    setError('');
    try {
      await API.auth.requestOtp(email.trim().toLowerCase());
      setCode('');
      setCodeError(false);
      setCooldown(RESEND_COOLDOWN);
      otpRef.current?.focus();
    } catch (e) {
      setError(e?.userMessage || e?.message || 'Unable to resend.');
    } finally {
      setLoading(false);
    }
  }, [cooldown, email, loading]);

  /* ──────────────── phase 3: reset ──────────────── */
  const resetPassword = useCallback(async () => {
    if (!canSubmitReset) return;
    setLoading(true);
    setError('');
    try {
      await API.auth.resetPasswordWithOtp(
        email.trim().toLowerCase(),
        code,
        password,
      );
      // Optional: auto-sign in
      if (API.auth.signIn) {
        try {
          await API.auth.signIn({ identifier: email.trim().toLowerCase(), password });
          await refreshProfile?.();
        } catch { /* user can log in manually */ }
      }
      setPhase('done');
    } catch (e) {
      setError(e?.userMessage || e?.message || 'Unable to reset password.');
    } finally {
      setLoading(false);
    }
  }, [canSubmitReset, email, code, password, refreshProfile]);

  /* ──────────────── heading copy per phase ──────────────── */
  const heading = {
    request: { title: 'Reset access', sub: 'We’ll send a 6-digit code to your email.' },
    verify:  { title: 'Enter code',  sub: `Sent to ${email}` },
    reset:   { title: 'New password', sub: 'Choose a strong password.' },
    done:    { title: 'All set',      sub: 'Your password has been updated.' },
  }[phase];

  return (
    <AuthShell>
      {/* ── Header ── */}
      <View style={styles.heading}>
        {/* Back button only when not on first step */}
        {phase !== 'request' && phase !== 'done' && (
          <Pressable
            onPress={() => {
              setError('');
              setCodeError(false);
              setCode('');
              setPhase(phase === 'reset' ? 'verify' : 'request');
            }}
            hitSlop={12}
            style={styles.backBtn}
          >
            <Ionicons name="chevron-back" size={18} color={C.muted} />
          </Pressable>
        )}
        <Text style={[styles.title, { color: C.text }]}>{heading.title}</Text>
        <Text style={[styles.subtitle, { color: C.muted }]} numberOfLines={2}>
          {heading.sub}
        </Text>
      </View>

      {/* ── Card ── */}
      <View
        style={[
          styles.card,
          { backgroundColor: C.surface, borderColor: C.border },
        ]}
      >
        {/* ══════════ PHASE: REQUEST ══════════ */}
        {phase === 'request' && (
          <>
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
              returnKeyType="go"
              onSubmitEditing={requestOtp}
              focused={focused === 'email'}
              onFocus={() => setFocused('email')}
              onBlur={() => setFocused(null)}
              rightAccessory={
                email.length > 0 ? (
                  <Ionicons
                    name={emailValid ? 'checkmark-circle' : 'close-circle'}
                    size={16}
                    color={emailValid ? C.success : C.faint}
                  />
                ) : null
              }
              hint="Code expires in 10 minutes."
            />

            {!!error && <ErrorRow message={error} />}

            <Button
              onPress={requestOtp}
              disabled={!emailValid || loading}
              loading={loading}
              icon="arrow-forward"
              iconPosition="right"
            >
              Send code
            </Button>
          </>
        )}

        {/* ══════════ PHASE: VERIFY ══════════ */}
        {phase === 'verify' && (
          <>
            <View style={{ gap: 12 }}>
              <Text style={[styles.sectionLabel, { color: C.muted }]}>
                VERIFICATION CODE
              </Text>

              <OtpInput
                ref={otpRef}
                value={code}
                onChange={(v) => {
                  setCode(v);
                  if (codeError) setCodeError(false);
                  if (error) setError('');
                }}
                onComplete={verifyOtp}
                error={codeError}
                disabled={loading}
              />

              {!!error && (
                <View style={styles.inlineError}>
                  <Ionicons name="alert-circle" size={13} color={C.danger} />
                  <Text style={[styles.inlineErrorText, { color: C.danger }]}>
                    {error}
                  </Text>
                </View>
              )}
            </View>

            <Button
              onPress={() => verifyOtp()}
              disabled={code.length !== OTP_LENGTH || loading}
              loading={loading}
            >
              Verify code
            </Button>

            <View style={styles.resendRow}>
              <Text style={[styles.resendLabel, { color: C.muted }]}>
                Didn’t receive it?
              </Text>
              <Pressable
                onPress={resendOtp}
                disabled={cooldown > 0 || loading}
                hitSlop={8}
              >
                <Text
                  style={[
                    styles.resendAction,
                    { color: cooldown > 0 ? C.faint : C.primary },
                  ]}
                >
                  {cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend code'}
                </Text>
              </Pressable>
            </View>
          </>
        )}

        {/* ══════════ PHASE: RESET ══════════ */}
        {phase === 'reset' && (
          <>
            <Field
              label="NEW PASSWORD"
              icon="lock-closed-outline"
              placeholder="••••••••••••"
              value={password}
              onChangeText={v => { setPassword(v); if (error) setError(''); }}
              secureTextEntry={!showPassword}
              textContentType="newPassword"
              autoComplete="password-new"
              returnKeyType="next"
              focused={focused === 'pw'}
              onFocus={() => setFocused('pw')}
              onBlur={() => setFocused(null)}
              rightAccessory={
                <Pressable onPress={() => setShowPassword(s => !s)} hitSlop={12}>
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
                <Text style={[styles.strengthLabel, { color: strength.color(C) }]}>
                  {strength.label}
                </Text>
              </View>
            )}

            <Field
              label="CONFIRM PASSWORD"
              icon="lock-closed-outline"
              placeholder="••••••••••••"
              value={confirm}
              onChangeText={v => { setConfirm(v); if (error) setError(''); }}
              secureTextEntry={!showPassword}
              returnKeyType="go"
              onSubmitEditing={resetPassword}
              focused={focused === 'confirm'}
              onFocus={() => setFocused('confirm')}
              onBlur={() => setFocused(null)}
              rightAccessory={
                confirm.length > 0 ? (
                  <Ionicons
                    name={passwordsMatch ? 'checkmark-circle' : 'close-circle'}
                    size={16}
                    color={passwordsMatch ? C.success : C.faint}
                  />
                ) : null
              }
            />

            {!!error && <ErrorRow message={error} />}

            <Button
              onPress={resetPassword}
              disabled={!canSubmitReset}
              loading={loading}
            >
              Update password
            </Button>
          </>
        )}

        {/* ══════════ PHASE: DONE ══════════ */}
        {phase === 'done' && (
          <>
            <View style={styles.successRow}>
              <View
                style={[
                  styles.successIcon,
                  { backgroundColor: C.successSoft },
                ]}
              >
                <Ionicons
                  name="checkmark-circle"
                  size={24}
                  color={C.success}
                />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[styles.successTitle, { color: C.text }]}>
                  Password updated
                </Text>
                <Text style={[styles.successSub, { color: C.muted }]}>
                  You can now sign in with your new password.
                </Text>
              </View>
            </View>

            <Button
              onPress={() => router.replace('/(auth)/login')}
              icon="arrow-forward"
              iconPosition="right"
            >
              Back to sign in
            </Button>
          </>
        )}
      </View>

      {/* ── Footer ── */}
      {phase !== 'done' && (
        <View style={styles.footer}>
          <Text style={[styles.footerText, { color: C.muted }]}>
            Remembered it?
          </Text>
          <Link href="/(auth)/login" asChild>
            <Pressable hitSlop={8}>
              <Text style={[styles.footerLink, { color: C.primary }]}>
                {'  '}Back to sign in
              </Text>
            </Pressable>
          </Link>
        </View>
      )}

      <SecureRow />
    </AuthShell>
  );
}

/* ── Password strength (shared with register) ── */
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

/* ── Styles ── */
const styles = StyleSheet.create({
  heading: { alignItems: 'center', marginBottom: 28 },
  backBtn: {
    position: 'absolute',
    left: 0,
    top: 4,
    width: 32,
    height: 32,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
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
    maxWidth: 300,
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

  sectionLabel: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.6,
  },

  inlineError: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 2,
  },
  inlineErrorText: { fontSize: 11.5, fontWeight: '600' },

  resendRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
    marginTop: -2,
  },
  resendLabel: { fontSize: 11.5 },
  resendAction: { fontSize: 11.5, fontWeight: '800' },

  strengthWrap: { gap: 6, marginTop: -10 },
  strengthBars: { flexDirection: 'row', gap: 5 },
  strengthBar: { flex: 1, height: 3, borderRadius: 2 },
  strengthLabel: { fontSize: 10, fontWeight: '700', letterSpacing: 0.4 },

  successRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  successIcon: {
    width: 44,
    height: 44,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  successTitle: { fontSize: 14, fontWeight: '700', letterSpacing: -0.1 },
  successSub: { fontSize: 11.5, fontWeight: '500', lineHeight: 15 },

  footer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 24,
  },
  footerText: { fontSize: 12, fontWeight: '500' },
  footerLink: { fontSize: 12, fontWeight: '800' },
});