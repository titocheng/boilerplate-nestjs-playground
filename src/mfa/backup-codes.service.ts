import { Injectable } from '@nestjs/common';
import * as crypto from 'crypto';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class BackupCodesService {
  constructor(private prisma: PrismaService) {}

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
    await this.prisma.mfaBackupCode.deleteMany({
      where: { userId },
    });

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
        userId,
        code: await bcrypt.hash(code, 10),
      })),
    );

    await this.prisma.mfaBackupCode.createMany({
      data: hashedCodes,
    });

    // Return plain text codes (only time they'll be shown)
    return codes;
  }

  /**
   * Verify a backup code and mark it as used
   */
  async verifyBackupCode(userId: string, code: string): Promise<boolean> {
    const backupCodes = await this.prisma.mfaBackupCode.findMany({
      where: {
        userId,
        used: false,
      },
    });

    for (const backupCode of backupCodes) {
      const isValid = await bcrypt.compare(code, backupCode.code);
      
      if (isValid) {
        // Mark as used
        await this.prisma.mfaBackupCode.update({
          where: { id: backupCode.id },
          data: {
            used: true,
            usedAt: new Date(),
          },
        });
        
        return true;
      }
    }

    return false;
  }

  /**
   * Get count of remaining backup codes
   */
  async getRemainingCodesCount(userId: string): Promise<number> {
    return await this.prisma.mfaBackupCode.count({
      where: {
        userId,
        used: false,
      },
    });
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
    await this.prisma.mfaBackupCode.deleteMany({
      where: { userId },
    });
  }
}

