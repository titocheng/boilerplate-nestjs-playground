import { Injectable } from '@nestjs/common';
import { eq, and, desc, ilike, sql } from 'drizzle-orm';
import {
  organizations,
  organizationMembers,
  organizationInvitations,
  users,
} from '../drizzle/schema';
import { BaseRepository } from './base.repository';

export interface CreateOrganizationData {
  id: string;
  name: string;
  slug: string;
  description?: string;
  logoUrl?: string;
  website?: string;
  createdBy: string;
}

export interface UpdateOrganizationData {
  name?: string;
  slug?: string;
  description?: string;
  logoUrl?: string;
  website?: string;
}

export interface CreateInvitationData {
  id: string;
  organizationId: string;
  email: string;
  token: string;
  role: string;
  invitedBy: string;
  expiresAt: Date;
}

@Injectable()
export class OrganizationRepository extends BaseRepository {
  async findById(id: string) {
    const [organization] = await this.db
      .select()
      .from(organizations)
      .where(eq(organizations.id, id))
      .limit(1);
    return organization || null;
  }

  async findBySlug(slug: string) {
    const [organization] = await this.db
      .select()
      .from(organizations)
      .where(eq(organizations.slug, slug))
      .limit(1);
    return organization || null;
  }

  async getOrganizationWithMembers(id: string) {
    const organization = await this.findById(id);
    if (!organization) return null;

    const members = await this.db
      .select({
        userId: organizationMembers.userId,
        role: organizationMembers.role,
        joinedAt: organizationMembers.joinedAt,
        email: users.email,
        firstName: users.firstName,
        lastName: users.lastName,
        isActive: users.isActive,
      })
      .from(organizationMembers)
      .innerJoin(users, eq(users.id, organizationMembers.userId))
      .where(eq(organizationMembers.organizationId, id))
      .orderBy(organizationMembers.joinedAt);

    return { organization, members };
  }

  async create(data: CreateOrganizationData) {
    const [organization] = await this.db
      .insert(organizations)
      .values({
        ...data,
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      })
      .returning();

    return organization;
  }

  async update(id: string, data: UpdateOrganizationData) {
    const [organization] = await this.db
      .update(organizations)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(organizations.id, id))
      .returning();

    return organization || null;
  }

  async delete(id: string) {
    await this.db.delete(organizations).where(eq(organizations.id, id));
  }

  async addMember(organizationId: string, userId: string, role: string) {
    const [member] = await this.db
      .insert(organizationMembers)
      .values({
        organizationId,
        userId,
        role,
        joinedAt: new Date(),
        updatedAt: new Date(),
      })
      .returning();

    return member;
  }

  async removeMember(organizationId: string, userId: string) {
    await this.db
      .delete(organizationMembers)
      .where(
        and(
          eq(organizationMembers.organizationId, organizationId),
          eq(organizationMembers.userId, userId),
        ),
      );
  }

  async updateMemberRole(organizationId: string, userId: string, role: string) {
    const [member] = await this.db
      .update(organizationMembers)
      .set({ role, updatedAt: new Date() })
      .where(
        and(
          eq(organizationMembers.organizationId, organizationId),
          eq(organizationMembers.userId, userId),
        ),
      )
      .returning();

    return member || null;
  }

  async getUserOrganizationRole(organizationId: string, userId: string) {
    const [member] = await this.db
      .select({ role: organizationMembers.role })
      .from(organizationMembers)
      .where(
        and(
          eq(organizationMembers.organizationId, organizationId),
          eq(organizationMembers.userId, userId),
        ),
      )
      .limit(1);

    return member?.role || null;
  }

  async isMember(organizationId: string, userId: string) {
    const [member] = await this.db
      .select()
      .from(organizationMembers)
      .where(
        and(
          eq(organizationMembers.organizationId, organizationId),
          eq(organizationMembers.userId, userId),
        ),
      )
      .limit(1);

    return !!member;
  }

  async getUserOrganizations(userId: string) {
    return this.db
      .select({
        organizationId: organizations.id,
        name: organizations.name,
        slug: organizations.slug,
        description: organizations.description,
        isActive: organizations.isActive,
        role: organizationMembers.role,
        joinedAt: organizationMembers.joinedAt,
      })
      .from(organizationMembers)
      .innerJoin(organizations, eq(organizations.id, organizationMembers.organizationId))
      .where(eq(organizationMembers.userId, userId))
      .orderBy(desc(organizationMembers.joinedAt));
  }

  async createInvitation(data: CreateInvitationData) {
    const [invitation] = await this.db
      .insert(organizationInvitations)
      .values({
        id: data.id,
        organizationId: data.organizationId,
        email: data.email,
        token: data.token,
        role: data.role,
        invitedBy: data.invitedBy,
        expiresAt: data.expiresAt,
        used: false,
        createdAt: new Date(),
      })
      .returning();

    return invitation;
  }

  async findInvitationByToken(token: string) {
    const [invitation] = await this.db
      .select()
      .from(organizationInvitations)
      .where(eq(organizationInvitations.token, token))
      .limit(1);

    return invitation || null;
  }

  async findInvitationByEmail(organizationId: string, email: string) {
    const [invitation] = await this.db
      .select()
      .from(organizationInvitations)
      .where(
        and(
          eq(organizationInvitations.organizationId, organizationId),
          eq(organizationInvitations.email, email),
        ),
      )
      .limit(1);

    return invitation || null;
  }

  async updateInvitationStatus(token: string, used: boolean) {
    await this.db
      .update(organizationInvitations)
      .set({ used })
      .where(eq(organizationInvitations.token, token));
  }

  async search(options: { page: number; limit: number; search?: string }) {
    const { page, limit, search } = options;
    const offset = (page - 1) * limit;

    const searchCondition = search ? ilike(organizations.name, `%${search}%`) : undefined;

    const [orgsList, totalResult] = await Promise.all([
      this.db
        .select({
          id: organizations.id,
          name: organizations.name,
          slug: organizations.slug,
          description: organizations.description,
          isActive: organizations.isActive,
          createdAt: organizations.createdAt,
        })
        .from(organizations)
        .where(searchCondition)
        .limit(limit)
        .offset(offset)
        .orderBy(desc(organizations.createdAt)),
      searchCondition
        ? this.db
            .select({ count: sql<number>`count(*)` })
            .from(organizations)
            .where(searchCondition)
            .then((r) => Number(r[0]?.count || 0))
        : this.db
            .select({ count: sql<number>`count(*)` })
            .from(organizations)
            .then((r) => Number(r[0]?.count || 0)),
    ]);

    return { organizations: orgsList, total: Number(totalResult) };
  }

  async getOwnerCount(organizationId: string): Promise<number> {
    const result = await this.db
      .select({ count: sql<number>`count(*)` })
      .from(organizationMembers)
      .where(
        and(
          eq(organizationMembers.organizationId, organizationId),
          eq(organizationMembers.role, 'owner'),
        ),
      );

    return Number(result[0]?.count || 0);
  }

  async getMemberCount(organizationId: string): Promise<number> {
    const result = await this.db
      .select({ count: sql<number>`count(*)` })
      .from(organizationMembers)
      .where(eq(organizationMembers.organizationId, organizationId));

    return Number(result[0]?.count || 0);
  }
}
