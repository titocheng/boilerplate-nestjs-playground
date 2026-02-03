import {
  Injectable,
  BadRequestException,
  UnauthorizedException,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DrizzleService } from '../drizzle/drizzle.service';
import { TotpService } from './totp.service';
import { BackupCodesService } from './backup-codes.service';
import { users, mfaTokens, mfaVerificationAttempts } from '../drizzle/schema';
import { eq, and, gte } from 'drizzle-orm';
import { v4 as uuidv4 } from 'uuid';
import * as bcrypt from 'bcrypt';
import * as crypto from 'crypto';

import { MfaMethod } from '../drizzle/schema';

@Injectable()
export class MfaService {
  constructor(
    private drizzle: DrizzleService,
    private totpService: TotpService,
    private backupCodesService: BackupCodesService,
    private configService: ConfigService,
  ) {}

  /**
   * Get MFA status for a user
   */
  async getMfaStatus(userId: string) {
    const [user] = await this.drizzle.db
      .select({
        mfaEnabled: users.mfaEnabled,
        mfaMethod: users.mfaMethod,
        totpVerified: users.totpVerified,
      })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    if (!user) {
      throw new NotFoundException('User not found');
    }

    const backupCodesCount = await this.backupCodesService.getRemainingCodesCount(userId);

    return {
      mfaEnabled: user.mfaEnabled,
      mfaMethod: user.mfaMethod,
      totpVerified: user.totpVerified,
      backupCodesRemaining: backupCodesCount,
    };
  }

  /**
   * Initialize TOTP setup - returns QR code and secret
   */
  async setupTotp(userId: string) {
    const [user] = await this.drizzle.db
      .select({
        email: users.email,
        mfaEnabled: users.mfaEnabled,
        totpVerified: users.totpVerified,
      })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    if (!user) {
      throw new NotFoundException('User not found');
    }

    // Generate new secret
    const secret = this.totpService.generateSecret();
    const encryptedSecret = this.totpService.encryptSecret(secret);

    // Store encrypted secret (not verified yet)
    await this.drizzle.db
      .update(users)
      .set({
        totpSecret: encryptedSecret,
        totpVerified: false,
      })
      .where(eq(users.id, userId));

    // Generate QR code
    const qrCodeDataUrl = await this.totpService.generateQRCode(user.email, secret);
    const manualEntryKey = this.totpService.formatSecretForDisplay(secret);
    const otpauthUri = this.totpService.generateOtpAuthUri(user.email, secret);

    return {
      secret, // Only shown once during setup
      qrCodeDataUrl,
      manualEntryKey,
      otpauthUri,
      issuer: this.configService.get('MFA_TOTP_ISSUER') || 'MyApp',
      accountName: user.email,
      instructions: [
        '1. Install an authenticator app (Google Authenticator, Microsoft Authenticator, or Authy)',
        '2. Scan the QR code or enter the secret key manually',
        '3. Enter the 6-digit code from your app to verify setup',
      ],
    };
  }

  /**
   * Verify TOTP setup and enable MFA
   */
  async verifyTotpSetup(userId: string, code: string) {
    const [user] = await this.drizzle.db
      .select({
        totpSecret: users.totpSecret,
        totpVerified: users.totpVerified,
      })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    if (!user || !user.totpSecret) {
      throw new BadRequestException('TOTP not initialized. Please run setup first.');
    }

    if (user.totpVerified) {
      throw new BadRequestException('TOTP is already verified and enabled');
    }

    // Decrypt and verify
    const secret = this.totpService.decryptSecret(user.totpSecret);
    const isValid = this.totpService.verifyToken(code, secret);

    if (!isValid) {
      throw new BadRequestException('Invalid TOTP code. Please try again.');
    }

    // Enable TOTP MFA
    await this.drizzle.db
      .update(users)
      .set({
        mfaEnabled: true,
        mfaMethod: 'TOTP',
        totpVerified: true,
      })
      .where(eq(users.id, userId));

    // Generate backup codes
    const backupCodes = await this.backupCodesService.generateBackupCodes(userId);

    return {
      message: 'TOTP MFA enabled successfully',
      backupCodes,
      warning: 'Save these backup codes in a secure location. They will not be shown again.',
    };
  }

  /**
   * Verify TOTP code during login
   */
  async verifyTotp(userId: string, code: string): Promise<boolean> {
    const [user] = await this.drizzle.db
      .select({
        totpSecret: users.totpSecret,
        totpVerified: users.totpVerified,
        mfaEnabled: users.mfaEnabled,
      })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    if (!user || !user.totpSecret || !user.totpVerified || !user.mfaEnabled) {
      return false;
    }

    const secret = this.totpService.decryptSecret(user.totpSecret);
    return this.totpService.verifyToken(code, secret);
  }

  /**
   * Generate new backup codes (requires password confirmation)
   */
  async generateBackupCodes(userId: string, password: string) {
    const [user] = await this.drizzle.db
      .select()
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    if (!user) {
      throw new NotFoundException('User not found');
    }

    // Verify password
    const isPasswordValid = await bcrypt.compare(password, user.password);

    if (!isPasswordValid) {
      throw new UnauthorizedException('Invalid password');
    }

    if (!user.mfaEnabled) {
      throw new BadRequestException('MFA must be enabled to generate backup codes');
    }

    const codes = await this.backupCodesService.generateBackupCodes(userId);

    return {
      backupCodes: codes,
      warning: 'Save these codes securely. They will not be shown again and old codes are now invalid.',
    };
  }

  /**
   * Disable MFA (requires password and optional MFA code)
   */
  async disableMfa(userId: string, password: string, mfaCode?: string) {
    const [user] = await this.drizzle.db
      .select()
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    if (!user) {
      throw new NotFoundException('User not found');
    }

    // Verify password
    const isPasswordValid = await bcrypt.compare(password, user.password);

    if (!isPasswordValid) {
      throw new UnauthorizedException('Invalid password');
    }

    // If MFA is enabled, require MFA code for extra security
    if (user.mfaEnabled && user.mfaMethod === 'TOTP' && mfaCode) {
      const isCodeValid = await this.verifyTotp(userId, mfaCode);
      if (!isCodeValid) {
        throw new UnauthorizedException('Invalid MFA code');
      }
    }

    // Disable MFA
    await this.drizzle.db
      .update(users)
      .set({
        mfaEnabled: false,
        mfaMethod: 'NONE',
        totpSecret: null,
        totpVerified: false,
        emailMfaEnabled: false,
      })
      .where(eq(users.id, userId));

    // Delete backup codes
    await this.backupCodesService.deleteAllBackupCodes(userId);

    return {
      message: 'MFA has been disabled successfully',
    };
  }

  /**
   * Create MFA token for login flow (temporary token before MFA verification)
   */
  async createMfaToken(userId: string): Promise<string> {
    const token = uuidv4();
    const expiryMinutes = parseInt(this.configService.get('MFA_TOKEN_EXPIRY') || '5', 10);
    
    const expiresAt = new Date();
    expiresAt.setMinutes(expiresAt.getMinutes() + expiryMinutes);

    await this.drizzle.db.insert(mfaTokens).values({
      id: crypto.randomUUID(),
      token,
      userId,
      expiresAt,
    });

    return token;
  }

  /**
   * Verify MFA token and get user ID
   */
  async verifyMfaToken(token: string): Promise<string | null> {
    const [mfaToken] = await this.drizzle.db
      .select()
      .from(mfaTokens)
      .where(eq(mfaTokens.token, token))
      .limit(1);

    if (!mfaToken || mfaToken.used || new Date() > mfaToken.expiresAt) {
      return null;
    }

    // Mark as used
    await this.drizzle.db
      .update(mfaTokens)
      .set({ used: true })
      .where(eq(mfaTokens.id, mfaToken.id));

    return mfaToken.userId;
  }

  /**
   * Log MFA verification attempt for security auditing
   */
  async logVerificationAttempt(
    userId: string,
    attemptType: MfaMethod,
    success: boolean,
    ipAddress?: string,
    userAgent?: string,
  ) {
    await this.drizzle.db.insert(mfaVerificationAttempts).values({
      id: crypto.randomUUID(),
      userId,
      attemptType,
      success,
      ipAddress,
      userAgent,
    });
  }

  /**
   * Check if user is rate limited due to too many failed attempts
   */
  async isRateLimited(userId: string): Promise<boolean> {
    const maxAttempts = parseInt(this.configService.get('MFA_MAX_ATTEMPTS') || '5', 10);
    const lockoutMinutes = parseInt(this.configService.get('MFA_LOCKOUT_DURATION') || '15', 10);

    const since = new Date();
    since.setMinutes(since.getMinutes() - lockoutMinutes);

    const failedAttemptsResult = await this.drizzle.db
      .select()
      .from(mfaVerificationAttempts)
      .where(
        and(
          eq(mfaVerificationAttempts.userId, userId),
          eq(mfaVerificationAttempts.success, false),
          gte(mfaVerificationAttempts.createdAt, since),
        ),
      );
    
    const failedAttempts = failedAttemptsResult.length;

    return failedAttempts >= maxAttempts;
  }

  /**
   * Reset MFA for a user (admin function)
   */
  async resetUserMfa(userId: string) {
    const [user] = await this.drizzle.db
      .select({
        id: users.id,
        email: users.email,
      })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    if (!user) {
      throw new NotFoundException('User not found');
    }

    // Disable MFA
    await this.drizzle.db
      .update(users)
      .set({
        mfaEnabled: false,
        mfaMethod: 'NONE',
        totpSecret: null,
        totpVerified: false,
        emailMfaEnabled: false,
      })
      .where(eq(users.id, userId));

    // Delete backup codes
    await this.backupCodesService.deleteAllBackupCodes(userId);

    // Delete any pending MFA tokens
    await this.drizzle.db
      .delete(mfaTokens)
      .where(eq(mfaTokens.userId, userId));

    return {
      message: `MFA has been reset for user ${user.email}`,
    };
  }
}
