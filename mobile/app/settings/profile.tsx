import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useMutation } from '@tanstack/react-query';
import AppHeader from '../../src/components/AppHeader';
import { useAppTheme } from '../../src/theme/ThemeProvider';
import { useAuth } from '../../src/providers/AuthProvider';
import { typedApi } from '../../src/core/api/client';
export default function ProfileSettings(){
 const {colors:C,radius}=useAppTheme();const {user,profile,refresh}=useAuth();const [fullName,setFullName]=useState('');const [skillsText,setSkillsText]=useState('');
 useEffect(()=>{setFullName(profile?.fullName||profile?.full_name||'');setSkillsText(Array.isArray(profile?.skills)?profile.skills.join(', '):'')},[profile?.fullName,profile?.full_name,profile?.skills]);
 const mutation=useMutation({mutationFn:()=>typedApi.profile.update({fullName:fullName.trim(),skills:skillsText.split(',').map(s=>s.trim()).filter(Boolean)}),onSuccess:async()=>{await refresh();Alert.alert('Profile saved','Your personal details have been updated.')},onError:(e:any)=>Alert.alert('Could not save profile',e?.message||'Please try again.')});
 const field={borderWidth:1,borderColor:C.border,borderRadius:radius.md,color:C.text,backgroundColor:C.surface,padding:13,fontSize:14} as const;
 return <View style={{flex:1,backgroundColor:C.bg}}><AppHeader title="Personal details" subtitle="ACCOUNT PROFILE" showBack/><ScrollView contentContainerStyle={{padding:16,paddingBottom:40}} keyboardShouldPersistTaps="handled"><View style={{padding:15,borderWidth:1,borderColor:C.border,borderRadius:radius.lg,backgroundColor:C.surface,marginBottom:16}}><Text style={{color:C.muted,fontSize:11,fontWeight:'800'}}>ACCOUNT EMAIL</Text><Text style={{color:C.text,fontSize:14,fontWeight:'700',marginTop:5}}>{user?.email||'Not provided'}</Text><Text style={{color:C.muted,fontSize:12,marginTop:8}}>Email and phone are not editable here because changes require a separate verification flow.</Text></View>
 <Text style={{color:C.text,fontWeight:'800',marginBottom:7}}>Full name</Text><TextInput value={fullName} onChangeText={setFullName} maxLength={100} placeholder="Enter your full name" placeholderTextColor={C.muted} style={field}/>
 <Text style={{color:C.text,fontWeight:'800',marginTop:16,marginBottom:7}}>Skills (optional)</Text><TextInput value={skillsText} onChangeText={setSkillsText} maxLength={1200} placeholder="e.g. Plumbing, Painting, Carpentry" placeholderTextColor={C.muted} style={[field,{minHeight:90,textAlignVertical:'top'}]} multiline/><Text style={{color:C.muted,fontSize:11,marginTop:6}}>Separate skills with commas. Up to 20 skills are saved.</Text>
 <Pressable disabled={mutation.isPending||fullName.trim().length<2} onPress={()=>mutation.mutate()} style={{marginTop:22,padding:15,borderRadius:radius.md,backgroundColor:C.primary,alignItems:'center',opacity:mutation.isPending||fullName.trim().length<2?0.5:1}}>{mutation.isPending?<ActivityIndicator color="#fff"/>:<Text style={{color:'#fff',fontWeight:'900'}}>Save changes</Text>}</Pressable>
 </ScrollView></View>
}
