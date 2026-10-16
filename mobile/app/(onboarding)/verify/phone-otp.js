// import React,{useState} from 'react';import {useRouter} from 'expo-router';import {Screen,Field,Card,Button,TextLabel} from '../../../src/components/ui';import {API} from '../../../src/lib/api';
// export default function OTP(){const r=useRouter();const [code,setCode]=useState('');const [loading,setLoading]=useState(false);async function go(){setLoading(true);try{await API.verification.updatePhone({code});r.push('/(onboarding)/verify/pro-skills')}finally{setLoading(false)}}return <Screen scroll contentStyle={{justifyContent:'center'}}><TextLabel size="xxl" weight="900">Verify phone</TextLabel><TextLabel muted style={{marginVertical:8}}>Enter the one-time code sent to your phone.</TextLabel><Card style={{gap:14}}><Field label="OTP" value={code} onChangeText={setCode} keyboardType="number-pad" maxLength={6}/><Button onPress={go} loading={loading}>VERIFY CODE</Button></Card></Screen>}


import React, { useState, useRef, useCallback, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  Pressable,
  ScrollView,
  ActivityIndicator,
  useWindowDimensions,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { API } from '../../../src/lib/api';
import { useAppTheme } from '../../../src/theme/ThemeProvider';
import {
  Hero,
  StickyCTA,
  ErrorBox,
  styles as S,
  withAlpha,
} from '../../../src/components/verify/_kit.js';

const LENGTH = 6;
const RESEND_COOLDOWN = 30;

export default function OTP() {
  const { colors: C, isDark } = useAppTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();

  const [digits, setDigits] = useState(Array(LENGTH).fill(''));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [cooldown, setCooldown] = useState(RESEND_COOLDOWN);
  const inputs = useRef([]);
  const initialOtpRequested = useRef(false);

  const code = digits.join('');
  const filled = code.length === LENGTH;

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  useEffect(() => {
    // Send the first code when the verification screen is opened.
    if (initialOtpRequested.current) return;
    initialOtpRequested.current = true;
    let alive = true;
    API.verification.resendPhoneCode().catch((e) => {
      if (alive) setError(e?.userMessage || e?.message || 'Could not send a verification code. Check your saved phone number and try again.');
    });
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    // focus first box on mount
    const t = setTimeout(() => inputs.current[0]?.focus(), 250);
    return () => clearTimeout(t);
  }, []);

  const onChange = useCallback((text, idx) => {
    setError('');
    // handle paste
    const clean = text.replace(/\D/g, '');
    if (clean.length > 1) {
      const next = [...digits];
      clean.split('').slice(0, LENGTH - idx).forEach((c, i) => {
        next[idx + i] = c;
      });
      setDigits(next);
      const focusIdx = Math.min(idx + clean.length, LENGTH - 1);
      inputs.current[focusIdx]?.focus();
      return;
    }
    const next = [...digits];
    next[idx] = clean;
    setDigits(next);
    if (clean && idx < LENGTH - 1) inputs.current[idx + 1]?.focus();
  }, [digits]);

  const onKeyPress = useCallback((e, idx) => {
    if (e.nativeEvent.key === 'Backspace' && !digits[idx] && idx > 0) {
      inputs.current[idx - 1]?.focus();
    }
  }, [digits]);

  const submit = useCallback(async () => {
    if (!filled || loading) return;
    setLoading(true);
    setError('');
    try {
      await API.verification.updatePhone({ code });
      router.push('/(onboarding)/verify/pro-skills');
    } catch (e) {
      setError(e?.userMessage || e?.message || 'Incorrect code. Please try again.');
      setDigits(Array(LENGTH).fill(''));
      inputs.current[0]?.focus();
    } finally {
      setLoading(false);
    }
  }, [filled, loading, code, router]);

  const resend = useCallback(async () => {
    if (cooldown > 0 || loading) return;
    try {
      await API.verification.resendPhoneCode?.();
      setCooldown(RESEND_COOLDOWN);
      setDigits(Array(LENGTH).fill(''));
      inputs.current[0]?.focus();
    } catch (e) {
      setError(e?.userMessage || e?.message || 'Unable to resend. Try again shortly.');
    }
  }, [cooldown, loading]);

  return (
    <View style={[S.root, { backgroundColor: C.background }]}>
      <Hero
        C={C}
        isDark={isDark}
        insets={insets}
        height={height}
        step={3}
        total={5}
        onBack={() => router.back()}
        title="Verify phone"
        subtitle="Enter the 6-digit code we sent via SMS."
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
            <View style={[S.card, { backgroundColor: C.surface, borderColor: C.border }]}>
              <Text style={[S.sectionLabel, { color: C.muted }]}>ONE-TIME CODE</Text>

              <View style={styles.otpRow}>
                {digits.map((d, i) => {
                  const active = d !== '' || i === digits.findIndex((x) => x === '');
                  return (
                    <TextInput
                      key={i}
                      ref={(el) => (inputs.current[i] = el)}
                      value={d}
                      onChangeText={(t) => onChange(t, i)}
                      onKeyPress={(e) => onKeyPress(e, i)}
                      keyboardType="number-pad"
                      maxLength={LENGTH}
                      textContentType="oneTimeCode"
                      autoComplete={Platform.OS === 'android' ? 'sms-otp' : 'one-time-code'}
                      accessibilityLabel={`Digit ${i + 1}`}
                      style={[
                        styles.otpBox,
                        {
                          backgroundColor: C.surfaceAlt,
                          borderColor: d
                            ? C.primary
                            : active
                            ? withAlpha(C.primary, 0.5)
                            : C.border,
                          color: C.text,
                        },
                      ]}
                    />
                  );
                })}
              </View>

              {!!error && <ErrorBox C={C} message={error} />}

              <View style={styles.resendRow}>
                <Text style={[styles.resendText, { color: C.muted }]}>
                  Didn’t get it?
                </Text>
                <Pressable onPress={resend} disabled={cooldown > 0} hitSlop={8}>
                  <Text
                    style={[
                      styles.resendLink,
                      { color: cooldown > 0 ? C.muted : C.primary },
                    ]}
                  >
                    {cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend code'}
                  </Text>
                </Pressable>
              </View>
            </View>

            <View style={[S.card, { backgroundColor: C.surface, borderColor: C.border }]}>
              <View style={styles.helperRow}>
                <Ionicons name="information-circle-outline" size={16} color={C.muted} />
                <Text style={[styles.helperText, { color: C.muted }]}>
                  Standard SMS rates may apply. Wrong number? Go back and update your phone.
                </Text>
              </View>
            </View>
          </View>
        </ScrollView>

        <StickyCTA
          C={C}
          insets={insets}
          label="VERIFY CODE"
          onPress={submit}
          disabled={!filled}
          loading={loading}
        />
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  otpRow: { flexDirection: 'row', gap: 8, justifyContent: 'space-between' },
  otpBox: {
    flex: 1, height: 58, borderRadius: 14, borderWidth: 1.5,
    textAlign: 'center', fontSize: 22, fontWeight: '800',
  },
  resendRow: { flexDirection: 'row', justifyContent: 'center', gap: 6, marginTop: 4 },
  resendText: { fontSize: 12.5, fontWeight: '600' },
  resendLink: { fontSize: 12.5, fontWeight: '800' },
  helperRow: { flexDirection: 'row', gap: 8, alignItems: 'flex-start' },
  helperText: { flex: 1, fontSize: 12, lineHeight: 17 },
});