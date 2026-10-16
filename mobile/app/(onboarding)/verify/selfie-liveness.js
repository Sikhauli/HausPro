// import React,{useState} from 'react';import {useRouter} from 'expo-router';import {Screen,Card,Button,TextLabel} from '../../../src/components/ui';import * as ImagePicker from 'expo-image-picker';import * as ImageManipulator from 'expo-image-manipulator';import {API} from '../../../src/lib/api';
// export default function Selfie(){const r=useRouter();const [uri,setUri]=useState(null);const [loading,setLoading]=useState(false);async function capture(){const p=await ImagePicker.requestCameraPermissionsAsync();if(!p.granted)return;const res=await ImagePicker.launchCameraAsync({cameraType:ImagePicker.CameraType.front,quality:0.8});if(!res.canceled){const out=await ImageManipulator.manipulateAsync(res.assets[0].uri,[{resize:{width:1600}}],{compress:.82,format:ImageManipulator.SaveFormat.JPEG});setUri(out.uri)}}async function next(){setLoading(true);try{await API.verification.uploadPhoto({kind:'selfie',uri});r.push('/(onboarding)/verify/phone-otp')}finally{setLoading(false)}}return <Screen scroll><TextLabel size="xxl" weight="900">Selfie & liveness</TextLabel><Card style={{gap:12}}><TextLabel muted>Camera capture is required. The final liveness decision remains server-side.</TextLabel><Button onPress={capture}>CAPTURE SELFIE</Button><TextLabel>{uri?'Selfie captured.':'No selfie captured.'}</TextLabel><Button onPress={next} disabled={!uri} loading={loading}>CONTINUE</Button></Card></Screen>}


import React, { useState, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  ScrollView,
  ActivityIndicator,
  Image,
  Linking,
  Alert,
  useWindowDimensions,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as ImageManipulator from 'expo-image-manipulator';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { API } from '../../../src/lib/api';
import { useAppTheme } from '../../../src/theme/ThemeProvider';
import {
  Hero,
  StickyCTA,
  ErrorBox,
  TrustLine,
  styles as S,
  withAlpha,
} from '../../../src/components/verify/_kit.js';

const DOS = [
  { icon: 'happy-outline', text: 'Look straight at the camera' },
  { icon: 'sunny-outline', text: 'Bright, even lighting' },
  { icon: 'glasses-outline', text: 'Remove sunglasses, hats, masks' },
];

const DONTS = [
  { icon: 'people-outline', text: 'No other people in frame' },
  { icon: 'image-outline', text: 'No photos of photos' },
  { icon: 'phone-portrait-outline', text: 'No screenshots or filters' },
];

export default function Selfie() {
  const { colors: C, isDark } = useAppTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();

  const [uri, setUri] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [consent, setConsent] = useState(false);

  const canContinue = useMemo(
    () => !!uri && consent && !loading,
    [uri, consent, loading]
  );

  const capture = useCallback(async () => {
    try {
      setError('');
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) {
        Alert.alert(
          'Camera access needed',
          'Enable camera access in Settings to take your selfie.',
          [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Open Settings', onPress: () => Linking.openSettings() },
          ]
        );
        return;
      }
      const res = await ImagePicker.launchCameraAsync({
        cameraType: ImagePicker.CameraType.front,
        quality: 0.9,
        allowsEditing: false,
      });
      if (res.canceled) return;

      const out = await ImageManipulator.manipulateAsync(
        res.assets[0].uri,
        [{ resize: { width: 1600 } }],
        { compress: 0.82, format: ImageManipulator.SaveFormat.JPEG }
      );
      setUri(out.uri);
    } catch (e) {
      setError(e?.message || 'Unable to capture selfie. Please try again.');
    }
  }, []);

  const submit = useCallback(async () => {
    if (!canContinue) return;
    setLoading(true);
    setError('');
    try {
      await API.verification.uploadPhoto({ kind: 'selfie', uri });
      router.push('/(onboarding)/verify/phone-otp');
    } catch (e) {
      setError(e?.userMessage || e?.message || 'Upload failed. Please try again.');
    } finally {
      setLoading(false);
    }
  }, [canContinue, uri, router]);

  return (
    <View style={[S.root, { backgroundColor: C.background }]}>
      <Hero
        C={C}
        isDark={isDark}
        insets={insets}
        height={height}
        step={2}
        total={5}
        onBack={() => router.back()}
        title="Selfie & liveness"
        subtitle="We compare your selfie to your ID. The final decision is made server-side."
      />

      <ScrollView
        contentContainerStyle={[S.scrollContent, { paddingBottom: insets.bottom + 160 }]}
        showsVerticalScrollIndicator={false}
      >
        <View style={S.cardsWrap}>
          {/* Preview + capture */}
          <View style={[S.card, { backgroundColor: C.surface, borderColor: C.border }]}>
            <View
              style={[
                S.preview,
                { backgroundColor: C.surfaceAlt, borderColor: uri ? 'transparent' : C.border },
              ]}
            >
              {uri ? (
                <>
                  <Image source={{ uri }} style={S.previewImg} resizeMode="cover" />
                  <Pressable
                    onPress={() => setUri(null)}
                    hitSlop={10}
                    accessibilityRole="button"
                    accessibilityLabel="Retake selfie"
                    style={[S.removeBtn, { backgroundColor: withAlpha('#000', 0.6) }]}
                  >
                    <Ionicons name="refresh" size={16} color="#fff" />
                  </Pressable>
                </>
              ) : (
                <View style={S.previewEmpty}>
                  <Ionicons name="person-circle-outline" size={48} color={C.muted} />
                  <Text style={[S.previewEmptyText, { color: C.muted }]}>
                    NO SELFIE YET
                  </Text>
                </View>
              )}
            </View>

            <Pressable
              onPress={capture}
              disabled={loading}
              accessibilityRole="button"
              style={({ pressed }) => [
                S.actionBtn,
                { borderColor: C.border, opacity: pressed ? 0.85 : 1 },
              ]}
            >
              <Ionicons name="camera-outline" size={18} color={C.primary} />
              <Text style={[S.actionText, { color: C.primary }]}>
                {uri ? 'Retake selfie' : 'Take selfie'}
              </Text>
            </Pressable>
          </View>

          {/* Do / Don't */}
          <View style={[S.card, { backgroundColor: C.surface, borderColor: C.border }]}>
            <Text style={[S.sectionLabel, { color: C.muted }]}>BEFORE YOU CAPTURE</Text>

            <View style={styles.ddGrid}>
              <View style={styles.ddCol}>
                {DOS.map((d) => (
                  <View key={d.text} style={S.tipRow}>
                    <Ionicons name="checkmark-circle" size={16} color={C.success} />
                    <Text style={[styles.ddText, { color: C.text }]}>{d.text}</Text>
                  </View>
                ))}
              </View>
              <View style={styles.ddCol}>
                {DONTS.map((d) => (
                  <View key={d.text} style={S.tipRow}>
                    <Ionicons name="close-circle" size={16} color={C.danger} />
                    <Text style={[styles.ddText, { color: C.text }]}>{d.text}</Text>
                  </View>
                ))}
              </View>
            </View>
          </View>

          {/* Consent */}
          <Pressable
            onPress={() => setConsent((v) => !v)}
            style={styles.consentRow}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: consent }}
            hitSlop={8}
          >
            <View
              style={[
                styles.checkbox,
                {
                  borderColor: consent ? C.primary : C.border,
                  backgroundColor: consent ? C.primary : 'transparent',
                },
              ]}
            >
              {consent && <Ionicons name="checkmark" size={12} color="#fff" />}
            </View>
            <Text style={[styles.consentText, { color: C.muted }]}>
              I consent to biometric comparison of my selfie against my ID for verification.
            </Text>
          </Pressable>

          <TrustLine C={C} text="Selfie and liveness data may be retained securely under the verification and retention policy." />

          {!!error && <ErrorBox C={C} message={error} />}
        </View>
      </ScrollView>

      <StickyCTA
        C={C}
        insets={insets}
        label="CONTINUE"
        onPress={submit}
        disabled={!canContinue}
        loading={loading}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  ddGrid: { gap: 10 },
  ddCol: { gap: 10 },
  ddText: { fontSize: 12.5, fontWeight: '600', flex: 1 },
  consentRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingHorizontal: 4 },
  checkbox: {
    width: 20, height: 20, borderRadius: 6, borderWidth: 1.5,
    alignItems: 'center', justifyContent: 'center', marginTop: 1,
  },
  consentText: { flex: 1, fontSize: 12, lineHeight: 17 },
});