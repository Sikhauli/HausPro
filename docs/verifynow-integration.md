# VerifyNow identity verification

HausPro uses VerifyNow from the API server only. The mobile app never receives the provider API key.

## Checks performed

1. Validate the 13-digit South African ID checksum locally.
2. Send the front and back of the ID card to `POST /api/external/id-document-verify` with `bundle=id_document_verification` for document OCR/authentication.
3. Compare the current selfie with the Home Affairs reference photo using `POST /api/external/facematch` with `bundle=facematch`.
4. Save the submitted images through HausPro's upload service (including configured malware scanning), associate them with the user's verification record, and write a minimal audit event with provider request IDs and verdicts.
5. Continue to phone OTP and the existing professional review workflow. A provider pass is not, by itself, a HausPro admin approval.

Raw ID numbers and provider image payloads are not stored in HausPro database records or audit metadata.

## Environment

Local development uses sandbox mode:

```dotenv
VERIFYNOW_API_KEY=your_verify_now_api_key
VERIFYNOW_MODE=sandbox
```

Set both in the API service's secret/environment configuration. Do not put the key in Expo variables, the mobile app, source control, logs, or support tickets.

Production requires `VERIFYNOW_API_KEY` and `VERIFYNOW_MODE=production`. Confirm the account is enabled for the required services and has credits before switching to production mode.

## Credit and privacy considerations

Sandbox requests are intended for testing. Production checks consume VerifyNow credits. The current flow makes two provider requests per submission (ID document verification and Home Affairs face match); confirm current pricing and credit charges in the VerifyNow dashboard before enabling live checks.

The user must provide explicit biometric-comparison consent before submission. Configure retention and private object storage according to HausPro's POPIA/privacy obligations. Do not treat a missing or unknown provider status as an approval. Provider errors are returned as retryable failures; completed negative or in-review verdicts remain unapproved and available for the existing review workflow.

## Validation

The automated suite tests the South African ID checksum validator. CI verifies compilation, mobile typechecking/linting, route registration and Expo exports. A successful CI run does not replace a real VerifyNow sandbox test using the account's own credentials.
