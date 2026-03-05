import { BadRequestException, Injectable } from '@nestjs/common';
import { eq, or, ilike, and, desc, ne } from 'drizzle-orm';
import { users } from '../drizzle/schema';
import { BaseRepository } from './base.repository';

export interface CreateUserData {
  id: string;
  email: string;
  password: string;
  firstName?: string;
  lastName?: string;
}

export interface UpdateUserData {
  email?: string;
  firstName?: string;
  lastName?: string;
  isEmailVerified?: boolean;
  isActive?: boolean;
  mfaEnabled?: boolean;
  mfaMethod?: 'NONE' | 'TOTP' | 'EMAIL';
  totpSecret?: string | null;
  totpVerified?: boolean;
  emailMfaEnabled?: boolean;
  password?: string;
}

@Injectable()
export class UserRepository extends BaseRepository {
  /**
   * Find a user by ID
   */
  async findById(id: string) {
    const [user] = await this.db.select().from(users).where(eq(users.id, id)).limit(1);
    return user || null;
  }

  /**
   * Find a user by email
   */
  async findByEmail(email: string) {
    const [user] = await this.db.select().from(users).where(eq(users.email, email)).limit(1);
    return user || null;
  }

  /**
   * Get user profile fields (excludes password and MFA secrets)
   */
  async getProfileById(userId: string) {
    const [user] = await this.db
      .select({
        id: users.id,
        email: users.email,
        firstName: users.firstName,
        lastName: users.lastName,
        isEmailVerified: users.isEmailVerified,
        isActive: users.isActive,
        createdAt: users.createdAt,
        updatedAt: users.updatedAt,
      })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    return user || null;
  }

  /**
   * Get user MFA fields
   */
  async getMfaFieldsById(userId: string) {
    const [user] = await this.db
      .select({
        id: users.id,
        email: users.email,
        mfaEnabled: users.mfaEnabled,
        mfaMethod: users.mfaMethod,
        totpSecret: users.totpSecret,
        totpVerified: users.totpVerified,
        emailMfaEnabled: users.emailMfaEnabled,
      })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    return user || null;
  }

  /**
   * Create a new user
   */
  async create(data: CreateUserData) {
    const [user] = await this.db
      .insert(users)
      .values({
        ...data,
        createdAt: new Date(),
        updatedAt: new Date(),
      })
      .returning({
        id: users.id,
        email: users.email,
        firstName: users.firstName,
        lastName: users.lastName,
        isEmailVerified: users.isEmailVerified,
        createdAt: users.createdAt,
      });

    return user;
  }

  /**
   * Update a user by ID
   */
  async updateById(userId: string, data: UpdateUserData) {
    // Check email uniqueness if email is being updated
    if (data.email) {
      const [duplicateEmail] = await this.db
        .select({ id: users.id })
        .from(users)
        .where(
          and(
            eq(users.email, data.email),
            ne(users.id, userId) // exclude current user
          )
        )
        .limit(1);
    
      if (duplicateEmail) {
        throw new BadRequestException({
          errors: { email: 'Email already in use' },
        });
      }
    }
    

    const [user] = await this.db
      .update(users)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(users.id, userId))
      .returning({
        id: users.id,
        email: users.email,
        firstName: users.firstName,
        lastName: users.lastName,
        isEmailVerified: users.isEmailVerified,
        isActive: users.isActive,
        updatedAt: users.updatedAt,
      });

    return user || null;
  }

  /**
   * Update user password
   */
  async updatePassword(userId: string, hashedPassword: string) {
    await this.db.update(users).set({ password: hashedPassword }).where(eq(users.id, userId));
  }

  /**
   * Update email verification status
   */
  async setEmailVerified(email: string, verified: boolean) {
    await this.db.update(users).set({ isEmailVerified: verified }).where(eq(users.email, email));
  }

  /**
   * Deactivate a user
   */
  async deactivate(userId: string) {
    const [user] = await this.db
      .update(users)
      .set({ isActive: false })
      .where(eq(users.id, userId))
      .returning({
        id: users.id,
        email: users.email,
        isActive: users.isActive,
      });

    return user || null;
  }

  /**
   * Delete a user
   */
  async delete(userId: string) {
    await this.db.delete(users).where(eq(users.id, userId));
  }

  /**
   * Set MFA settings for a user
   */
  async setMfaSettings(
    userId: string,
    settings: {
      mfaEnabled?: boolean;
      mfaMethod?: 'NONE' | 'TOTP' | 'EMAIL';
      totpSecret?: string | null;
      totpVerified?: boolean;
      emailMfaEnabled?: boolean;
    },
  ) {
    await this.db.update(users).set(settings).where(eq(users.id, userId));
  }

  /**
   * Get all users with pagination and search
   */
  async findAll(options: {
    page?: number;
    limit?: number;
    search?: string;
    excludeUserId?: string;
  }) {
    const { page = 1, limit = 10, search, excludeUserId } = options;
    const skip = (page - 1) * limit;

    const searchCondition = search
      ? or(
          ilike(users.email, `%${search}%`),
          ilike(users.firstName, `%${search}%`),
          ilike(users.lastName, `%${search}%`),
        )
      : undefined;

    const whereCondition =
      excludeUserId && searchCondition
        ? and(ne(users.id, excludeUserId), searchCondition)
        : excludeUserId
          ? ne(users.id, excludeUserId)
          : searchCondition;

    const [usersList, totalResult] = await Promise.all([
      this.db
        .select({
          id: users.id,
          email: users.email,
          firstName: users.firstName,
          lastName: users.lastName,
          isEmailVerified: users.isEmailVerified,
          isActive: users.isActive,
          createdAt: users.createdAt,
          updatedAt: users.updatedAt,
        })
        .from(users)
        .where(whereCondition)
        .limit(limit)
        .offset(skip)
        .orderBy(desc(users.createdAt)),
      whereCondition
        ? this.db
            .select()
            .from(users)
            .where(whereCondition)
            .then((r) => r.length)
        : this.db
            .select()
            .from(users)
            .then((r) => r.length),
    ]);

    return {
      users: usersList,
      total: totalResult,
    };
  }
}

