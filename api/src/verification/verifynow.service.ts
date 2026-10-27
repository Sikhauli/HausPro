import { BadGatewayException, BadRequestException, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'crypto';
import { VerificationAssetKind } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { UploadsService } from '../uploads/uploads.service';
import { VerificationService } from './verification.service';

type ProviderResult = { success?: boolean; requestId?: string; results?: any; error?: string; code?: string };

@Injectable()
export class VerifyNowService {
  private readonly baseUrl = 'https://www.verifynow.co.za/api/external';

  constructor(
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
    private readonly uploads: UploadsService,
    private readonly verification: VerificationService,
  ) {}

  static isValidSouthAfricanId(idNumber: string): boolean {
    if (!/^\d{13}$/.test(idNumber)) return false;
    const year = Number(idNumber.slice(0, 2));
    const month = Number(idNumber.slice(2, 4));
    const day = Number(idNumber.slice(4, 6));
    if (month < 1 || month > 12 || day < 1 || day > 31 || year < 0 || year > 99) return false;
    let sum = 0;
    for (let i = 0; i < 12; i++) {
      let digit = Number(idNumber[i]);
      if (i % 2 === 1) {
        digit *= 2;
        if (digit > 9) digit -= 9;
      }
      sum += digit;
    }
    return (10 - (sum % 10)) % 10 === Number(idNumber[12]);
  }

  async verify(userId: string, idNumber: string, front: Express.Multer.File, back: Express.Multer.File, selfie: Express.Multer.File) {
    const apiKey = this.config.get<string>('VERIFYNOW_API_KEY');
    const mode = this.config.get<string>('VERIFYNOW_MODE', 'sandbox');
    if (!apiKey) throw new ServiceUnavailableException('Identity verification is not configured. Please try again later.');
    if (!VerifyNowService.isValidSouthAfricanId(idNumber)) throw new BadRequestException('Enter a valid 13-digit South African ID number.');

    const profile = await this.prisma.profile.findUnique({ where: { userId }, select: { verificationStatus: true } });
    if (profile?.verificationStatus === 'VERIFIED') throw new BadRequestException('Your account is already verified.');

    // Run malware scanning and private storage before sending images to the provider.
    const savedFront = await this.uploads.save(front, 'verification');
    const savedBack = await this.uploads.save(back, 'verification');
    const savedSelfie = await this.uploads.save(selfie, 'verification');

    let idDocument: ProviderResult;
    let faceMatch: ProviderResult;
    let documentStatus = '';
    let faceStatus = '';
    let approved = false;
    try {
      idDocument = await this.requestDocumentCheck(apiKey, mode, front, back);
      const doc = idDocument.results?.id_verification ?? idDocument.results?.document_verification ?? {};
      const extractedId = String(doc.document_number ?? doc.id_number ?? doc.IDNumber ?? '').replace(/\\D/g, '');
      if (extractedId && extractedId !== idNumber) {
        throw new BadRequestException('The ID number on your document does not match the number entered. Check the number or retake your photos.');
      }

      faceMatch = await this.requestFaceMatch(apiKey, mode, idNumber, selfie);
      documentStatus = this.normalizeStatus(doc.status ?? doc.verification_status);
      faceStatus = this.normalizeStatus(faceMatch.results?.face_match?.status ?? faceMatch.results?.status);
      approved = documentStatus === 'approved' && faceStatus === 'approved';
    } catch (error) {
      await Promise.all([savedFront, savedBack, savedSelfie].map((path) => this.uploads.deleteManagedUpload(path).catch(() => undefined)));
      throw error;
    }

    // Raw ID numbers and provider image payloads are never written to our database or logs.
    await this.verification.asset(userId, VerificationAssetKind.ID_FRONT, savedFront);
    await this.verification.asset(userId, VerificationAssetKind.ID_BACK, savedBack);
    await this.verification.asset(userId, VerificationAssetKind.SELFIE, savedSelfie);

    await this.prisma.auditEvent.create({
      data: {
        userId,
        action: 'VERIFYNOW_IDENTITY_CHECK_COMPLETED',
        resourceType: 'Verification',
        metadata: {
          provider: 'VerifyNow',
          mode,
          documentStatus: documentStatus || 'unknown',
          faceMatchStatus: faceStatus || 'unknown',
          documentRequestId: idDocument.requestId ?? null,
          faceMatchRequestId: faceMatch.requestId ?? null,
          providerApproved: approved,
        },
      },
    });

    return {
      provider: 'VerifyNow',
      mode,
      documentStatus: documentStatus || 'in_review',
      faceMatchStatus: faceStatus || 'in_review',
      providerApproved: approved,
      nextStep: 'phone_verification',
      message: approved
        ? 'Your ID document and identity match checks passed. Verify your phone to continue.'
        : 'Your documents were received. One or more checks need review before approval.',
    };
  }

  private normalizeStatus(value: unknown): string {
    const status = String(value ?? '').trim().toLowerCase().replace(/[\s-]+/g, '_');
    if (['approved', 'verified', 'match', 'passed', 'success'].includes(status)) return 'approved';
    if (['declined', 'rejected', 'no_match', 'failed'].includes(status)) return 'declined';
    if (['in_review', 'pending', 'review', 'pending_review'].includes(status)) return 'in_review';
    return '';
  }

  private async requestDocumentCheck(apiKey: string, mode: string, front: Express.Multer.File, back: Express.Multer.File): Promise<ProviderResult> {
    const form = new FormData();
    form.append('bundle', 'id_document_verification');
    form.append('mode', mode);
    form.append('document_type', 'Identity Card');
    form.append('issuing_country', 'ZAF');
    form.append('front_image', new Blob([new Uint8Array(front.buffer)], { type: front.mimetype }), front.originalname || 'id-front.jpg');
    form.append('back_image', new Blob([new Uint8Array(back.buffer)], { type: back.mimetype }), back.originalname || 'id-back.jpg');
    return this.providerRequest('/id-document-verify', apiKey, form, randomUUID());
  }

  private async requestFaceMatch(apiKey: string, mode: string, idNumber: string, selfie: Express.Multer.File): Promise<ProviderResult> {
    const body = {
      bundle: 'facematch',
      mode,
      id_number: idNumber,
      selfie_image_base64: selfie.buffer.toString('base64'),
    };
    return this.providerRequest('/facematch', apiKey, JSON.stringify(body), randomUUID(), true);
  }

  private async providerRequest(path: string, apiKey: string, body: FormData | string, idempotencyKey: string, json = false): Promise<ProviderResult> {
    let response: Response;
    try {
      response = await fetch(`${this.baseUrl}${path}`, {
        method: 'POST',
        headers: {
          'x-api-key': apiKey,
          'Idempotency-Key': idempotencyKey,
          ...(json ? { 'Content-Type': 'application/json' } : {}),
        },
        body: body as BodyInit,
        signal: AbortSignal.timeout(55_000),
      });
    } catch {
      throw new ServiceUnavailableException('VerifyNow could not be reached. Your documents have not been approved; please retry.');
    }
    const payload = await response.json().catch(() => ({})) as ProviderResult;
    if (!response.ok) {
      // Do not forward provider response bodies; they may contain sensitive identifiers.
      if (response.status === 429 || response.status >= 500) {
        throw new ServiceUnavailableException('Identity verification is temporarily unavailable. Please retry later.');
      }
      if (response.status === 402) throw new BadGatewayException('Identity verification credits are unavailable. Please contact support.');
      throw new BadGatewayException('The identity provider could not complete this check. Review your photos and try again.');
    }
    if (payload.success === false) throw new BadGatewayException('The identity provider could not complete this check. Please try again.');
    return payload;
  }
}
