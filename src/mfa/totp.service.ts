import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { generateSecret, generateSync, verifySync, generateURI } from 'otplib';
import * as QRCode from 'qrcode';
import * as crypto from 'crypto';

@Injectable()
export class TotpService {
  private readonly algorithm = 'aes-256-gcm';
  private readonly encryptionKey: Buffer;

  constructor(private configService: ConfigService) {
    const key = this.configService.get<string>('MFA_ENCRYPTION_KEY') || 
                this.configService.get<string>('mfa.encryptionKey') ||
                process.env.MFA_ENCRYPTION_KEY;
    
    if (!key || key.length !== 32) {
      throw new Error(
        'MFA_ENCRYPTION_KEY must be exactly 32 characters. ' +
        'Add it to your .env file: MFA_ENCRYPTION_KEY=your-32-char-key-here'
      );
    }
    this.encryptionKey = Buffer.from(key, 'utf8');
  }

  /**
   * Generate a new TOTP secret (Base32 encoded)
   */
  generateSecret(): string {
    return generateSecret();
  }

  /**
   * Encrypt TOTP secret for storage
   */
  encryptSecret(secret: string): string {
    const iv = crypto.randomBytes(16);
    const cipher = crypto.createCipheriv(this.algorithm, this.encryptionKey, iv);
    
    let encrypted = cipher.update(secret, 'utf8', 'hex');
    encrypted += cipher.final('hex');
    
    const authTag = cipher.getAuthTag();
    
    // Format: iv:authTag:encrypted
    return `${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted}`;
  }

  /**
   * Decrypt TOTP secret from storage
   */
  decryptSecret(encryptedData: string): string {
    const parts = encryptedData.split(':');
    if (parts.length !== 3) {
      throw new Error('Invalid encrypted data format');
    }

    const iv = Buffer.from(parts[0], 'hex');
    const authTag = Buffer.from(parts[1], 'hex');
    const encrypted = parts[2];

    const decipher = crypto.createDecipheriv(this.algorithm, this.encryptionKey, iv);
    decipher.setAuthTag(authTag);

    let decrypted = decipher.update(encrypted, 'hex', 'utf8');
    decrypted += decipher.final('utf8');

    return decrypted;
  }

  /**
   * Generate QR code data URL for authenticator apps
   */
  async generateQRCode(email: string, secret: string): Promise<string> {
    const issuer = this.configService.get<string>('MFA_TOTP_ISSUER') || 'MyApp';
    const otpauth = generateURI({
      secret,
      label: email,
      issuer,
    });
    
    return await QRCode.toDataURL(otpauth);
  }

  /**
   * Generate the otpauth URI for manual entry
   */
  generateOtpAuthUri(email: string, secret: string): string {
    const issuer = this.configService.get<string>('MFA_TOTP_ISSUER') || 'MyApp';
    return generateURI({
      secret,
      label: email,
      issuer,
    });
  }

  /**
   * Verify TOTP code
   * Uses epochTolerance for time drift (in seconds)
   * Default: 30 seconds = 1 time step window
   */
  verifyToken(token: string, secret: string): boolean {
    try {
      // epochTolerance is in seconds (30 = 1 window before/after current)
      const windowSteps = parseInt(this.configService.get<string>('MFA_TOTP_WINDOW') || '1', 10);
      const epochTolerance = windowSteps * 30; // Convert to seconds
      
      const result = verifySync({
        token,
        secret,
        epochTolerance,
      });
      
      return result.valid;
    } catch (error) {
      return false;
    }
  }

  /**
   * Format secret for manual entry (with spaces every 4 characters)
   */
  formatSecretForDisplay(secret: string): string {
    return secret.match(/.{1,4}/g)?.join(' ') || secret;
  }

  /**
   * Generate a time-based token (for testing/debug purposes)
   */
  generateToken(secret: string): string {
    return generateSync({ secret });
  }
}
