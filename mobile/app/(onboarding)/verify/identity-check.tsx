import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator, Alert, Image, Linking, Pressable, ScrollView,
  StyleSheet, Text, TextInput, View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as ImageManipulator from 'expo-image-manipulator';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { API } from '../../../src/lib/api';
import { useAppTheme } from '../../../src/theme/ThemeProvider';

type PhotoKey = 'front' | 'back' | 'selfie';
type PhotoState = Record<PhotoKey, string | null>;

const PHOTO_ITEMS: Array<{key:PhotoKey;title:string;detail:string;icon:keyof typeof Ionicons.glyphMap}> = [
  { key:'front', title:'ID card · front', detail:'Your photo and printed details must be clear.', icon:'card-outline' },
  { key:'back', title:'ID card · back', detail:'Include the full barcode and all four corners.', icon:'scan-outline' },
  { key:'selfie', title:'Live selfie', detail:'Look straight at the camera in even lighting.', icon:'person-circle-outline' },
];

export default function IdentityCheck() {
  const { colors:C, isDark } = useAppTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [idNumber, setIdNumber] = useState('');
  const [photos, setPhotos] = useState<PhotoState>({front:null,back:null,selfie:null});
  const [consent, setConsent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<{documentStatus:string;faceMatchStatus:string;providerApproved:boolean;message:string}|null>(null);

  const complete = useMemo(() => /^\d{13}$/.test(idNumber) && !!photos.front && !!photos.back && !!photos.selfie && consent && !loading, [idNumber, photos, consent, loading]);

  const capture = useCallback(async (key:PhotoKey) => {
    try {
      setError('');
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        Alert.alert('Camera access needed','Allow camera access to securely photograph your identity document.',[
          {text:'Not now',style:'cancel'},
          {text:'Open settings',onPress:()=>Linking.openSettings()},
        ]);
        return;
      }
      const response = await ImagePicker.launchCameraAsync({
        cameraType: key === 'selfie' ? ImagePicker.CameraType.front : ImagePicker.CameraType.back,
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        quality: 0.9,
        allowsEditing: false,
      });
      if (response.canceled || !response.assets?.[0]?.uri) return;
      const normalized = await ImageManipulator.manipulateAsync(
        response.assets[0].uri,
        [{resize:{width:1600}}],
        {compress:0.82,format:ImageManipulator.SaveFormat.JPEG},
      );
      setPhotos((current)=>({...current,[key]:normalized.uri}));
      setResult(null);
    } catch (e:unknown) {
      setError(e instanceof Error ? e.message : 'Could not capture that photo. Please try again.');
    }
  }, []);

  const submit = useCallback(async () => {
    if (!complete) return;
    setLoading(true);
    setError('');
    setResult(null);
    try {
      const response = await API.verification.verifyNow({
        idNumber: idNumber.trim(),
        frontUri: photos.front!,
        backUri: photos.back!,
        selfieUri: photos.selfie!,
      });
      // Show the provider result before the user continues to phone verification.
      setResult(response.data);
    } catch (e:unknown) {
      const message = e && typeof e === 'object' && 'userMessage' in e && typeof e.userMessage === 'string' ? e.userMessage : e instanceof Error ? e.message : 'We could not complete identity checks. Please try again.';
      setError(message);
    } finally {
      setLoading(false);
    }
  }, [complete, idNumber, photos, router]);

  return (
    <View style={[styles.root,{backgroundColor:C.bg}]}>
      <LinearGradient
        colors={isDark ? [C.primary,'#0B1220'] : [C.primary, C.primaryDeep || C.primary]}
        start={{x:0,y:0}} end={{x:1,y:1}}
        style={[styles.hero,{paddingTop:insets.top+14}]}
      >
        <Pressable onPress={()=>router.canGoBack()?router.back():router.replace('/(onboarding)/verification-gate')} style={styles.back} accessibilityRole="button" accessibilityLabel="Go back">
          <Ionicons name="chevron-back" size={21} color="#fff" />
        </Pressable>
        <View style={styles.progressMeta}>
          <Text style={styles.eyebrow}>IDENTITY CHECK</Text>
          <Text style={styles.step}>01 <Text style={{opacity:0.55}}>/ 03</Text></Text>
        </View>
        <Text style={styles.heroTitle}>Let’s verify it’s you.</Text>
        <Text style={styles.heroSubtitle}>Secure identity and document checks powered by VerifyNow.</Text>
        <View style={styles.progressTrack}><View style={styles.progressFill}/></View>
      </LinearGradient>

      <ScrollView contentContainerStyle={[styles.content,{paddingBottom:insets.bottom+150}]} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        <View style={[styles.privacyBanner,{backgroundColor:C.surface,borderColor:C.border}]}>
          <View style={[styles.privacyIcon,{backgroundColor:C.surfaceAlt}]}><Ionicons name="shield-checkmark-outline" size={20} color={C.primary}/></View>
          <View style={{flex:1,gap:3}}>
            <Text style={[styles.privacyTitle,{color:C.text}]}>Private by design</Text>
            <Text style={[styles.privacyCopy,{color:C.muted}]}>Your ID number is sent securely to VerifyNow for this check and is not saved in HausPro’s database.</Text>
          </View>
        </View>

        <View style={[styles.card,{backgroundColor:C.surface,borderColor:C.border}]}>
          <View style={styles.sectionHead}>
            <View style={[styles.number,{backgroundColor:C.surfaceAlt}]}><Text style={[styles.numberText,{color:C.primary}]}>1</Text></View>
            <View style={{flex:1,gap:3}}>
              <Text style={[styles.cardTitle,{color:C.text}]}>South African ID number</Text>
              <Text style={[styles.cardSubtitle,{color:C.muted}]}>Enter the 13 digits printed on your ID.</Text>
            </View>
          </View>
          <TextInput
            value={idNumber}
            onChangeText={(value)=>{setIdNumber(value.replace(/\D/g,'').slice(0,13));setResult(null);}}
            keyboardType="number-pad"
            maxLength={13}
            placeholder="e.g. 8001015009087"
            placeholderTextColor={C.faint || C.muted}
            style={[styles.idInput,{color:C.text,borderColor:C.border,backgroundColor:C.surfaceAlt}]}
            accessibilityLabel="13-digit South African ID number"
            textContentType="none"
          />
          <View style={styles.inputFooter}>
            <Ionicons name={idNumber.length===13?'checkmark-circle':'information-circle-outline'} size={14} color={idNumber.length===13?C.success:C.muted}/>
            <Text style={[styles.inputHint,{color:C.muted}]}>{idNumber.length}/13 digits · Checked before sending</Text>
          </View>
        </View>

        <View style={[styles.card,{backgroundColor:C.surface,borderColor:C.border}]}>
          <View style={styles.sectionHead}>
            <View style={[styles.number,{backgroundColor:C.surfaceAlt}]}><Text style={[styles.numberText,{color:C.primary}]}>2</Text></View>
            <View style={{flex:1,gap:3}}>
              <Text style={[styles.cardTitle,{color:C.text}]}>Capture your documents</Text>
              <Text style={[styles.cardSubtitle,{color:C.muted}]}>Keep the entire card in frame. Avoid glare and blur.</Text>
            </View>
          </View>
          <View style={{gap:10}}>
            {PHOTO_ITEMS.map((item)=> {
              const uri=photos[item.key];
              return (
                <View key={item.key} style={[styles.photoRow,{borderColor:C.border,backgroundColor:C.surfaceAlt}]}>
                  <View style={[styles.photoThumb,{backgroundColor:C.surface,borderColor:C.border}]}>
                    {uri ? <Image source={{uri}} style={styles.photoImage} resizeMode="cover"/> : <Ionicons name={item.icon} size={24} color={C.muted}/>}
                    {uri ? <View style={styles.doneDot}><Ionicons name="checkmark" size={11} color="#fff"/></View> : null}
                  </View>
                  <View style={{flex:1,gap:4}}>
                    <Text style={[styles.photoTitle,{color:C.text}]}>{item.title}</Text>
                    <Text style={[styles.photoDetail,{color:C.muted}]}>{uri?'Photo captured. Retake if unclear.':item.detail}</Text>
                  </View>
                  <Pressable onPress={()=>capture(item.key)} disabled={loading} style={[styles.captureButton,{backgroundColor:C.surface,borderColor:C.border}]} accessibilityRole="button">
                    <Ionicons name={uri?'refresh-outline':'camera-outline'} size={17} color={C.primary}/>
                  </Pressable>
                </View>
              );
            })}
          </View>
        </View>

        <Pressable onPress={()=>setConsent(v=>!v)} style={styles.consentRow} accessibilityRole="checkbox" accessibilityState={{checked:consent}}>
          <View style={[styles.checkbox,{borderColor:consent?C.primary:C.border,backgroundColor:consent?C.primary:'transparent'}]}>
            {consent ? <Ionicons name="checkmark" size={13} color="#fff"/> : null}
          </View>
          <Text style={[styles.consentText,{color:C.muted}]}>I consent to VerifyNow checking my ID document and comparing my selfie against an identity reference photo for verification. I understand these checks process sensitive personal information.</Text>
        </Pressable>

        {error ? <View style={[styles.error,{backgroundColor:C.danger+'14',borderColor:C.danger+'55'}]}><Ionicons name="alert-circle-outline" size={18} color={C.danger}/><Text style={[styles.errorText,{color:C.danger}]}>{error}</Text></View> : null}
        {result ? <View style={[styles.result,{backgroundColor:C.surface,borderColor:C.border}]}><Ionicons name={result.providerApproved?'shield-checkmark-outline':'time-outline'} size={19} color={result.providerApproved?C.success:C.warning}/><View style={{flex:1,gap:3}}><Text style={[styles.cardTitle,{color:C.text}]}>{result.providerApproved?'Identity checks passed':'Additional review required'}</Text><Text style={[styles.cardSubtitle,{color:C.muted}]}>{result.message}</Text></View></View> : null}
        <View style={styles.trust}><Ionicons name="lock-closed-outline" size={14} color={C.muted}/><Text style={[styles.trustText,{color:C.muted}]}>Never send your ID number or photos to anyone in chat. HausPro support will never ask you to share them in messages.</Text></View>
      </ScrollView>

      <View style={[styles.footer,{backgroundColor:C.surface,borderTopColor:C.border,paddingBottom:insets.bottom+12}]}>
        <Pressable onPress={() => result ? router.push('/(onboarding)/verify/phone-otp') : submit()} disabled={!result && !complete} style={[styles.cta,{backgroundColor:(result || complete)?C.primary:C.primary+'55'}]} accessibilityRole="button" accessibilityState={{disabled:!result && !complete,busy:loading}}>
          {loading ? <ActivityIndicator color="#fff"/> : <><Text style={styles.ctaText}>{result ? 'Continue to phone verification' : 'Verify identity'}</Text><Ionicons name="arrow-forward" size={18} color="#fff"/></>}
        </Pressable>
        <Text style={[styles.footerHint,{color:C.muted}]}>Your photos are encrypted in transit and stored privately for verification.</Text>
      </View>
    </View>
  );
}

const styles=StyleSheet.create({
  root:{flex:1},
  hero:{paddingHorizontal:22,paddingBottom:25,borderBottomLeftRadius:25,borderBottomRightRadius:25,overflow:'hidden'},
  back:{width:36,height:36,borderRadius:12,backgroundColor:'rgba(255,255,255,0.15)',alignItems:'center',justifyContent:'center',borderWidth:1,borderColor:'rgba(255,255,255,0.2)'},
  progressMeta:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',marginTop:22},
  eyebrow:{fontSize:10,fontWeight:'800',letterSpacing:1.8,color:'rgba(255,255,255,0.78)'},
  step:{fontSize:12,fontWeight:'800',color:'#fff'},
  heroTitle:{fontSize:27,fontWeight:'800',letterSpacing:-0.7,color:'#fff',marginTop:11},
  heroSubtitle:{fontSize:13,lineHeight:19,color:'rgba(255,255,255,0.82)',marginTop:5,maxWidth:300},
  progressTrack:{height:4,borderRadius:3,backgroundColor:'rgba(255,255,255,0.25)',marginTop:20,overflow:'hidden'},
  progressFill:{height:'100%',width:'33.33%',backgroundColor:'#fff',borderRadius:3},
  content:{paddingHorizontal:18,paddingTop:16,gap:13},
  privacyBanner:{flexDirection:'row',alignItems:'flex-start',gap:11,padding:14,borderRadius:16,borderWidth:1},
  privacyIcon:{width:38,height:38,borderRadius:12,alignItems:'center',justifyContent:'center'},
  privacyTitle:{fontSize:13,fontWeight:'800'},
  privacyCopy:{fontSize:11.5,lineHeight:16},
  card:{padding:15,borderRadius:18,borderWidth:1,gap:14},
  sectionHead:{flexDirection:'row',alignItems:'center',gap:10},
  number:{width:30,height:30,borderRadius:10,alignItems:'center',justifyContent:'center'},
  numberText:{fontSize:13,fontWeight:'900'},
  cardTitle:{fontSize:14,fontWeight:'800',letterSpacing:-0.15},
  cardSubtitle:{fontSize:11.5,lineHeight:16},
  idInput:{height:50,borderWidth:1,borderRadius:13,paddingHorizontal:14,fontSize:16,fontWeight:'700',letterSpacing:1.1},
  inputFooter:{flexDirection:'row',alignItems:'center',gap:6},
  inputHint:{fontSize:10.5,fontWeight:'600'},
  photoRow:{flexDirection:'row',alignItems:'center',gap:10,padding:10,borderWidth:1,borderRadius:14},
  photoThumb:{width:52,height:52,borderRadius:12,borderWidth:1,alignItems:'center',justifyContent:'center',overflow:'hidden'},
  photoImage:{width:'100%',height:'100%'},
  doneDot:{position:'absolute',right:3,bottom:3,width:17,height:17,borderRadius:9,backgroundColor:'#16835D',alignItems:'center',justifyContent:'center',borderWidth:1,borderColor:'#fff'},
  photoTitle:{fontSize:12.5,fontWeight:'800'},
  photoDetail:{fontSize:10.5,lineHeight:14},
  captureButton:{width:38,height:38,borderRadius:12,borderWidth:1,alignItems:'center',justifyContent:'center'},
  consentRow:{flexDirection:'row',alignItems:'flex-start',gap:10,paddingHorizontal:3,paddingVertical:3},
  checkbox:{width:21,height:21,borderRadius:6,borderWidth:1.5,alignItems:'center',justifyContent:'center',marginTop:1},
  consentText:{flex:1,fontSize:11.5,lineHeight:16},
  error:{flexDirection:'row',gap:9,padding:12,borderRadius:12,borderWidth:1,alignItems:'flex-start'},
  errorText:{fontSize:12,lineHeight:17,flex:1},
  result:{flexDirection:'row',alignItems:'flex-start',gap:10,padding:13,borderRadius:13,borderWidth:1},
  trust:{flexDirection:'row',gap:7,alignItems:'flex-start',paddingHorizontal:3},
  trustText:{fontSize:10.5,lineHeight:15,flex:1},
  footer:{paddingTop:12,paddingHorizontal:18,borderTopWidth:1,gap:9},
  cta:{height:52,borderRadius:15,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:9},
  ctaText:{fontSize:14,fontWeight:'800',color:'#fff'},
  footerHint:{fontSize:10.5,textAlign:'center',lineHeight:15},
});
