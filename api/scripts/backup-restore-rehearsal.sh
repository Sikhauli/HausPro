#!/usr/bin/env bash
set -euo pipefail
umask 077

: "${SOURCE_DATABASE_URL:?Set SOURCE_DATABASE_URL to the source database URL}"
: "${RESTORE_DATABASE_URL:?Set RESTORE_DATABASE_URL to a separate disposable restore database}"
: "${ALLOW_RESTORE_DATABASE_OVERWRITE:?Set ALLOW_RESTORE_DATABASE_OVERWRITE=I_UNDERSTAND after confirming the target is disposable}"
: "${BACKUP_AGE_RECIPIENT:?Set BACKUP_AGE_RECIPIENT to an age public recipient key}"
: "${BACKUP_AGE_IDENTITY_FILE:?Set BACKUP_AGE_IDENTITY_FILE to the protected private identity file}"

if [[ "$ALLOW_RESTORE_DATABASE_OVERWRITE" != "I_UNDERSTAND" ]]; then
  echo "Refusing to overwrite restore target without ALLOW_RESTORE_DATABASE_OVERWRITE=I_UNDERSTAND." >&2
  exit 2
fi
for command in psql pg_dump pg_restore age; do
  command -v "$command" >/dev/null 2>&1 || { echo "Required command missing: $command" >&2; exit 2; }
done
[[ -r "$BACKUP_AGE_IDENTITY_FILE" ]] || { echo "Backup identity file is not readable." >&2; exit 2; }

source_db="$(psql "$SOURCE_DATABASE_URL" -Atqc 'SELECT current_database()')"
restore_db="$(psql "$RESTORE_DATABASE_URL" -Atqc 'SELECT current_database()')"
if [[ -z "$source_db" || -z "$restore_db" || "$source_db" == "$restore_db" ]]; then
  echo "Refusing restore: source and target database names must be non-empty and different." >&2
  exit 2
fi
if [[ ! "$restore_db" =~ (restore|rehearsal|test) ]]; then
  echo "Refusing restore: target database name must contain restore, rehearsal, or test." >&2
  exit 2
fi

backup_dir="${BACKUP_DIR:-./backups}"
mkdir -p "$backup_dir"
backup_file="$backup_dir/hauspro-$(date -u +%Y%m%dT%H%M%SZ).dump.age"
echo "Creating encrypted database backup: $backup_file"
pg_dump --format=custom --no-owner --no-privileges "$SOURCE_DATABASE_URL" | age --encrypt --recipient "$BACKUP_AGE_RECIPIENT" --output "$backup_file"

echo "Restoring into disposable database: $restore_db"
# Render the archive to SQL and stream it into psql. Filter the PG17+ transaction_timeout
# SET emitted by newer pg_dump clients so the rehearsal can restore into an older supported server.
age --decrypt --identity "$BACKUP_AGE_IDENTITY_FILE" "$backup_file" |
  pg_restore --clean --if-exists --no-owner --no-privileges --file=- |
  sed -E '/^SET transaction_timeout[[:space:]]*=/d' |
  psql "$RESTORE_DATABASE_URL" -v ON_ERROR_STOP=1

count_table() {
  psql "$1" -Atqc "SELECT count(*) FROM \"$2\""
}
for table in User ScheduledJobLock AdminMfaRecoveryCode Profile PasswordResetCode RefreshToken Verification VerificationAsset Job Quote JobAsset PortfolioItem PaymentIntent PaymentAttempt EscrowTransaction Proof Dispute BankAccount Notification Chat ChatParticipant Message NotificationPreference SupportTicket SupportTicketMessage Activity AuditEvent IdempotencyKey LedgerReconciliationSnapshot LedgerEntry PayoutTransfer RefundTransfer NotificationOutbox PhoneOtpCode PushDeviceToken ProviderWebhookEvent; do
  source_count="$(count_table "$SOURCE_DATABASE_URL" "$table")"
  restore_count="$(count_table "$RESTORE_DATABASE_URL" "$table")"
  if [[ "$source_count" != "$restore_count" ]]; then
    echo "Restore verification failed for $table: source=$source_count restored=$restore_count" >&2
    exit 1
  fi
  echo "Verified table=$table rows=$restore_count"
done
echo "Backup/restore rehearsal passed. Store the encrypted artifact securely and remove it when policy permits."
