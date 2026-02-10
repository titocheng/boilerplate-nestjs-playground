import { Injectable } from '@nestjs/common';
import { eq, and } from 'drizzle-orm';
import { passwordResetTokens } from '../drizzle/schema';
import { BaseRepository } from './base.repository';

export interface CreatePasswordResetTokenData {
  id: string;
  token: string;
  userId: string;
  expiresAt: Date;
}

@Injectable()
export class PasswordResetRepository extends BaseRepository {
  /**
   * Create a new password reset token
   */
  async create(data: CreatePasswordResetTokenData) {
    await this.db.insert(passwordResetTokens).values({
      ...data,
      createdAt: new Date(),
    });
  }

  /**
   * Find a password reset token by token string
   */
  async findByToken(token: string) {
    const [result] = await this.db
      .select()
      .from(passwordResetTokens)
      .where(eq(passwordResetTokens.token, token))
      .limit(1);

    return result || null;
  }

  /**
   * Mark a token as used
   */
  async markAsUsed(token: string) {
    await this.db
      .update(passwordResetTokens)
      .set({ used: true })
      .where(eq(passwordResetTokens.token, token));
  }

  /**
   * Delete unused tokens for a user
   */
  async deleteUnusedByUserId(userId: string) {
    await this.db
      .delete(passwordResetTokens)
      .where(
        and(eq(passwordResetTokens.userId, userId), eq(passwordResetTokens.used, false)),
      );
  }
}

