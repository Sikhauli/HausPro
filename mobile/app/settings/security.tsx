import React, { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import AppHeader from '../../src/components/AppHeader';
import { useAppTheme } from '../../src/theme/ThemeProvider';
import { useAuth } from '../../src/providers/AuthProvider';

export default function SecuritySettings(){
 const {colors:C,radius}=useAppTheme();const r=useRouter();const {user,signOut}=useAuth();const [busy,setBusy]=useState(false);
 const reset=()=>r.push('/(auth)/forgot-password');
 const doSignOut=()=>Alert.alert('Sign out of Haus Pro?', 'You will need to sign in again to continue.',[{text:'Cancel',style:'cancel'},{text:'Sign out',style:'destructive',onPress:async()=>{setBusy(true);try{await signOut();r.replace('/(auth)/login')}finally{setBusy(false)}}}]);
 const action=(icon:any,title:string,description:string,onPress:()=>void)=> <Pressable onPress={onPress} style={{flexDirection:'row',alignItems:'center',gap:12,padding:15,borderWidth:1,borderColor:C.border,borderRadius:radius.md,backgroundColor:C.surface,marginBottom:10}}><Ionicons name={icon} size={21} color={C.primary}/><View style={{flex:1}}><Text style={{color:C.text,fontWeight:'800'}}>{title}</Text><Text style={{color:C.muted,fontSize:12,marginTop:4,lineHeight:17}}>{description}</Text></View><Ionicons name="chevron-forward" size={17} color={C.muted}/></Pressable>;
 return <View style={{flex:1,backgroundColor:C.bg}}><AppHeader title="Privacy & security" subtitle="ACCOUNT SECURITY" showBack/><View style={{padding:16}}><View style={{padding:15,borderRadius:radius.lg,backgroundColor:C.surface,borderWidth:1,borderColor:C.border,marginBottom:16}}><Text style={{color:C.text,fontWeight:'900',fontSize:15}}>Signed-in account</Text><Text style={{color:C.muted,marginTop:5}}>{user?.email||'Current account'}</Text><Text style={{color:C.muted,fontSize:12,lineHeight:18,marginTop:8}}>Haus Pro uses authenticated sessions. Never share your password or one-time verification codes with anyone, including support.</Text></View>{action('key-outline','Reset password','Verify your identity and set a new password',reset)}{action('phone-portrait-outline','Manage active sessions','Review and revoke sessions on other devices',()=>r.push('/settings/sessions'))}{action('log-out-outline','Sign out','End the current session on this device',doSignOut)}{busy&&<ActivityIndicator color={C.primary} style={{marginTop:12}}/>}<Text style={{color:C.muted,fontSize:11,lineHeight:17,marginTop:8}}>You can revoke an individual session from the active sessions screen. If you suspect account compromise, also reset your password.</Text></View></View>
}
