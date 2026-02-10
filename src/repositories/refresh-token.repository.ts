import { Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { refreshTokens } from '../drizzle/schema';
import { BaseRepository } from './base.repository';

export interface CreateRefreshTokenData {
  id: string;
  token: string;
  userId: string;
  expiresAt: Date;
}

@Injectable()
export class RefreshTokenRepository extends BaseRepository {
  /**
   * Create a new refresh token
   */
  async create(data: CreateRefreshTokenData) {
    await this.db.insert(refreshTokens).values({
      ...data,
      createdAt: new Date(),
    });
  }

  /**
   * Find all refresh tokens for a user
   */
  async findByUserId(userId: string) {
    return await this.db.select().from(refreshTokens).where(eq(refreshTokens.userId, userId));
  }

  /**
   * Delete a specific refresh token by ID
   */
  async deleteById(tokenId: string) {
    await this.db.delete(refreshTokens).where(eq(refreshTokens.id, tokenId));
  }

  /**
   * Delete all refresh tokens for a user
   */
  async deleteByUserId(userId: string) {
    await this.db.delete(refreshTokens).where(eq(refreshTokens.userId, userId));
  }
}

