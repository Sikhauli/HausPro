import React, { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import AppHeader from '../../src/components/AppHeader';
import { useAppTheme } from '../../src/theme/ThemeProvider';
import { typedApi } from '../../src/core/api/client';
import { secureSession } from '../../src/core/storage/secureSession';

type Stage = 'verify' | 'setup' | 'enable' | 'recovery';

export default function AdminMfaScreen() {
  const { colors: C, radius } = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [stage, setStage] = useState<Stage>('verify');
  const [password, setPassword] = useState('');
  const [secret, setSecret] = useState('');
  const [code, setCode] = useState('');
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError('');
    setMessage('');
    try { await action(); }
    catch (value) { setError(value instanceof Error ? value.message : 'The request failed. Please try again.'); }
    finally { setBusy(false); }
  };

  const startSetup = () => run(async () => {
    const result = await typedApi.admin.mfaSetup(password);
    setSecret(result.secret);
    setCode('');
    setStage('enable');
    setMessage('Add this secret to your authenticator app, then enter the six-digit code to enable MFA.');
  });

  const enable = () => run(async () => {
    const result = await typedApi.admin.mfaEnable(code.trim());
    setRecoveryCodes(result.recoveryCodes);
    setCode('');
    setStage('recovery');
    setMessage('Save these recovery codes somewhere secure. Each code can be used once.');
  });

  const verify = () => run(async () => {
    const result = await typedApi.admin.mfaVerify(code.trim());
    await secureSession.setAdminMfaToken(result.mfaToken, result.expiresInSeconds);
    await queryClient.invalidateQueries({ queryKey: ['admin'] });
    router.replace('/admin');
  });

  const fieldStyle = {
    borderWidth: 1, borderColor: C.border, borderRadius: radius.md, backgroundColor: C.surface,
    color: C.text, paddingHorizontal: 12, paddingVertical: 12, marginTop: 8,
  } as const;
  const buttonStyle = {
    padding: 13, borderRadius: radius.md, backgroundColor: C.primary, alignItems: 'center' as const,
    opacity: busy ? 0.6 : 1, marginTop: 12,
  };

  return <View style={{ flex: 1, backgroundColor: C.bg }}>
    <AppHeader title="Administrator MFA" subtitle="SECURITY VERIFICATION" showBack />
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 36 }}>
      <View style={{ borderWidth: 1, borderColor: C.border, borderRadius: radius.lg, backgroundColor: C.surface, padding: 16 }}>
        <Text style={{ color: C.text, fontSize: 17, fontWeight: '900' }}>Protect admin operations</Text>
        <Text style={{ color: C.muted, marginTop: 7, lineHeight: 20 }}>
          Use an authenticator app to verify administrator access. Verification unlocks protected admin requests for five minutes on this device.
        </Text>
      </View>

      {stage === 'verify' && <>
        <Text style={{ color: C.text, fontWeight: '800', marginTop: 20 }}>Authenticator or recovery code</Text>
        <TextInput value={code} onChangeText={setCode} placeholder="6-digit code or recovery code" placeholderTextColor={C.muted}
          autoCapitalize="characters" autoCorrect={false} style={fieldStyle} editable={!busy} />
        <Pressable disabled={busy || code.trim().length < 6} onPress={verify} style={buttonStyle}>
          {busy ? <ActivityIndicator color="#FFFFFF" /> : <Text style={{ color: '#FFFFFF', fontWeight: '800' }}>Verify administrator access</Text>}
        </Pressable>
        <Pressable disabled={busy} onPress={() => { setStage('setup'); setPassword(''); setError(''); setMessage(''); }}
          style={{ padding: 12, alignItems: 'center', marginTop: 8 }}>
          <Text style={{ color: C.primary, fontWeight: '800' }}>Set up an authenticator</Text>
        </Pressable>
      </>}

      {stage === 'setup' && <>
        <Text style={{ color: C.text, fontWeight: '800', marginTop: 20 }}>Confirm your password</Text>
        <TextInput value={password} onChangeText={setPassword} placeholder="Current password" placeholderTextColor={C.muted}
          secureTextEntry style={fieldStyle} editable={!busy} autoCapitalize="none" autoCorrect={false} />
        <Pressable disabled={busy || password.length < 8} onPress={startSetup} style={buttonStyle}>
          {busy ? <ActivityIndicator color="#FFFFFF" /> : <Text style={{ color: '#FFFFFF', fontWeight: '800' }}>Generate setup secret</Text>}
        </Pressable>
        <Pressable onPress={() => setStage('verify')} style={{ padding: 12, alignItems: 'center', marginTop: 8 }}>
          <Text style={{ color: C.primary, fontWeight: '800' }}>Back to verification</Text>
        </Pressable>
      </>}

      {stage === 'enable' && <>
        <Text style={{ color: C.text, fontWeight: '800', marginTop: 20 }}>Authenticator secret</Text>
        <Text selectable style={{ color: C.text, fontFamily: 'monospace', letterSpacing: 1.5, padding: 14, marginTop: 8, borderWidth: 1, borderColor: C.border, borderRadius: radius.md }}>
          {secret}
        </Text>
        <Text style={{ color: C.muted, marginTop: 8, lineHeight: 19 }}>
          In your authenticator app, add a time-based one-time password account for HausPro and enter the secret above.
        </Text>
        <Text style={{ color: C.text, fontWeight: '800', marginTop: 16 }}>Six-digit code</Text>
        <TextInput value={code} onChangeText={setCode} placeholder="123456" placeholderTextColor={C.muted}
          keyboardType="number-pad" maxLength={6} style={fieldStyle} editable={!busy} />
        <Pressable disabled={busy || !/^\d{6}$/.test(code)} onPress={enable} style={buttonStyle}>
          {busy ? <ActivityIndicator color="#FFFFFF" /> : <Text style={{ color: '#FFFFFF', fontWeight: '800' }}>Enable MFA</Text>}
        </Pressable>
      </>}

      {stage === 'recovery' && <>
        <Text style={{ color: C.text, fontWeight: '800', marginTop: 20 }}>Save your recovery codes</Text>
        <Text style={{ color: C.muted, marginTop: 6, lineHeight: 19 }}>These codes are shown only once. Store them in a password manager before continuing.</Text>
        <View style={{ borderWidth: 1, borderColor: C.border, borderRadius: radius.md, padding: 14, marginTop: 10 }}>
          {recoveryCodes.map((value) => <Text selectable key={value} style={{ color: C.text, fontFamily: 'monospace', paddingVertical: 3 }}>{value}</Text>)}
        </View>
        <Pressable onPress={() => { setStage('verify'); setCode(''); setMessage('Enter a fresh authenticator code to open the admin dashboard.'); }} style={buttonStyle}>
          <Text style={{ color: '#FFFFFF', fontWeight: '800' }}>I saved the codes — continue</Text>
        </Pressable>
      </>}

      {!!error && <Text accessibilityRole="alert" style={{ color: '#D14343', marginTop: 14, lineHeight: 19 }}>{error}</Text>}
      {!!message && <Text style={{ color: C.muted, marginTop: 14, lineHeight: 19 }}>{message}</Text>}
    </ScrollView>
  </View>;
}
