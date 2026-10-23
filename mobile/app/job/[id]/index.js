import React, { useEffect, useState, useCallback, useMemo } from 'react';
import {
  View, Text, StyleSheet, ScrollView, Pressable, ActivityIndicator, Alert, Image,
} from 'react-native';
import { useLocalSearchParams, useRouter, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';

import AppHeader from '../../../src/components/AppHeader';
import { Button, StatusPill } from '../../../src/components/ui';
import { API } from '../../../src/lib/api';
import { typedApi } from '../../../src/core/api/client';
import { useAuth } from '../../../src/providers/AuthProvider';
import { useAppTheme } from '../../../src/theme/ThemeProvider';
import { withAlpha } from '../../../src/lib/color';
import {
  resolveEscrowStatus,
  resolveJobStatus,
  resolveQuoteStatus,
  isQuotable,
} from '../../../src/lib/jobState';

/* ── tokens ── */
const SP = { 1: 2, 2: 4, 3: 6, 4: 8, 5: 12, 6: 16, 7: 20, 8: 24, 9: 32 };
const R  = { sm: 8, md: 10, lg: 14, xl: 18, pill: 999 };
const T  = {
  h3:      { s: 16, w: '700', tk: -0.2, lh: 22 },
  h4:      { s: 14, w: '700', tk: -0.1, lh: 19 },
  body:    { s: 13, w: '500', tk:  0,   lh: 18 },
  caption: { s: 11, w: '500', tk:  0.1, lh: 15 },
  label:   { s: 10, w: '800', tk:  1.4, lh: 13 },
  micro:   { s: 9,  w: '700', tk:  1.4, lh: 12 },
  price:   { s: 20, w: '800', tk: -0.4, lh: 24 },
};

export default function JobDetail() {

  const { id } = useLocalSearchParams();
  const r = useRouter();
  const { user } = useAuth();
  const { colors: C, isDark } = useAppTheme();
  const insets = useSafeAreaInsets();

  const [job, setJob] = useState(null);
  const [quotes, setQuotes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [chatLoading, setChatLoading] = useState(false);
  const [previewAsset, setPreviewAsset] = useState(null);
  const [uploadingJobPhotos, setUploadingJobPhotos] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [j, q] = await Promise.all([
        API.jobs.get(id),
        API.jobs.quotes(id).catch(() => ({ data: [] })),
      ]);
      // GET /jobs/:id already includes the caller-authorized escrow. The escrow
      // endpoint is keyed by escrow ID, not job ID, so do not call it with this route param.
      setJob(j.data);
      setQuotes(q.data || []);
    } catch (e) {
      setError(e?.userMessage || e?.message || 'Could not load this job.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );
  const escrowStatus = useMemo(
    () => resolveEscrowStatus(job?.escrow?.status),
    [job?.escrow?.status],
  );
  
  /* ── identity ── */
  const role     = user?.role ?? '';
  const isClient = role === 'client';
  const isPro    = role === 'pro';
  const myId     = user?.id ?? null;

  /* ── status ── */
  const jobStatus  = useMemo(() => resolveJobStatus(job?.status), [job?.status]);
  const isClosed   = jobStatus.key === 'completed' || jobStatus.key === 'cancelled';
  const canDispute = useMemo(
    () => Boolean(job?.escrow) && !['released', 'refunded', 'disputed'].includes(escrowStatus.key),
    [job?.escrow, escrowStatus.key],
  );

  /* ── quotable: job open, fewer than 3 quotes, pro hasn't quoted ── */
  const quotable = useMemo(() => {
    if (!isQuotable(job?.status)) return false;
    if (quotes.length >= 3) return false;

    const alreadyQuoted = quotes.some(
      (q) => q.pro_id === myId || q.proId === myId || q.pro?.id === myId,
    );
    return !alreadyQuoted;
  }, [job?.status, quotes, myId]);

  /* ── ownership ── */
  const clientId = job?.client_id ?? job?.clientId ?? job?.client?.id;
  const isOwner  = isClient && !!clientId && !!myId && clientId === myId;

  const addJobPhotos = useCallback(async () => {
    if (!isOwner || !['open', 'quoting'].includes(jobStatus.key) || uploadingJobPhotos) return;
    const remaining = Math.max(0, 6 - (job?.assets?.length || 0));
    if (remaining <= 0) {
      Alert.alert('Photo limit reached', 'A job can have at most 6 photos.');
      return;
    }
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        Alert.alert('Photo access needed', 'Allow photo-library access in your device settings to attach job photos.');
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        quality: 0.85,
        allowsMultipleSelection: true,
        selectionLimit: remaining,
      });
      if (result.canceled || !result.assets?.length) return;
      setUploadingJobPhotos(true);
      const failures = [];
      for (const asset of result.assets.slice(0, remaining)) {
        try {
          await typedApi.jobs.addImage(String(id), asset.uri, asset.mimeType || 'image/jpeg');
        } catch (uploadError) {
          failures.push(uploadError);
        }
      }
      await load();
      if (failures.length) {
        const first = failures[0];
        const reference = first?.correlationId ? ` Reference: ${first.correlationId}` : '';
        Alert.alert('Some photos could not be attached', `${failures.length} of ${result.assets.length} photo(s) failed. ${first?.userMessage || first?.message || 'Please try again.'}${reference}`);
      } else {
        Alert.alert('Photos attached', 'Your job photos were uploaded successfully.');
      }
    } catch (uploadError) {
      Alert.alert('Photo upload failed', uploadError?.userMessage || uploadError?.message || 'Please try again.');
    } finally {
      setUploadingJobPhotos(false);
    }
  }, [isOwner, jobStatus.key, uploadingJobPhotos, job?.assets?.length, id, load]);

  /* ── my quote (pro) ── */
  const myQuote = useMemo(() => {
    if (!isPro || !myId) return null;
    return quotes.find(
      (q) => q.pro_id === myId || q.proId === myId || q.pro?.id === myId,
    ) || null;
  }, [quotes, isPro, myId]);

  const acceptedQuote = useMemo(
    () => quotes.find((q) => resolveQuoteStatus(q.status).key === 'accepted') || null,
    [quotes],
  );

  const openJobChat = useCallback(async () => {
    if (jobStatus.key === 'disputed') {
      try {
        const response = await API.chats.list();
        const existing = (response?.data || []).find((chat) => String(chat.jobId) === String(id));
        if (existing?.id) return r.push(`/chats/${existing.id}`);
        Alert.alert('Conversation unavailable', 'No conversation exists for this disputed job. Messaging cannot be started while a dispute is open.');
      } catch { r.push('/chats'); }
      return;
    }
    const participantId = isOwner
      ? (acceptedQuote?.pro_id || acceptedQuote?.proId || acceptedQuote?.pro?.id)
      : (job?.clientId || job?.client_id);
    if (!participantId || !id) {
      Alert.alert('Conversation unavailable', 'The assigned client or professional could not be identified. Refresh the job and try again.');
      return;
    }
    setChatLoading(true);
    try {
      const response = await API.chats.create(participantId, String(id));
      const chat = response?.data;
      if (!chat?.id) throw new Error('The server did not return a conversation.');
      r.push(`/chats/${chat.id}`);
    } catch (e) {
      Alert.alert('Could not open conversation', e?.userMessage || e?.message || 'Please try again.');
    } finally {
      setChatLoading(false);
    }
  }, [jobStatus.key, isOwner, acceptedQuote, job, id, r]);

  const canSubmitProof =
    jobStatus.key === 'in_progress' &&
    escrowStatus.key === 'locked';       // i.e. not yet submitted

  const canApprove =
    jobStatus.key === 'awaiting_confirmation' ||
    escrowStatus.key === 'proof_submitted';

  const canCancel = isOwner && ['open', 'accepted'].includes(jobStatus.key) && !job?.escrow &&
    (!job?.paymentIntent || !['PROCESSING', 'PAID'].includes(job.paymentIntent.status));
  const confirmCancel = () => Alert.alert(
    'Cancel this job?',
    'This is only available before payment starts. If payment or escrow has started, use the payment or dispute workflow instead.',
    [
      { text: 'Keep job', style: 'cancel' },
      { text: 'Cancel job', style: 'destructive', onPress: async () => {
        try { await API.jobs.cancel({ jobId: String(id), reason: 'Cancelled by client' }); await load(); }
        catch (e) { Alert.alert('Could not cancel job', e?.userMessage || e?.message || 'Please refresh and try again.'); }
      } },
    ],
  );

  const myQuoteStatus   = myQuote ? resolveQuoteStatus(myQuote.status) : null;
  const myQuoteAccepted = myQuoteStatus?.key === 'accepted';
  const myQuoteRejected = myQuoteStatus?.key === 'rejected';

  /* ── loading ── */
  if (loading) {
    return (
      <View style={[styles.root, { backgroundColor: C.bg }]}>
        <AppHeader title="Job" showBack />
        <View style={styles.center}>
          <ActivityIndicator color={C.primary} />
          <Text style={[styles.centerText, { color: C.muted }]}>Loading job…</Text>
        </View>
      </View>
    );
  }

  /* ── error ── */
  if (error || !job) {
    return (
      <View style={[styles.root, { backgroundColor: C.bg }]}>
        <AppHeader title="Job" showBack />
        <View style={styles.center}>
          <View
            style={[
              styles.emptyIcon,
              { backgroundColor: withAlpha(C.danger, isDark ? 0.14 : 0.08) },
            ]}
          >
            <Ionicons name="alert-circle-outline" size={22} color={C.danger} />
          </View>
          <Text style={[styles.centerTitle, { color: C.text }]}>Job unavailable</Text>
          <Text style={[styles.centerText, { color: C.muted }]}>
            {error || 'This job could not be found.'}
          </Text>
          <Button
            variant="outline"
            onPress={load}
            style={{ marginTop: SP[5], alignSelf: 'stretch' }}
          >
            Try again
          </Button>
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.root, { backgroundColor: C.bg }]}>
      <AppHeader title={job.title || 'Job'} subtitle={jobStatus.label} showBack />

      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + SP[9] }]}
        showsVerticalScrollIndicator={false}
      >
        {/* ── summary ── */}
        <View
          style={[
            styles.card,
            { backgroundColor: C.surface, borderColor: C.border, borderRadius: R.xl },
          ]}
        >
          <View style={styles.cardHead}>
            <StatusPill tone={jobStatus.tone} label={jobStatus.label} />
            {!!job.location && (
              <View style={styles.metaItem}>
                <Ionicons name="location-outline" size={12} color={C.muted} />
                <Text style={[styles.metaText, { color: C.muted }]} numberOfLines={1}>
                  {job.location}
                </Text>
              </View>
            )}
          </View>

          <Text style={[styles.description, { color: C.text }]}>
            {job.description || 'No description provided.'}
          </Text>

          {(job.createdAt || job.created_at) && (
            <Text style={[styles.timestamp, { color: C.faint }]}>
              Posted {formatRelative(job.createdAt || job.created_at)}
            </Text>
          )}
        </View>

        {/* ── Work photos attached by the client ── */}
        {job.assets?.length > 0 && (
          <>
            <SectionHead title="Work photos" count={job.assets.length} C={C} />
            {isOwner && ['open', 'quoting'].includes(jobStatus.key) && (
              <Button
                icon="images-outline"
                loading={uploadingJobPhotos}
                onPress={addJobPhotos}
                variant="outline"
                style={{ marginTop: SP[3] }}
              >
                Add or retry photos
              </Button>
            )}
            {previewAsset && (
              <Image
                source={{ uri: previewAsset.url }}
                style={styles.photoFull}
                accessibilityLabel="Work photo, enlarged"
              />
            )}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.photoStrip}
            >
              {job.assets.map((a) => {
                const active = previewAsset?.id === a.id;
                return (
                  <Pressable
                    key={a.id}
                    onPress={() => setPreviewAsset(active ? null : a)}
                    accessibilityRole="button"
                    accessibilityLabel={active ? 'Hide work photo' : 'View work photo'}
                  >
                    <Image
                      source={{ uri: a.url }}
                      style={[
                        styles.photoThumb,
                        { borderColor: active ? C.primary : C.border },
                      ]}
                    />
                  </Pressable>
                );
              })}
            </ScrollView>
          </>
        )}

        {(!job.assets || job.assets.length === 0) && isOwner && ['open', 'quoting'].includes(jobStatus.key) && (
          <View style={[styles.card, { backgroundColor: C.surface, borderColor: C.border, borderRadius: R.xl }]}>
            <SectionHead title="Work photos" C={C} />
            <Text style={[styles.centerText, { color: C.muted, marginTop: SP[2] }]}>
              Photos help professionals understand the work. You can attach them now or retry a failed upload here.
            </Text>
            <Button
              icon="images-outline"
              loading={uploadingJobPhotos}
              onPress={addJobPhotos}
              style={{ marginTop: SP[4] }}
            >
              Attach photos
            </Button>
          </View>
        )}

        {/* ── CLIENT owner: open job ── */}
        {isOwner && quotable && (
          <>
            {quotes.length === 0 ? (
              <StateCard
                C={C} isDark={isDark} tone="info" icon="time-outline"
                title="Waiting for quotes"
                copy="Your job is live. Verified professionals will send quotes shortly."
              />
            ) : (
              <>
                <SectionHead title="Quotes" count={quotes.length} C={C} />
                <View style={{ gap: SP[5] }}>
                  {quotes.map((q) => (
                    <QuoteCard
                      key={q.id}
                      quote={q}
                      canAccept
                      onAccept={() => r.push(`/job/${id}/checkout?quoteId=${q.id}`)}
                      C={C} isDark={isDark}
                    />
                  ))}
                </View>
              </>
            )}
          </>
        )}

        {/* ── CLIENT owner: job accepted, in progress, awaiting confirmation, disputed ── */}
        {isOwner && !quotable && !isClosed && (
          <>
            {acceptedQuote && (
              <>
                <SectionHead title="Accepted quote" C={C} />
                <QuoteCard quote={acceptedQuote} canAccept={false} C={C} isDark={isDark} />
              </>
            )}
            {acceptedQuote && jobStatus.key !== 'completed' && jobStatus.key !== 'cancelled' && (
              <Button icon="chatbubble-ellipses-outline" loading={chatLoading} onPress={openJobChat} style={{ marginTop: SP[5] }}>
                {jobStatus.key === 'disputed' ? 'View conversation' : 'Message professional'}
              </Button>
            )}
            <SectionHead title="Progress" C={C} />
            <WorkflowCard jobStatus={jobStatus.key} C={C} isDark={isDark} />

            {jobStatus.key === 'in_progress' &&  escrowStatus.key !== 'proof_submitted' && (
              <StateCard
                C={C} isDark={isDark}
                tone="info"
                icon="construct-outline"
                title="Professional at work"
                copy="You’ll be asked to approve once proof of delivery is submitted."
              />
            )}

            {(jobStatus.key === 'awaiting_confirmation' || escrowStatus.key === 'proof_submitted') && (
              <>
                <StateCard
                  C={C} isDark={isDark}
                  tone="warning"
                  icon="hourglass-outline"
                  title="Awaiting your approval"
                  copy="Review the submitted photos. Confirm completion or open a dispute; funds remain protected until settlement is verified."
                />

                <Button
                  icon="checkmark"
                  onPress={() => r.push(`/job/${id}/approve`)}
                  style={{ marginTop: SP[6] }}
                >
                  Review proof & confirm completion
                </Button>
              </>
            )}

            {jobStatus.key === 'disputed' && (
              <StateCard
                C={C} isDark={isDark}
                tone="danger"
                icon="warning-outline"
                title="Dispute open"
                copy="Funds are held until our team resolves this. You’ll be notified of the outcome."
              />
            )}
          </>
        )}

        {/* ── CLIENT owner: closed ── */}
        {isOwner && isClosed && (
          <StateCard
            C={C} isDark={isDark}
            tone={jobStatus.key === 'completed' ? 'success' : 'neutral'}
            icon={jobStatus.key === 'completed' ? 'checkmark-circle' : 'close-circle-outline'}
            title={jobStatus.key === 'completed' ? 'Job completed' : 'Job cancelled'}
            copy={
              jobStatus.key === 'completed'
                ? (job?.escrow?.status === 'RELEASED' ? 'Funds have been released to the professional.' : 'Completion is confirmed. Funds remain protected until payout settlement is verified.')
                : 'This job was cancelled and is no longer active.'
            }
          />
        )}

        {/* ══════════════════════════════════════════════════════════
           PRO VIEW
           ══════════════════════════════════════════════════════════ */}

        {/* No quote yet, job still open → SUBMIT A QUOTE */}
        {isPro && quotable && !myQuote && (
          <Button
            icon="pricetag-outline"
            onPress={() => r.push(`/job/${id}/quote`)}
            style={{ marginTop: SP[6] }}
          >
            Submit a quote
          </Button>
        )}

        {/* Quote pending */}
        {isPro && myQuote && myQuoteStatus.key === 'pending' && (
          <>
            <SectionHead title="Your quote" C={C} />
            <QuoteCard quote={myQuote} isMine statusOverride={myQuoteStatus} C={C} isDark={isDark} />
            <StateCard
              C={C} isDark={isDark} tone="warning" icon="hourglass-outline"
              title="Awaiting client decision"
              copy="The client will contact you if your quote is selected. You’ll be notified."
            />
          </>
        )}

        {/* Quote accepted — full lifecycle */}
        {isPro && myQuote && myQuoteAccepted && (
          <>
            <SectionHead title="Your quote" C={C} />
            <QuoteCard quote={myQuote} isMine statusOverride={myQuoteStatus} C={C} isDark={isDark} />
            {jobStatus.key !== 'completed' && jobStatus.key !== 'cancelled' && (
              <Button icon="chatbubble-ellipses-outline" loading={chatLoading} onPress={openJobChat} style={{ marginTop: SP[5] }}>
                {jobStatus.key === 'disputed' ? 'View conversation' : 'Message client'}
              </Button>
            )}
            <SectionHead title="Progress" C={C} />
            <WorkflowCard jobStatus={jobStatus.key} C={C} isDark={isDark} />

            {jobStatus.key === 'accepted' && (
              <StateCard
                C={C} isDark={isDark}
                tone="warning"
                icon="card-outline"
                title="Awaiting client payment"
                copy="The client has accepted your quote. You’ll be notified when escrow is funded."
              />
            )}

            {isPro && myQuoteAccepted && canSubmitProof &&  (
              <Button
                icon="cloud-upload-outline"
                onPress={()=> 
                  r.push({
                      pathname: `/job/${id}/proof`,
                      params: { jobId: id },
                    })
                  }
                style={{ marginTop: SP[6] }}
              >
                Submit proof of delivery
              </Button>
            )}

            {isPro && myQuoteAccepted && escrowStatus.key === 'proof_submitted' &&  (
              <StateCard
                C={C} isDark={isDark}
                tone="info"
                icon="hourglass-outline"
                title="Awaiting client approval"
                copy="The client must review the submitted proof. Funds remain protected until confirmation and verified payout settlement."
              />
            )}

            {jobStatus.key === 'disputed' && (
              <StateCard
                C={C} isDark={isDark}
                tone="danger"
                icon="warning-outline"
                title="Dispute open"
                copy="Funds are held until our team resolves this. You’ll be notified of the outcome."
              />
            )}
          </>
        )}

        {/* Quote rejected */}
        {isPro && myQuote && myQuoteRejected && (
          <>
            <SectionHead title="Your quote" C={C} />
            <QuoteCard quote={myQuote} isMine statusOverride={myQuoteStatus} muted C={C} isDark={isDark} />
            <StateCard
              C={C} isDark={isDark} tone="neutral" icon="close-circle-outline"
              title="Quote not selected"
              copy="The client chose another professional for this job. Browse open jobs to find your next one."
            />
            <Button
              variant="outline"
              icon="search-outline"
              iconPosition="left"
              onPress={() => r.replace('/(tabs-pro)/jobs-board')}
              style={{ marginTop: SP[5] }}
            >
              Browse open jobs
            </Button>
          </>
        )}

        {/* Pro, no quote, job no longer open */}
        {isPro && !myQuote && !quotable && (
          <StateCard
            C={C} isDark={isDark} tone="neutral" icon="lock-closed-outline"
            title={isClosed ? 'Job closed' : 'No longer accepting quotes'}
            copy={
              isClosed
                ? 'This job is complete.'
                : 'This job is no longer accepting quotes.'
            }
          />
        )}

        {canCancel && (
          <Pressable onPress={confirmCancel} accessibilityRole="button" accessibilityLabel="Cancel job" style={({ pressed }) => [styles.disputeRow, { borderColor: C.border, borderRadius: R.lg, opacity: pressed ? 0.75 : 1 }]} >
            <Ionicons name="close-circle-outline" size={15} color={C.danger} />
            <Text style={[styles.disputeText, { color: C.danger }]}>Cancel job</Text>
          </Pressable>
        )}

        {/* Dispute — only for parties where escrow exists, and only if not already disputed */}
        {canDispute &&
            jobStatus.key !== 'disputed' &&
              (isOwner || (isPro && myQuoteAccepted)) && (
                <Pressable
                  onPress={() => r.push(`/dispute/open?jobId=${id}`)}
                  accessibilityRole="button"
                  accessibilityLabel="Open a dispute"
                  style={({ pressed }) => [
                    styles.disputeRow,
                    { borderColor: C.border, borderRadius: R.lg, opacity: pressed ? 0.75 : 1 },
                  ]}
                >
                  <Ionicons name="warning-outline" size={15} color={C.muted} />
                  <Text style={[styles.disputeText, { color: C.muted }]}>Open a dispute</Text>
                </Pressable>
              )}
      </ScrollView>
    </View>
  );
}

/* ════════════════════════════════════════════════════════════════════
   Sub-components
   ════════════════════════════════════════════════════════════════════ */

function SectionHead({ title, count, C }) {
  return (
    <View style={styles.sectionHead}>
      <Text style={[styles.sectionTitle, { color: C.text }]}>{title}</Text>
      {count != null && (
        <Text style={[styles.sectionCount, { color: C.muted }]}>{count}</Text>
      )}
    </View>
  );
}

function StateCard({ C, isDark, tone, icon, title, copy }) {
  const toneColor = {
    info: C.info, neutral: C.muted,
    success: C.success, warning: C.warning, danger: C.danger,
  }[tone] || C.muted;

  return (
    <View
      style={[
        styles.stateCard,
        { backgroundColor: C.surface, borderColor: C.border, borderRadius: R.xl },
      ]}
    >
      <View
        style={[
          styles.stateIcon,
          { backgroundColor: withAlpha(toneColor, isDark ? 0.16 : 0.08), borderRadius: R.sm },
        ]}
      >
        <Ionicons name={icon} size={18} color={toneColor} />
      </View>
      <View style={{ flex: 1, gap: SP[1] }}>
        <Text style={[styles.stateTitle, { color: C.text }]}>{title}</Text>
        <Text style={[styles.stateCopy, { color: C.muted }]}>{copy}</Text>
      </View>
    </View>
  );
}

function QuoteCard({ quote, canAccept, onAccept, isMine, muted, statusOverride, C, isDark }) {
  const amount = Number(quote.amount_cents ?? quote.amountCents ?? 0) / 100;
  const proName =
    quote.pro_name ||
    quote.pro?.profile?.fullName ||
    quote.pro?.username ||
    'Professional';

  const status = statusOverride || resolveQuoteStatus(quote.status);
  const borderColor = isMine
    ? withAlpha(C.primary, muted ? 0.15 : 0.35)
    : C.border;

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: C.surface,
          borderColor,
          borderWidth: isMine && !muted ? 1 : StyleSheet.hairlineWidth,
          borderRadius: R.xl,
          opacity: muted ? 0.65 : 1,
        },
      ]}
    >
      <View style={styles.cardHead}>
        <View style={{ flex: 1, gap: SP[1] }}>
          <Text style={[styles.quoteName, { color: C.text }]} numberOfLines={1}>
            {isMine ? 'You' : proName}
          </Text>
          <Text style={[styles.price, { color: C.text }]}>R {amount.toFixed(2)}</Text>
          {!!quote.estimatedHours && (
            <Text style={[styles.quoteEstimate, { color: C.muted }]}>
              ≈ {quote.estimatedHours}h estimated
            </Text>
          )}
        </View>
        {!!status && <StatusPill tone={status.tone} label={status.label} />}
      </View>

      {!!quote.message && (
        <Text style={[styles.quoteMessage, { color: C.muted }]} numberOfLines={4}>
          {quote.message}
        </Text>
      )}

      {canAccept && (
        <Button onPress={onAccept} icon="arrow-forward">
          Accept & pay
        </Button>
      )}
    </View>
  );
}

function WorkflowCard({ jobStatus, C, isDark }) {
  const steps = [
    { key: 'accepted',              label: 'Quote accepted' },
    { key: 'in_progress',           label: 'Professional at work' },
    { key: 'awaiting_confirmation', label: 'Proof of delivery' },
    { key: 'completed',             label: 'Funds released' },
  ];

  const currentIndex = {
    accepted: 0,
    in_progress: 1,
    disputed: 1,
    awaiting_confirmation: 2,
    completed: 3,
  }[jobStatus] ?? 0;

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: C.surface,
          borderColor: C.border,
          borderRadius: R.xl,
          gap: SP[5],
        },
      ]}
    >
      {steps.map((step, i) => {
        const done = i < currentIndex;
        const active = i === currentIndex;
        const color = done ? C.success : active ? C.primary : C.faint;

        return (
          <View key={step.key} style={styles.stepRow}>
            <View
              style={[
                styles.stepDot,
                { backgroundColor: withAlpha(color, done || active ? 0.18 : 0.10) },
              ]}
            >
              {done ? (
                <Ionicons name="checkmark" size={11} color={color} />
              ) : (
                <View style={[styles.stepDotInner, { backgroundColor: color }]} />
              )}
            </View>
            <Text
              style={[
                styles.stepLabel,
                { color: done || active ? C.text : C.muted },
              ]}
            >
              {step.label}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

function formatRelative(iso) {
  if (!iso) return 'recently';
  try {
    const d = new Date(iso);
    const diffMin = Math.floor((Date.now() - d) / 60000);
    if (diffMin < 1) return 'just now';
    if (diffMin < 60) return `${diffMin}m ago`;
    const diffHr = Math.floor(diffMin / 60);
    if (diffHr < 24) return `${diffHr}h ago`;
    const diffDay = Math.floor(diffHr / 24);
    if (diffDay < 7) return `${diffDay}d ago`;
    return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  } catch {
    return 'recently';
  }
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { paddingHorizontal: SP[7], paddingTop: SP[6] },

  photoStrip: { gap: SP[3], paddingVertical: SP[2] },
  photoThumb: {
    width: 92,
    height: 92,
    borderRadius: R.md,
    borderWidth: 2,
  },
  photoFull: {
    width: '100%',
    height: 220,
    borderRadius: R.md,
    marginBottom: SP[4],
  },

  center: {
    flex: 1, alignItems: 'center', justifyContent: 'center',
    padding: SP[9], gap: SP[5],
  },
  centerTitle: {
    fontSize: T.h4.s, lineHeight: T.h4.lh,
    fontWeight: T.h4.w, letterSpacing: T.h4.tk,
    textAlign: 'center',
  },
  centerText: {
    fontSize: T.caption.s, lineHeight: T.caption.lh,
    fontWeight: T.caption.w, letterSpacing: T.caption.tk,
    textAlign: 'center', maxWidth: 260,
  },

  card: {
    padding: SP[6], gap: SP[5],
    borderWidth: StyleSheet.hairlineWidth,
    shadowColor: '#000',
    shadowOpacity: 0.05, shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  cardHead: {
    flexDirection: 'row', alignItems: 'center',
    justifyContent: 'space-between', gap: SP[4],
  },
  metaItem: {
    flexDirection: 'row', alignItems: 'center',
    gap: SP[1], flexShrink: 1,
  },
  metaText: {
    fontSize: T.caption.s, fontWeight: '600', lineHeight: T.caption.lh,
  },
  description: {
    fontSize: T.body.s, lineHeight: T.body.lh, fontWeight: T.body.w,
  },
  timestamp: {
    fontSize: T.caption.s, lineHeight: T.caption.lh,
    fontWeight: T.caption.w, letterSpacing: T.caption.tk,
  },

  sectionHead: {
    flexDirection: 'row', alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: SP[8], marginBottom: SP[5],
  },
  sectionTitle: {
    fontSize: T.h3.s, lineHeight: T.h3.lh,
    fontWeight: T.h3.w, letterSpacing: T.h3.tk,
  },
  sectionCount: {
    fontSize: T.caption.s, lineHeight: T.caption.lh,
    fontWeight: '700', letterSpacing: 0.6,
  },

  quoteName: {
    fontSize: T.h4.s, lineHeight: T.h4.lh,
    fontWeight: T.h4.w, letterSpacing: T.h4.tk,
  },
  price: {
    fontSize: T.price.s, lineHeight: T.price.lh,
    fontWeight: T.price.w, letterSpacing: T.price.tk,
    marginTop: SP[1],
  },
  quoteEstimate: {
    fontSize: T.micro.s, lineHeight: T.micro.lh,
    fontWeight: T.micro.w, letterSpacing: 0.4,
    marginTop: SP[1],
  },
  quoteMessage: {
    fontSize: T.body.s, lineHeight: T.body.lh, fontWeight: T.body.w,
  },

  stateCard: {
    flexDirection: 'row', alignItems: 'center',
    gap: SP[5], padding: SP[6], marginTop: SP[6],
    borderWidth: StyleSheet.hairlineWidth,
    shadowColor: '#000',
    shadowOpacity: 0.05, shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  stateIcon: {
    width: 40, height: 40,
    alignItems: 'center', justifyContent: 'center',
  },
  stateTitle: {
    fontSize: T.h4.s, lineHeight: T.h4.lh,
    fontWeight: T.h4.w, letterSpacing: T.h4.tk,
  },
  stateCopy: {
    fontSize: T.body.s, lineHeight: T.body.lh, fontWeight: T.body.w,
  },

  emptyIcon: {
    width: 48, height: 48, borderRadius: R.sm,
    alignItems: 'center', justifyContent: 'center',
  },

  stepRow: { flexDirection: 'row', alignItems: 'center', gap: SP[5] },
  stepDot: {
    width: 22, height: 22, borderRadius: 11,
    alignItems: 'center', justifyContent: 'center',
  },
  stepDotInner: { width: 6, height: 6, borderRadius: 3 },
  stepLabel: {
    flex: 1, fontSize: T.body.s, lineHeight: T.body.lh, fontWeight: '600',
  },

  disputeRow: {
    flexDirection: 'row', alignItems: 'center',
    justifyContent: 'center',
    gap: SP[3], height: 44, marginTop: SP[8],
    borderWidth: StyleSheet.hairlineWidth,
  },
  disputeText: {
    fontSize: T.caption.s, lineHeight: T.caption.lh, fontWeight: '700',
  },
});