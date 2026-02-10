import { Injectable } from '@nestjs/common';
import { eq, and } from 'drizzle-orm';
import { emailVerificationTokens } from '../drizzle/schema';
import { BaseRepository } from './base.repository';

export interface CreateEmailVerificationTokenData {
  id: string;
  token: string;
  email: string;
  expiresAt: Date;
}

@Injectable()
export class EmailVerificationRepository extends BaseRepository {
  /**
   * Create a new email verification token
   */
  async create(data: CreateEmailVerificationTokenData) {
    await this.db.insert(emailVerificationTokens).values({
      ...data,
      createdAt: new Date(),
    });
  }

  /**
   * Find a verification token by token string
   */
  async findByToken(token: string) {
    const [result] = await this.db
      .select()
      .from(emailVerificationTokens)
      .where(eq(emailVerificationTokens.token, token))
      .limit(1);

    return result || null;
  }

  /**
   * Mark a token as used
   */
  async markAsUsed(token: string) {
    await this.db
      .update(emailVerificationTokens)
      .set({ used: true })
      .where(eq(emailVerificationTokens.token, token));
  }

  /**
   * Delete unused tokens for an email
   */
  async deleteUnusedByEmail(email: string) {
    await this.db
      .delete(emailVerificationTokens)
      .where(
        and(eq(emailVerificationTokens.email, email), eq(emailVerificationTokens.used, false)),
      );
  }
}

