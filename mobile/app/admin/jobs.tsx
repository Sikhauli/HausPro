import React from 'react';
import { FlatList, Pressable, Text, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useTheme } from '../../src/theme/theme';
import { typedApi } from '../../src/core/api/client';

export default function AdminJobs(){const theme=useTheme();const router=useRouter();const q=useQuery({queryKey:['admin','jobs'],queryFn:typedApi.admin.jobs});return <View style={{flex:1,backgroundColor:theme.bg,padding:16}}><Text style={{fontSize:20,fontWeight:'700',color:theme.text,marginBottom:12}}>Job Operations</Text><FlatList data={q.data??[]} keyExtractor={(x:any)=>x.id} renderItem={({item}:any)=><Pressable onPress={()=>router.push(`/job/${item.id}`)} style={{padding:14,borderWidth:1,borderColor:theme.border,borderRadius:12,backgroundColor:theme.surface,marginBottom:10}}><View style={{flexDirection:'row',justifyContent:'space-between'}}><Text style={{color:theme.text,fontWeight:'700',flex:1}}>{item.title}</Text><Text style={{color:theme.primary,fontSize:11,fontWeight:'800'}}>{item.status}</Text></View><Text style={{color:theme.muted,marginTop:5}}>{item.location||'No location'} · {item.quotes?.length??0} quotes</Text></Pressable>} ListEmptyComponent={<Text style={{color:theme.muted}}>No jobs found.</Text>}/></View>}
