import { Injectable } from '@nestjs/common';
import * as crypto from 'crypto';
import * as bcrypt from 'bcrypt';
import { DrizzleService } from '../drizzle/drizzle.service';
import { mfaBackupCodes } from '../drizzle/schema';
import { eq, and } from 'drizzle-orm';

@Injectable()
export class BackupCodesService {
  constructor(private drizzle: DrizzleService) {}

  /**
   * Generate a single backup code (8 alphanumeric characters)
   */
  private generateCode(): string {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    let code = '';
    
    const randomBytes = crypto.randomBytes(8);
    for (let i = 0; i < 8; i++) {
      code += chars[randomBytes[i] % chars.length];
    }
    
    return code;
  }

  /**
   * Generate multiple unique backup codes
   */
  async generateBackupCodes(userId: string, count: number = 10): Promise<string[]> {
    // Delete all existing backup codes for this user
    await this.drizzle.db
      .delete(mfaBackupCodes)
      .where(eq(mfaBackupCodes.userId, userId));

    const codes: string[] = [];
    const codeSet = new Set<string>();

    // Generate unique codes
    while (codeSet.size < count) {
      codeSet.add(this.generateCode());
    }

    codes.push(...Array.from(codeSet));

    // Hash and store codes
    const hashedCodes = await Promise.all(
      codes.map(async (code) => ({
        id: crypto.randomUUID(),
        userId,
        code: await bcrypt.hash(code, 10),
      })),
    );

    await this.drizzle.db.insert(mfaBackupCodes).values(hashedCodes);

    // Return plain text codes (only time they'll be shown)
    return codes;
  }

  /**
   * Verify a backup code and mark it as used
   */
  async verifyBackupCode(userId: string, code: string): Promise<boolean> {
    const backupCodes = await this.drizzle.db
      .select()
      .from(mfaBackupCodes)
      .where(and(eq(mfaBackupCodes.userId, userId), eq(mfaBackupCodes.used, false)));

    for (const backupCode of backupCodes) {
      const isValid = await bcrypt.compare(code, backupCode.code);
      
      if (isValid) {
        // Mark as used
        await this.drizzle.db
          .update(mfaBackupCodes)
          .set({
            used: true,
            usedAt: new Date(),
          })
          .where(eq(mfaBackupCodes.id, backupCode.id));
        
        return true;
      }
    }

    return false;
  }

  /**
   * Get count of remaining backup codes
   */
  async getRemainingCodesCount(userId: string): Promise<number> {
    const result = await this.drizzle.db
      .select()
      .from(mfaBackupCodes)
      .where(and(eq(mfaBackupCodes.userId, userId), eq(mfaBackupCodes.used, false)));
    return result.length;
  }

  /**
   * Check if user has any backup codes
   */
  async hasBackupCodes(userId: string): Promise<boolean> {
    const count = await this.getRemainingCodesCount(userId);
    return count > 0;
  }

  /**
   * Delete all backup codes for a user
   */
  async deleteAllBackupCodes(userId: string): Promise<void> {
    await this.drizzle.db
      .delete(mfaBackupCodes)
      .where(eq(mfaBackupCodes.userId, userId));
  }
}

