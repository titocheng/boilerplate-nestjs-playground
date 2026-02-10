import { Injectable } from '@nestjs/common';
import { eq, and } from 'drizzle-orm';
import { mfaBackupCodes } from '../drizzle/schema';
import { BaseRepository } from './base.repository';

export interface CreateMfaBackupCodeData {
  id: string;
  code: string;
  userId: string;
}

@Injectable()
export class MfaBackupCodeRepository extends BaseRepository {
  /**
   * Create a new MFA backup code
   */
  async create(data: CreateMfaBackupCodeData) {
    await this.db.insert(mfaBackupCodes).values({
      ...data,
      createdAt: new Date(),
    });
  }

  /**
   * Create multiple backup codes at once
   */
  async createMany(codes: CreateMfaBackupCodeData[]) {
    await this.db.insert(mfaBackupCodes).values(
      codes.map((code) => ({
        ...code,
        createdAt: new Date(),
      })),
    );
  }

  /**
   * Find all unused backup codes for a user
   */
  async findUnusedByUserId(userId: string) {
    return await this.db
      .select()
      .from(mfaBackupCodes)
      .where(and(eq(mfaBackupCodes.userId, userId), eq(mfaBackupCodes.used, false)));
  }

  /**
   * Find all backup codes for a user (used and unused)
   */
  async findByUserId(userId: string) {
    return await this.db.select().from(mfaBackupCodes).where(eq(mfaBackupCodes.userId, userId));
  }

  /**
   * Mark a backup code as used
   */
  async markAsUsed(code: string, userId: string) {
    await this.db
      .update(mfaBackupCodes)
      .set({ used: true, usedAt: new Date() })
      .where(and(eq(mfaBackupCodes.code, code), eq(mfaBackupCodes.userId, userId)));
  }

  /**
   * Delete all backup codes for a user
   */
  async deleteByUserId(userId: string) {
    await this.db.delete(mfaBackupCodes).where(eq(mfaBackupCodes.userId, userId));
  }

  /**
   * Count unused backup codes for a user
   */
  async countUnusedByUserId(userId: string) {
    const codes = await this.findUnusedByUserId(userId);
    return codes.length;
  }
}

