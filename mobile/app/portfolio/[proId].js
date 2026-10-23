import React, { useState, useCallback, useMemo } from 'react';
import {
  View, Text, StyleSheet, ScrollView, Pressable, Image, Alert,
  ActivityIndicator, TextInput, RefreshControl,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';

import AppHeader from '../../src/components/AppHeader';
import { Button } from '../../src/components/ui';
import { API } from '../../src/lib/api';
import { useAsync } from '../../src/hooks/useAsync';
import { useMutationQueue } from '../../src/hooks/useMutationQueue';
import { useAuth } from '../../src/providers/AuthProvider';
import { useAppTheme } from '../../src/theme/ThemeProvider';
import { withAlpha } from '../../src/lib/color';

const MAX_ITEMS = 24;

export default function ProPortfolio() {
  const { proId } = useLocalSearchParams();
  const r = useRouter();
  const { user } = useAuth();
  const { colors: C, radius, isDark } = useAppTheme();
  const insets = useSafeAreaInsets();
  const mutate = useMutationQueue();

  const isOwner = user?.id === proId;

  /* ── add-item form (owner only) ── */
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [picked, setPicked] = useState(null); // { uri, mimeType }
  const [adding, setAdding] = useState(false);
  const [formError, setFormError] = useState('');

  const titleValid = title.trim().length >= 2 && title.trim().length <= 80;

  const canAdd = titleValid && !!picked && !adding && !formError;

  const load = useCallback(async () => {
    const res = isOwner ? await API.portfolio.mine() : await API.portfolio.forPro(proId);
    return res.data;
  }, [isOwner, proId]);

  const { data, loading, refreshing, error, refresh } = useAsync(load, [load]);

  const items = data?.items || [];
  const pro = data?.pro || { id: proId, fullName: null, username: null };
  const proName = pro.fullName || pro.username || 'Professional';

  const pickImage = useCallback(async () => {
    setFormError('');
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        setFormError('Photo access is required to add portfolio images.');
        return;
      }
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsMultipleSelection: false,
        quality: 0.85,
      });
      if (!res.canceled && res.assets?.[0]?.uri) {
        setPicked({
          uri: res.assets[0].uri,
          mimeType: res.assets[0].mimeType || 'image/jpeg',
        });
      }
    } catch {
      setFormError('Could not open the photo picker. Please try again.');
    }
  }, []);

  const addItem = useCallback(async () => {
    if (!canAdd) return;
    setAdding(true);
    setFormError('');
    try {
      const payload = {
        title: title.trim(),
        description: description.trim() ? description.trim() : undefined,
        uri: picked.uri,
        mimeType: picked.mimeType,
      };
      const result = await mutate({
        scope: 'portfolio.add',
        payload,
        execute: (p) => API.portfolio.add(p),
      });
      if (result?.queued) {
        setTitle('');
        setDescription('');
        setPicked(null);
        setFormError('You are offline — this item was queued and will upload when you reconnect.');
        return;
      }
      setTitle('');
      setDescription('');
      setPicked(null);
      await refresh();
    } catch (e) {
      setFormError(e?.userMessage || e?.message || 'Could not add this item. Please try again.');
    } finally {
      setAdding(false);
    }
  }, [canAdd, title, description, picked, mutate, refresh]);

  const confirmRemove = useCallback(
    (item) =>
      Alert.alert(
        'Remove this item?',
        `"${item.title}" will be removed from your portfolio.`,
        [
          { text: 'Keep', style: 'cancel' },
          {
            text: 'Remove',
            style: 'destructive',
            onPress: async () => {
              try {
                const result = await mutate({
                  scope: 'portfolio.remove',
                  payload: { id: item.id },
                  execute: (p) => API.portfolio.remove(p.id),
                });
                if (result?.queued) {
                  Alert.alert('Queued offline', 'This item will be removed when you reconnect.');
                }
                await refresh();
              } catch (e) {
                Alert.alert('Could not remove item', e?.userMessage || e?.message || 'Please try again.');
              }
            },
          },
        ]
      ),
    [mutate, refresh]
  );

  const headerSubtitle = useMemo(
    () => (isOwner ? 'Your work showcase' : `${proName}'s work showcase`),
    [isOwner, proName]
  );

  return (
    <View style={[styles.root, { backgroundColor: C.bg }]}>
      <AppHeader title="Portfolio" subtitle={headerSubtitle} showBack />

      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + 40 }]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={C.primary} />
        }
      >
        {loading && !refreshing ? (
          <View style={styles.center}>
            <ActivityIndicator color={C.primary} />
            <Text style={[styles.centerText, { color: C.muted }]}>Loading portfolio…</Text>
          </View>
        ) : error ? (
          <View style={styles.center}>
            <Text style={[styles.centerText, { color: C.muted }]}>
              {error?.userMessage || error?.message || 'Could not load this portfolio.'}
            </Text>
            <Button variant="outline" onPress={refresh} style={{ marginTop: 16 }}>
              Try again
            </Button>
          </View>
        ) : (
          <>
            {/* ── Owner: add item ── */}
            {isOwner && (
              <View
                style={[
                  styles.card,
                  {
                    backgroundColor: C.surface,
                    borderColor: C.border,
                    borderRadius: radius.xl,
                  },
                ]}
              >
                <Text style={[styles.cardTitle, { color: C.text }]}>
                  {items.length >= MAX_ITEMS ? 'Portfolio is full' : 'Add work to your portfolio'}
                </Text>
                <Text style={[styles.cardHint, { color: C.muted }]}>
                  Clients see these photos alongside your quotes. {MAX_ITEMS - items.length} of{' '}
                  {MAX_ITEMS} slots left.
                </Text>

                {items.length < MAX_ITEMS && (
                  <>
                    <TextInput
                      value={title}
                      onChangeText={(v) => { setTitle(v); if (formError) setFormError(''); }}
                      placeholder="Title (e.g. Kitchen refit)"
                      placeholderTextColor={C.faint}
                      accessibilityLabel="Portfolio item title"
                      style={[
                        styles.input,
                        { borderColor: C.border, color: C.text, borderRadius: radius.md },
                      ]}
                      maxLength={80}
                      returnKeyType="next"
                    />
                    <TextInput
                      value={description}
                      onChangeText={setDescription}
                      placeholder="Short description (optional)"
                      placeholderTextColor={C.faint}
                      accessibilityLabel="Portfolio item description"
                      multiline
                      style={[
                        styles.input,
                        styles.inputTall,
                        { borderColor: C.border, color: C.text, borderRadius: radius.md },
                      ]}
                      maxLength={500}
                    />

                    {/* Image picker preview */}
                    <Pressable
                      onPress={pickImage}
                      accessibilityRole="button"
                      accessibilityLabel="Choose photo"
                      style={({ pressed }) => [
                        styles.picker,
                        {
                          borderColor: C.border,
                          borderRadius: radius.lg,
                          backgroundColor: pressed
                            ? withAlpha(C.primary, 0.06)
                            : 'transparent',
                        },
                      ]}
                    >
                      {picked ? (
                        <Image source={{ uri: picked.uri }} style={styles.pickerImage} />
                      ) : (
                        <>
                          <Ionicons name="images-outline" size={20} color={C.primary} />
                          <Text style={[styles.pickerText, { color: C.muted }]}>
                            Choose a photo
                          </Text>
                        </>
                      )}
                    </Pressable>
                    {picked && (
                      <Pressable
                        onPress={() => setPicked(null)}
                        accessibilityRole="button"
                        accessibilityLabel="Clear chosen photo"
                        style={styles.clearRow}
                      >
                        <Ionicons name="close-circle-outline" size={14} color={C.danger} />
                        <Text style={[styles.clearText, { color: C.danger }]}>
                          Choose a different photo
                        </Text>
                      </Pressable>
                    )}

                    {!!formError && (
                      <Text style={[styles.formError, { color: C.danger }]}>{formError}</Text>
                    )}

                    <Button onPress={addItem} disabled={!canAdd} loading={adding}>
                      Add to portfolio
                    </Button>
                  </>
                )}
              </View>
            )}

            {/* ── Gallery ── */}
            {items.length === 0 ? (
              <View style={styles.center}>
                <View
                  style={[
                    styles.emptyIcon,
                    { backgroundColor: withAlpha(C.primary, isDark ? 0.12 : 0.06) },
                  ]}
                >
                  <Ionicons name="images-outline" size={22} color={C.primary} />
                </View>
                <Text style={[styles.centerTitle, { color: C.text }]}>
                  {isOwner ? 'No work yet' : 'No work on display'}
                </Text>
                <Text style={[styles.centerText, { color: C.muted }]}>
                  {isOwner
                    ? 'Add photos of your best work to win more quotes.'
                    : 'This professional has not added portfolio photos yet.'}
                </Text>
              </View>
            ) : (
              <View style={styles.grid}>
                {items.map((item) => (
                  <View
                    key={item.id}
                    style={[
                      styles.item,
                      {
                        backgroundColor: C.surface,
                        borderColor: C.border,
                        borderRadius: radius.lg,
                      },
                    ]}
                  >
                    <Image
                      source={{ uri: item.imageUrl }}
                      style={[styles.itemImage, { borderRadius: radius.md }]}
                      accessibilityLabel={item.title}
                    />
                    <View style={styles.itemBody}>
                      <Text style={[styles.itemTitle, { color: C.text }]} numberOfLines={1}>
                        {item.title}
                      </Text>
                      {!!item.description && (
                        <Text style={[styles.itemDesc, { color: C.muted }]} numberOfLines={2}>
                          {item.description}
                        </Text>
                      )}
                    </View>
                    {isOwner && (
                      <Pressable
                        onPress={() => confirmRemove(item)}
                        accessibilityRole="button"
                        accessibilityLabel={`Remove ${item.title}`}
                        style={({ pressed }) => [
                          styles.itemRemove,
                          { opacity: pressed ? 0.6 : 1 },
                        ]}
                      >
                        <Ionicons name="trash-outline" size={16} color={C.danger} />
                      </Pressable>
                    )}
                  </View>
                ))}
              </View>
            )}
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { paddingHorizontal: 20, paddingTop: 8 },
  center: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
    gap: 10,
  },
  centerTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  centerText: {
    fontSize: 12,
    fontWeight: '500',
    textAlign: 'center',
    maxWidth: 260,
    lineHeight: 16,
  },
  emptyIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },

  card: {
    padding: 16,
    gap: 12,
    borderWidth: StyleSheet.hairlineWidth,
    shadowColor: '#000',
    shadowOpacity: 0.06,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 3,
    marginBottom: 20,
  },
  cardTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  cardHint: {
    fontSize: 11.5,
    fontWeight: '500',
    lineHeight: 15,
  },

  input: {
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    fontWeight: '500',
  },
  inputTall: {
    minHeight: 64,
    textAlignVertical: 'top',
  },

  picker: {
    borderWidth: 1,
    borderStyle: 'dashed',
    height: 140,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    overflow: 'hidden',
  },
  pickerImage: {
    width: '100%',
    height: '100%',
  },
  pickerText: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  clearRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
  },
  clearText: {
    fontSize: 11,
    fontWeight: '600',
  },
  formError: {
    fontSize: 11.5,
    fontWeight: '600',
    lineHeight: 15,
  },

  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  item: {
    width: '48%',
    flexGrow: 1,
    padding: 10,
    gap: 8,
    borderWidth: StyleSheet.hairlineWidth,
  },
  itemImage: {
    width: '100%',
    height: 110,
  },
  itemBody: {
    gap: 2,
  },
  itemTitle: {
    fontSize: 12,
    fontWeight: '700',
  },
  itemDesc: {
    fontSize: 10.5,
    fontWeight: '500',
    lineHeight: 14,
  },
  itemRemove: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(17,24,39,0.75)',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
