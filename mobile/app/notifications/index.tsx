import React from 'react';
import { FlatList, Pressable, RefreshControl, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTheme } from '../../src/theme/theme';
import { typedApi } from '../../src/core/api/client';
import { queryKeys } from '../../src/core/api/queryKeys';

export default function NotificationsScreen() {
  const router = useRouter();
  const theme = useTheme();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: queryKeys.notifications(), queryFn: () => typedApi.notifications.list() });
  const read = useMutation({ mutationFn: typedApi.notifications.read, onSuccess: () => qc.invalidateQueries({queryKey:queryKeys.notifications()}) });
  const data = q.data?.items ?? [];
  return <View style={{flex:1,backgroundColor:theme.bg,padding:16}}>
    <View style={{flexDirection:'row',justifyContent:'space-between',alignItems:'center',marginBottom:12}}>
      <Text style={{color:theme.text,fontSize:20,fontWeight:'700'}}>Notifications</Text>
      <Pressable onPress={()=>typedApi.notifications.readAll().then(()=>qc.invalidateQueries({queryKey:queryKeys.notifications()}))}><Text style={{color:theme.primary,fontWeight:'700',fontSize:12}}>MARK ALL READ</Text></Pressable>
    </View>
    <FlatList data={data} keyExtractor={(x:any)=>x.id} refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={()=>q.refetch()}/>} renderItem={({item}:any)=><Pressable onPress={async()=>{if(!item.readAt) { try { await read.mutateAsync(item.id); } catch { /* Keep the notification unread when the API request fails. */ } } const chatId=item.chatId || (item.data && typeof item.data==='object' ? (item.data as any).chatId : null); if(chatId) router.push(`/chats/${chatId}`);}} style={{paddingVertical:14,borderBottomWidth:1,borderBottomColor:theme.border,opacity:item.readAt?.8:1}}><Text style={{color:theme.text,fontWeight:item.readAt?'600':'800'}}>{item.title}</Text><Text style={{color:theme.muted,marginTop:4}}>{item.body}</Text></Pressable>} ListEmptyComponent={<Text style={{color:theme.muted}}>{q.isLoading?'Loading…':'No notifications yet.'}</Text>} />
  </View>;
}
