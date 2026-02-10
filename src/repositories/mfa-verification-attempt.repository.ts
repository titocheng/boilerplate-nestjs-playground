import { Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { mfaVerificationAttempts, MfaMethod } from '../drizzle/schema';
import { BaseRepository } from './base.repository';

export interface CreateMfaVerificationAttemptData {
  id: string;
  userId: string;
  attemptType: MfaMethod;
  success: boolean;
  ipAddress?: string;
  userAgent?: string;
}

@Injectable()
export class MfaVerificationAttemptRepository extends BaseRepository {
  /**
   * Create a new MFA verification attempt
   */
  async create(data: CreateMfaVerificationAttemptData) {
    await this.db.insert(mfaVerificationAttempts).values({
      ...data,
      createdAt: new Date(),
    });
  }

  /**
   * Find verification attempts for a user
   */
  async findByUserId(userId: string) {
    return await this.db
      .select()
      .from(mfaVerificationAttempts)
      .where(eq(mfaVerificationAttempts.userId, userId));
  }
}

