import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';

import AppHeader from '../../src/components/AppHeader';
import { Field, Button } from '../../src/components/ui';
import { useAppTheme } from '../../src/theme/ThemeProvider';
import { API } from '../../src/lib/api';
import { withAlpha } from '../../src/lib/color';

const EMPTY = {
  account_holder: '',
  bank_name: '',
  account_number: '',
  account_number_confirm: '',
  branch_code: '',
  account_type: 'current',
  current_password: '',
};
const VERIFY_EMPTY = { bank_code: '', holder_type: 'personal', document_type: 'identityNumber', document_number: '', current_password: '' };

export default function Bank() {
  const { colors: C, radius, isDark } = useAppTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();

  const [account, setAccount] = useState(EMPTY);
  const [original, setOriginal] = useState(EMPTY);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState(null);
  const [error, setError] = useState('');
  const [focused, setFocused] = useState(null);
  const [verification, setVerification] = useState(VERIFY_EMPTY);
  const [bankOptions, setBankOptions] = useState([]);
  const [loadingBanks, setLoadingBanks] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [verificationError, setVerificationError] = useState('');
  const [verificationMessage, setVerificationMessage] = useState('');

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const res = await API.bank.get();
        if (!alive) return;
        if (res?.data) {
          const merged = { ...EMPTY, ...res.data };
          // Never round-trip the masked display value as an account number. Blank means keep existing.
          merged.account_number = '';
          merged.account_number_confirm = '';
          merged.current_password = '';
          setAccount(merged);
          setOriginal(merged);
          if (res.data.updated_at) setSavedAt(res.data.updated_at);
        }
      } catch {
        // no bank on file yet
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  const hasStored = !!(original.account_number_last4 || original.account_number);

  // Dirty check ignores confirm field — it's a UX guard, not data
  const dirty = useMemo(() => {
    const { account_number_confirm, current_password, ...rest } = account;
    const { account_number_confirm: _c, current_password: _p, ...origRest } = original;
    return JSON.stringify(rest) !== JSON.stringify(origRest);
  }, [account, original]);

  const numbersMatch =
    account.account_number.replace(/\s+/g, '') ===
    account.account_number_confirm.replace(/\s+/g, '');

  const valid = useMemo(() => {
    return (
      account.account_holder.trim().length >= 2 &&
      account.bank_name.trim().length >= 2 &&
      (!hasStored || (!(dirty || !original.account_type_confirmed)) || account.current_password.length >= 8) &&
      (hasStored && account.account_number.replace(/\s+/g, '').length === 0 && account.account_number_confirm.length === 0 || account.account_number.replace(/\s+/g, '').length >= 6 && numbersMatch) &&
      account.branch_code.replace(/\s+/g, '').length >= 4
    );
  }, [account, numbersMatch, hasStored, dirty, original.account_type_confirmed]);

  const canSave = valid && (dirty || (hasStored && !original.account_type_confirmed)) && !saving;

  const set = (key) => (v) => {
    setError('');
    setAccount((a) => ({ ...a, [key]: v }));
  };

  const save = useCallback(async () => {
    if (!canSave) return;
    setSaving(true);
    setError('');
    try {
      const payload = { ...account, currentPassword: account.current_password };
      delete payload.account_number_confirm;
      delete payload.current_password;
      const saved = await API.bank.save(payload);
      const cleaned = { ...account };
      cleaned.account_number_last4 = saved?.data?.accountNumberLast4 || cleaned.account_number.replace(/\s+/g, '').slice(-4) || cleaned.account_number_last4;
      cleaned.account_number = '';
      cleaned.account_number_confirm = '';
      cleaned.current_password = '';
      cleaned.account_type_confirmed = !!saved?.data?.accountTypeConfirmedAt;
      cleaned.payout_hold_until = saved?.data?.payoutHoldUntil || null;
      cleaned.paystack_account_verified = false;
      cleaned.paystack_account_verified_at = null;
      cleaned.account_number_confirm = cleaned.account_number;
      cleaned.current_password = '';
      setAccount(cleaned);
      setOriginal(cleaned);
      setSavedAt(saved?.data?.updatedAt || new Date().toISOString());
    } catch (e) {
      setError(e?.userMessage || e?.message || 'Unable to save bank details.');
    } finally {
      setSaving(false);
    }
  }, [canSave, account]);

  const ctaLabel = useMemo(() => {
    if (saving) return 'Saving…';
    if (!hasStored && !dirty) return 'Add a bank account';
    if (!valid) return 'Complete the form';
    if (hasStored && !original.account_type_confirmed) return 'Confirm payout account';
    if (!dirty) return 'No changes';
    return hasStored ? 'Save changes' : 'Add bank account';
  }, [saving, hasStored, dirty, valid, original.account_type_confirmed]);

  const payoutOnHold = Boolean(original.payout_hold_until && new Date(original.payout_hold_until).getTime() > Date.now());
  const payoutStatusColor = payoutOnHold ? C.warning : original.account_type_confirmed && original.paystack_account_verified ? C.success : C.warning;

  const setVerificationField = (key) => (value) => {
    setVerificationError('');
    setVerificationMessage('');
    setVerification((current) => ({ ...current, [key]: value, ...(key === 'holder_type' ? { document_type: value === 'business' ? 'businessRegistrationNumber' : 'identityNumber' } : {}) }));
  };
  const loadPaystackBanks = useCallback(async () => {
    setLoadingBanks(true); setVerificationError('');
    try {
      const response = await API.bank.listPaystackBanks();
      const banks = Array.isArray(response?.data) ? response.data : [];
      setBankOptions(banks);
      if (banks.length) setVerification((current) => ({ ...current, bank_code: current.bank_code || banks[0].code }));
      if (!banks.length) setVerificationError('No banks are currently enabled for Paystack account validation.');
    } catch (e) {
      setVerificationError(e?.userMessage || e?.message || 'Unable to load Paystack-supported banks. Confirm the API is configured for test mode.');
    } finally { setLoadingBanks(false); }
  }, []);
  const verifyPayoutAccount = useCallback(async () => {
    if (!hasStored || !verification.bank_code || !verification.document_number.trim() || verification.current_password.length < 8) {
      setVerificationError('Select a supported bank and enter the requested identity details and current password.'); return;
    }
    setVerifying(true); setVerificationError(''); setVerificationMessage('');
    try {
      const response = await API.bank.verifyPaystackAccount(verification);
      const data = response?.data || {};
      const bankName = data.bankName || account.bank_name;
      setAccount((current) => ({ ...current, bank_name: bankName }));
      setOriginal((current) => ({ ...current, bank_name: bankName, paystack_account_verified: true, paystack_account_verified_at: data.verifiedAt || new Date().toISOString() }));
      setVerificationMessage(data.message || 'Payout account verified with Paystack Test Mode.');
      setVerification((current) => ({ ...current, document_number: '', current_password: '' }));
    } catch (e) {
      setVerificationError(e?.userMessage || e?.message || 'Paystack could not verify this payout account.');
      setVerification((current) => ({ ...current, document_number: '', current_password: '' }));
    } finally { setVerifying(false); }
  }, [hasStored, verification, account.bank_name]);

  if (loading) {
    return (
      <View style={[styles.root, { backgroundColor: C.bg }]}>
        <AppHeader title="Bank account" subtitle="PAYOUTS" />
        <View style={styles.center}>
          <ActivityIndicator color={C.primary} />
          <Text style={[styles.centerText, { color: C.muted }]}>
            Loading bank details…
          </Text>
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.root, { backgroundColor: C.bg }]}>
      <AppHeader title="Bank account" subtitle="PAYOUTS" />

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1 }}
      >
        <ScrollView
          contentContainerStyle={[
            styles.scroll,
            { paddingBottom: insets.bottom + 160 },
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* ── Trust card — always at the top ── */}
          <View
            style={[
              styles.trustCard,
              {
                backgroundColor: withAlpha(C.primary, isDark ? 0.10 : 0.06),
                borderColor: withAlpha(C.primary, 0.18),
                borderRadius: radius.lg,
              },
            ]}
          >
            <View style={styles.trustIcon}>
              <Ionicons name="lock-closed" size={14} color={C.primary} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[styles.trustTitle, { color: C.text }]}>
                Payouts go directly to this account
              </Text>
              <Text style={[styles.trustSub, { color: C.muted }]}>
                Encrypted end-to-end. Your full account number is encrypted at rest and access is restricted after saving.
              </Text>
            </View>
          </View>

          {/* ── Payout status card (only if bank on file) ── */}
          {hasStored && (
            <View
              style={[
                styles.statusCard,
                {
                  backgroundColor: C.surface,
                  borderColor: C.border,
                  borderRadius: radius.lg,
                },
              ]}
            >
              <View
                style={[
                  styles.statusIcon,
                  {
                    backgroundColor: withAlpha(payoutStatusColor, isDark ? 0.20 : 0.10),
                    borderRadius: radius.md,
                  },
                ]}
              >
                <Ionicons name={original.account_type_confirmed && original.paystack_account_verified ? 'checkmark-circle' : 'alert-circle'} size={20} color={payoutStatusColor} />
              </View>
              <View style={{ flex: 1, gap: 3 }}>
                <Text style={[styles.statusEyebrow, { color: C.muted }]}>
                  PAYOUT ACCOUNT
                </Text>
                <Text style={[styles.statusTitle, { color: C.text }]} numberOfLines={1}>
                  {original.bank_name}
                </Text>
                <Text style={[styles.statusSub, { color: C.muted }]}>
                  •••• {String(original.account_number_last4 || original.account_number).replace(/\s+/g, '').slice(-4)}
                  {savedAt ? ` · updated ${relativeTime(savedAt)}` : ''}
                </Text>
              </View>
              <View
                style={[
                  styles.pill,
                  {
                    backgroundColor: withAlpha(payoutStatusColor, isDark ? 0.18 : 0.10),
                    borderColor: withAlpha(payoutStatusColor, 0.3),
                  },
                ]}
              >
                <View style={[styles.pillDot, { backgroundColor: payoutStatusColor }]} />
                <Text style={[styles.pillText, { color: payoutStatusColor }]}>{payoutOnHold ? 'PAYOUT HOLD' : !original.account_type_confirmed ? 'CONFIRM TYPE' : !original.paystack_account_verified ? 'VERIFY ACCOUNT' : 'ACTIVE'}</Text>
              </View>
            </View>
          )}

          {/* ── Form card ── */}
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
            {payoutOnHold ? <Text style={{ color: C.warning, fontSize: 12, lineHeight: 18, marginBottom: 12 }}>Payouts are paused until {new Date(original.payout_hold_until).toLocaleString()}. This cooling-off period protects your earnings after bank-detail changes.</Text> : null}
            {hasStored && !original.account_type_confirmed ? <Text style={{ color: C.warning, fontSize: 12, lineHeight: 18, marginBottom: 12 }}>Confirm the account type below and save before payouts can be enabled. Your full account number stays encrypted and does not need to be re-entered.</Text> : null}
            <Text style={[styles.sectionLabel, { color: C.muted }]}>
              {hasStored ? 'UPDATE DETAILS' : 'ADD BANK DETAILS'}
            </Text>

            {hasStored && (dirty || !original.account_type_confirmed) ? <Field
              label="CURRENT PASSWORD (REQUIRED TO CHANGE DETAILS)"
              icon="lock-closed-outline"
              value={account.current_password}
              onChangeText={set('current_password')}
              secureTextEntry
              autoCapitalize="none"
              autoComplete="current-password"
              textContentType="password"
              placeholder="Confirm your identity"
              focused={focused === 'password'}
              onFocus={() => setFocused('password')}
              onBlur={() => setFocused(null)}
            /> : null}

            <Field
              label="ACCOUNT HOLDER"
              icon="person-outline"
              value={account.account_holder}
              onChangeText={set('account_holder')}
              autoCapitalize="words"
              textContentType="name"
              placeholder="As it appears on your bank statement"
              focused={focused === 'holder'}
              onFocus={() => setFocused('holder')}
              onBlur={() => setFocused(null)}
            />

            <Field
              label="BANK"
              icon="business-outline"
              value={account.bank_name}
              onChangeText={set('bank_name')}
              autoCapitalize="words"
              placeholder="e.g. FNB, Standard Bank, Capitec"
              focused={focused === 'bank'}
              onFocus={() => setFocused('bank')}
              onBlur={() => setFocused(null)}
            />

            <Text style={{ color: C.muted, fontSize: 11, fontWeight: '800', marginBottom: 8 }}>ACCOUNT TYPE</Text>
            <View style={{ flexDirection: 'row', gap: 8, marginBottom: 14 }}>
              {[{value:'current',label:'Current'},{value:'savings',label:'Savings'},{value:'transmission',label:'Transmission'}].map((item) => <Pressable key={item.value} onPress={() => set('account_type')(item.value)} style={{ flex: 1, borderWidth: 1, borderColor: account.account_type === item.value ? C.primary : C.border, backgroundColor: account.account_type === item.value ? withAlpha(C.primary, 0.10) : C.surface, borderRadius: radius.md, paddingVertical: 11, alignItems: 'center' }}><Text style={{ color: account.account_type === item.value ? C.primary : C.text, fontSize: 12, fontWeight: '800' }}>{item.label}</Text></Pressable>)}
            </View>

            <Field
              label="ACCOUNT NUMBER"
              icon="card-outline"
              value={account.account_number}
              onChangeText={set('account_number')}
              keyboardType="number-pad"
              placeholder="Digits only"
              textContentType="none"
              autoComplete="off"
              focused={focused === 'acc'}
              onFocus={() => setFocused('acc')}
              onBlur={() => setFocused(null)}
            />

            <Field
              label="CONFIRM ACCOUNT NUMBER"
              icon="card-outline"
              value={account.account_number_confirm}
              onChangeText={set('account_number_confirm')}
              keyboardType="number-pad"
              placeholder="Type it again to confirm"
              textContentType="none"
              autoComplete="off"
              focused={focused === 'confirm'}
              onFocus={() => setFocused('confirm')}
              onBlur={() => setFocused(null)}
            />

            {!numbersMatch &&
              account.account_number_confirm.length > 0 && (
                <View style={styles.inlineHint}>
                  <Ionicons
                    name="alert-circle"
                    size={13}
                    color={C.danger}
                  />
                  <Text style={[styles.inlineHintText, { color: C.danger }]}>
                    Account numbers don’t match.
                  </Text>
                </View>
              )}

            <Field
              label="BRANCH CODE"
              icon="git-branch-outline"
              value={account.branch_code}
              onChangeText={set('branch_code')}
              keyboardType="number-pad"
              maxLength={6}
              placeholder="Universal code from your bank"
              focused={focused === 'branch'}
              onFocus={() => setFocused('branch')}
              onBlur={() => setFocused(null)}
            />

            {!!error && (
              <View
                style={[
                  styles.statusBox,
                  {
                    backgroundColor: withAlpha(C.danger, 0.08),
                    borderColor: withAlpha(C.danger, 0.25),
                    borderRadius: radius.md,
                  },
                ]}
                accessibilityLiveRegion="polite"
              >
                <Ionicons name="alert-circle" size={16} color={C.danger} />
                <Text style={[styles.statusBoxText, { color: C.danger }]}>
                  {error}
                </Text>
              </View>
            )}
          </View>

          {hasStored && !original.paystack_account_verified && (
            <View style={[styles.card, { backgroundColor: C.surface, borderColor: C.border, borderRadius: radius.xl, marginTop: 14 }]}>
              <Text style={[styles.sectionLabel, { color: C.muted }]}>PAYSTACK PAYOUT VERIFICATION</Text>
              <Text style={{ color: C.muted, fontSize: 12, lineHeight: 18, marginBottom: 12 }}>Sandbox verification only. Live payouts remain disabled. Your identity document number is sent to Paystack for this request and is not stored by HausPro.</Text>
              <Button onPress={loadPaystackBanks} loading={loadingBanks} disabled={loadingBanks}>Load supported banks</Button>
              {bankOptions.length > 0 && <View style={{ marginTop: 12, gap: 8 }}>
                <Text style={{ color: C.muted, fontSize: 11, fontWeight: '800' }}>SELECT BANK</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                  {bankOptions.map((bank) => <Pressable key={bank.code} onPress={() => setVerificationField('bank_code')(bank.code)} style={{ borderWidth: 1, borderColor: verification.bank_code === bank.code ? C.primary : C.border, backgroundColor: verification.bank_code === bank.code ? withAlpha(C.primary, 0.10) : C.surface, borderRadius: radius.md, paddingHorizontal: 12, paddingVertical: 9 }}>
                    <Text style={{ color: verification.bank_code === bank.code ? C.primary : C.text, fontSize: 12, fontWeight: '700' }}>{bank.name}</Text>
                  </Pressable>)}
                </ScrollView>
              </View>}
              <Text style={{ color: C.muted, fontSize: 11, fontWeight: '800', marginTop: 14, marginBottom: 8 }}>ACCOUNT HOLDER TYPE</Text>
              <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12 }}>
                {[{ value: 'personal', label: 'Personal' }, { value: 'business', label: 'Business' }].map((item) => <Pressable key={item.value} onPress={() => setVerificationField('holder_type')(item.value)} style={{ flex: 1, borderWidth: 1, borderColor: verification.holder_type === item.value ? C.primary : C.border, backgroundColor: verification.holder_type === item.value ? withAlpha(C.primary, 0.10) : C.surface, borderRadius: radius.md, paddingVertical: 11, alignItems: 'center' }}>
                  <Text style={{ color: verification.holder_type === item.value ? C.primary : C.text, fontSize: 12, fontWeight: '800' }}>{item.label}</Text>
                </Pressable>)}
              </View>
              <Text style={{ color: C.muted, fontSize: 11, fontWeight: '800', marginBottom: 8 }}>IDENTITY DOCUMENT</Text>
              <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12 }}>
                {(verification.holder_type === 'business' ? [{ value: 'businessRegistrationNumber', label: 'Registration' }] : [{ value: 'identityNumber', label: 'SA ID' }, { value: 'passportNumber', label: 'Passport' }]).map((item) => <Pressable key={item.value} onPress={() => setVerificationField('document_type')(item.value)} style={{ flex: 1, borderWidth: 1, borderColor: verification.document_type === item.value ? C.primary : C.border, backgroundColor: verification.document_type === item.value ? withAlpha(C.primary, 0.10) : C.surface, borderRadius: radius.md, paddingVertical: 11, alignItems: 'center' }}>
                  <Text style={{ color: verification.document_type === item.value ? C.primary : C.text, fontSize: 12, fontWeight: '800' }}>{item.label}</Text>
                </Pressable>)}
              </View>
              <Field label="IDENTITY / REGISTRATION NUMBER" icon="shield-checkmark-outline" value={verification.document_number} onChangeText={setVerificationField('document_number')} secureTextEntry autoCapitalize="characters" autoComplete="off" textContentType="none" placeholder="Used for verification only" />
              <Field label="CURRENT PASSWORD" icon="lock-closed-outline" value={verification.current_password} onChangeText={setVerificationField('current_password')} secureTextEntry autoCapitalize="none" autoComplete="current-password" textContentType="password" placeholder="Confirm your identity" />
              {!!verificationError && <View style={[styles.statusBox, { backgroundColor: withAlpha(C.danger, 0.08), borderColor: withAlpha(C.danger, 0.25), borderRadius: radius.md }]} accessibilityLiveRegion="polite"><Ionicons name="alert-circle" size={16} color={C.danger} /><Text style={[styles.statusBoxText, { color: C.danger }]}>{verificationError}</Text></View>}
              {!!verificationMessage && <Text style={{ color: C.success, fontSize: 12, lineHeight: 18, marginTop: 8 }}>{verificationMessage}</Text>}
              <View style={{ marginTop: 12 }}><Button onPress={verifyPayoutAccount} loading={verifying} disabled={verifying || !verification.bank_code || !verification.document_number.trim() || verification.current_password.length < 8} icon="shield-checkmark">Verify payout account</Button></View>
            </View>
          )}

          {/* ── Compliance footer ── */}
          <View style={styles.complianceRow}>
            <Ionicons name="shield-checkmark" size={12} color={C.muted} />
            <Text style={[styles.complianceText, { color: C.muted }]}>
              Encrypted bank details · 72-hour payout hold after changes
            </Text>
          </View>

          <View style={{ height: 24 }} />
        </ScrollView>

        {/* ── Sticky CTA ── */}
        <View
          style={[
            styles.ctaBar,
            {
              backgroundColor: C.surface,
              borderTopColor: C.border,
              paddingBottom: insets.bottom + 14,
            },
          ]}
        >
          <Pressable onPress={() => router.push('/settings/transactions')} style={{ marginTop: 12, paddingVertical: 12, alignItems: 'center' }}>
            <Text style={{ color: C.primary, fontWeight: '800', fontSize: 13 }}>View payout history</Text>
          </Pressable>
          <Button
            onPress={save}
            loading={saving}
            disabled={!canSave}
            icon="arrow-forward"
          >
            {ctaLabel}
          </Button>
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

function relativeTime(iso) {
  if (!iso) return '';
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.round(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 7) return `${days}d ago`;
  const weeks = Math.round(days / 7);
  return `${weeks}w ago`;
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { paddingHorizontal: 20, paddingTop: 8 },

  /* Trust card */
  trustCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    padding: 14,
    borderWidth: StyleSheet.hairlineWidth,
    marginBottom: 14,
  },
  trustIcon: {
    width: 28,
    height: 28,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.4)',
  },
  trustTitle: {
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: -0.1,
  },
  trustSub: {
    fontSize: 11.5,
    lineHeight: 15.5,
    fontWeight: '500',
  },

  /* Status card */
  statusCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderWidth: StyleSheet.hairlineWidth,
    marginBottom: 14,
  },
  statusIcon: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusEyebrow: {
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 1.2,
  },
  statusTitle: {
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  statusSub: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
  pillDot: { width: 6, height: 6, borderRadius: 3 },
  pillText: {
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.6,
  },

  /* Form card */
  card: {
    padding: 16,
    gap: 16,
    borderWidth: StyleSheet.hairlineWidth,
    shadowColor: '#000',
    shadowOpacity: 0.06,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 3,
  },
  sectionLabel: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.3,
  },

  /* Inline hint */
  inlineHint: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: -8,
    paddingHorizontal: 2,
  },
  inlineHintText: {
    fontSize: 11.5,
    fontWeight: '600',
  },

  /* Status box (error) */
  statusBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    borderWidth: StyleSheet.hairlineWidth,
  },
  statusBoxText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
  },

  /* Compliance */
  complianceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 16,
    paddingHorizontal: 4,
  },
  complianceText: {
    fontSize: 10.5,
    fontWeight: '600',
    letterSpacing: 0.1,
  },

  /* Center state */
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    padding: 40,
  },
  centerText: {
    fontSize: 13,
    fontWeight: '600',
    textAlign: 'center',
  },

  /* Sticky CTA */
  ctaBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingTop: 14,
    paddingHorizontal: 20,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});