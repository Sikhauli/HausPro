import React from 'react';
import { Alert, FlatList, Image, Platform, Pressable, Text, View } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTheme } from '../../src/theme/theme';
import { typedApi } from '../../src/core/api/client';
import { ENV } from '../../src/lib/env';

export default function AdminVerifications(){
  const theme=useTheme(); const qc=useQueryClient();
  const q=useQuery({queryKey:['admin','verifications'],queryFn:typedApi.admin.verifications});
  const review=useMutation({mutationFn:({id,status,reason}:{id:string;status:'VERIFIED'|'REJECTED';reason?:string})=>typedApi.admin.reviewVerification(id,status,reason),onSuccess:()=>qc.invalidateQueries({queryKey:['admin','verifications']})});
  const items=q.data??[];
  return <View style={{flex:1,backgroundColor:theme.bg,padding:16}}><Text style={{fontSize:20,fontWeight:'700',color:theme.text,marginBottom:12}}>Verification Queue</Text>
    <FlatList data={items} keyExtractor={(x:any)=>x.id} renderItem={({item}:any)=><View style={{padding:14,borderWidth:1,borderColor:theme.border,borderRadius:12,marginBottom:10,backgroundColor:theme.surface}}>
      <Text style={{color:theme.text,fontWeight:'700'}}>{item.user?.profile?.fullName||item.user?.username||item.user?.email||item.userId}</Text>
      <Text style={{color:theme.muted,marginTop:4}}>{item.status} · {item.phoneVerified?'PHONE VERIFIED':'PHONE NOT VERIFIED'}</Text>
      {(item.assets??[]).length>0?<View style={{flexDirection:'row',gap:8,marginTop:10,flexWrap:'wrap'}}>{(item.assets??[]).map((asset:any)=><View key={asset.id} style={{width:104}}><Image source={{uri:/^https?:\/\//i.test(asset.url)?asset.url:`${ENV.apiUrl.replace(/\/api\/?$/,'')}${asset.url}`}} resizeMode="cover" style={{width:104,height:112,borderRadius:8,backgroundColor:theme.border}}/><Text style={{color:theme.muted,fontSize:10,marginTop:4}}>{asset.kind} DOCUMENT</Text></View>)}</View>:<Text style={{color:theme.muted,fontSize:11,marginTop:8}}>No verification documents uploaded.</Text>}
      <View style={{flexDirection:'row',gap:8,marginTop:12}}>
        <Pressable disabled={review.isPending} onPress={()=>review.mutate({id:item.id,status:'VERIFIED'})} style={{paddingHorizontal:12,paddingVertical:9,borderRadius:9,backgroundColor:theme.primary}}><Text style={{color:'#fff',fontWeight:'700',fontSize:11}}>APPROVE</Text></Pressable>
        <Pressable disabled={review.isPending} onPress={()=>{ if (Platform.OS === 'ios' && typeof Alert.prompt === 'function') { Alert.prompt('Rejection reason','Enter reason',(reason:string)=>{ if (reason?.trim()) review.mutate({id:item.id,status:'REJECTED',reason:reason.trim()}); }); } else { Alert.alert('Rejection reason required','Please enter a rejection reason in the admin web console to complete this review.'); } }} style={{paddingHorizontal:12,paddingVertical:9,borderRadius:9,borderWidth:1,borderColor:theme.border}}><Text style={{color:theme.text,fontWeight:'700',fontSize:11}}>REJECT</Text></Pressable>
      </View>
    </View>} ListEmptyComponent={<Text style={{color:theme.muted}}>Queue is clear.</Text>}/>
  </View>
}
