import { Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { mfaTokens } from '../drizzle/schema';
import { BaseRepository } from './base.repository';

export interface CreateMfaTokenData {
  id: string;
  token: string;
  userId: string;
  expiresAt: Date;
}

@Injectable()
export class MfaTokenRepository extends BaseRepository {
  /**
   * Create a new MFA token
   */
  async create(data: CreateMfaTokenData) {
    await this.db.insert(mfaTokens).values({
      ...data,
      createdAt: new Date(),
    });
  }

  /**
   * Find an MFA token by token string
   */
  async findByToken(token: string) {
    const [result] = await this.db
      .select()
      .from(mfaTokens)
      .where(eq(mfaTokens.token, token))
      .limit(1);

    return result || null;
  }

  /**
   * Mark a token as used
   */
  async markAsUsed(token: string) {
    await this.db.update(mfaTokens).set({ used: true }).where(eq(mfaTokens.token, token));
  }

  /**
   * Delete MFA tokens for a user
   */
  async deleteByUserId(userId: string) {
    await this.db.delete(mfaTokens).where(eq(mfaTokens.userId, userId));
  }
}

