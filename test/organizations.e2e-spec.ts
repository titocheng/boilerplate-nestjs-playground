import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { AppModule } from './../src/app.module';
import { DrizzleService } from '../src/drizzle/drizzle.service';
import * as bcrypt from 'bcrypt';

describe('Organizations (e2e)', () => {
  let app: INestApplication;
  let drizzle: DrizzleService;
  let authToken: string;
  let organizationId: string;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    drizzle = moduleFixture.get<DrizzleService>(DrizzleService);

    await app.init();

    drizzle = moduleFixture.get<DrizzleService>(DrizzleService);
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await drizzle.db.execute(`
      DELETE FROM organization_members;
      DELETE FROM organization_invitations;
      DELETE FROM organizations;
      DELETE FROM users WHERE email LIKE 'test-org-organization%@example.com';
    `);

    const hashedPassword = await bcrypt.hash('TestPassword123!', 12);

    await drizzle.db.insert(drizzle.db.schema.users).values({
      id: crypto.randomUUID(),
      email: 'test-org-user@example.com',
      password: hashedPassword,
      firstName: 'Test',
      lastName: 'User',
      isEmailVerified: true,
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const loginResponse = await request(app.getHttpServer()).post('/auth/login').send({
      email: 'test-org-user@example.com',
      password: 'TestPassword123!',
    });

    authToken = loginResponse.body.tokens.accessToken;
  });

  describe('POST /organizations', () => {
    it('should create a new organization', async () => {
      const createDto = {
        name: 'Test Organization',
        slug: 'test-organization',
        description: 'A test organization',
      };

      const response = await request(app.getHttpServer())
        .post('/organizations')
        .set('Authorization', `Bearer ${authToken}`)
        .send(createDto)
        .expect(201);

      expect(response.body.message).toBe('Organization created successfully');
      expect(response.body.organization).toBeDefined();
      expect(response.body.organization.organization.name).toBe(createDto.name);
      expect(response.body.organization.members).toHaveLength(1);
      organizationId = response.body.organization.organization.id;
    });

    it('should fail with duplicate slug', async () => {
      const createDto = {
        name: 'Test Organization',
        slug: 'test-organization',
      };

      await request(app.getHttpServer())
        .post('/organizations')
        .set('Authorization', `Bearer ${authToken}`)
        .send(createDto)
        .expect(201);

      await request(app.getHttpServer())
        .post('/organizations')
        .set('Authorization', `Bearer ${authToken}`)
        .send(createDto)
        .expect(400);
    });

    it('should fail with invalid slug format', async () => {
      const createDto = {
        name: 'Test Organization',
        slug: 'Test_Organization',
      };

      await request(app.getHttpServer())
        .post('/organizations')
        .set('Authorization', `Bearer ${authToken}`)
        .send(createDto)
        .expect(400);
    });

    it('should require authentication', async () => {
      const createDto = {
        name: 'Test Organization',
        slug: 'test-organization',
      };

      await request(app.getHttpServer()).post('/organizations').send(createDto).expect(401);
    });
  });

  describe('GET /organizations', () => {
    it('should get user organizations', async () => {
      const createDto = {
        name: 'Test Organization',
        slug: 'test-organization',
      };

      await request(app.getHttpServer())
        .post('/organizations')
        .set('Authorization', `Bearer ${authToken}`)
        .send(createDto);

      const response = await request(app.getHttpServer())
        .get('/organizations')
        .set('Authorization', `Bearer ${authToken}`)
        .expect(200);

      expect(response.body.message).toBe('User organizations retrieved successfully');
      expect(response.body.organizations).toHaveLength(1);
    });

    it('should require authentication', async () => {
      await request(app.getHttpServer()).get('/organizations').expect(401);
    });
  });

  describe('GET /organizations/:id', () => {
    beforeEach(async () => {
      const createDto = {
        name: 'Test Organization',
        slug: 'test-organization',
      };

      const response = await request(app.getHttpServer())
        .post('/organizations')
        .set('Authorization', `Bearer ${authToken}`)
        .send(createDto);

      organizationId = response.body.organization.organization.id;
    });

    it('should get organization details', async () => {
      const response = await request(app.getHttpServer())
        .get(`/organizations/${organizationId}`)
        .set('Authorization', `Bearer ${authToken}`)
        .expect(200);

      expect(response.body.message).toBe('Organization retrieved successfully');
      expect(response.body.organization).toBeDefined();
      expect(response.body.organization.members).toHaveLength(1);
    });

    it('should fail for non-member', async () => {
      const hashedPassword = await bcrypt.hash('TestPassword123!', 12);

      await drizzle.db.insert(drizzle.db.schema.users).values({
        id: crypto.randomUUID(),
        email: 'other-org-user@example.com',
        password: hashedPassword,
        firstName: 'Other',
        lastName: 'User',
        isEmailVerified: true,
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      });

      const loginResponse = await request(app.getHttpServer()).post('/auth/login').send({
        email: 'other-org-user@example.com',
        password: 'TestPassword123!',
      });

      await request(app.getHttpServer())
        .get(`/organizations/${organizationId}`)
        .set('Authorization', `Bearer ${loginResponse.body.tokens.accessToken}`)
        .expect(403);
    });

    it('should require authentication', async () => {
      await request(app.getHttpServer()).get(`/organizations/${organizationId}`).expect(401);
    });
  });

  describe('PATCH /organizations/:id', () => {
    beforeEach(async () => {
      const createDto = {
        name: 'Test Organization',
        slug: 'test-organization',
      };

      const response = await request(app.getHttpServer())
        .post('/organizations')
        .set('Authorization', `Bearer ${authToken}`)
        .send(createDto);

      organizationId = response.body.organization.organization.id;
    });

    it('should update organization as owner', async () => {
      const updateDto = {
        name: 'Updated Organization',
        description: 'Updated description',
      };

      const response = await request(app.getHttpServer())
        .patch(`/organizations/${organizationId}`)
        .set('Authorization', `Bearer ${authToken}`)
        .send(updateDto)
        .expect(200);

      expect(response.body.message).toBe('Organization updated successfully');
      expect(response.body.organization.name).toBe(updateDto.name);
    });

    it('should fail to update with duplicate slug', async () => {
      await request(app.getHttpServer())
        .post('/organizations')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          name: 'Another Organization',
          slug: 'another-organization',
        });

      await request(app.getHttpServer())
        .patch(`/organizations/${organizationId}`)
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          slug: 'another-organization',
        })
        .expect(400);
    });

    it('should require authentication', async () => {
      await request(app.getHttpServer())
        .patch(`/organizations/${organizationId}`)
        .send({ name: 'Updated' })
        .expect(401);
    });
  });

  describe('DELETE /organizations/:id', () => {
    beforeEach(async () => {
      const createDto = {
        name: 'Test Organization',
        slug: 'test-organization',
      };

      const response = await request(app.getHttpServer())
        .post('/organizations')
        .set('Authorization', `Bearer ${authToken}`)
        .send(createDto);

      organizationId = response.body.organization.organization.id;
    });

    it('should delete organization as owner', async () => {
      const response = await request(app.getHttpServer())
        .delete(`/organizations/${organizationId}`)
        .set('Authorization', `Bearer ${authToken}`)
        .expect(200);

      expect(response.body.message).toBe('Organization deleted successfully');

      await request(app.getHttpServer())
        .get(`/organizations/${organizationId}`)
        .set('Authorization', `Bearer ${authToken}`)
        .expect(403);
    });

    it('should require authentication', async () => {
      await request(app.getHttpServer()).delete(`/organizations/${organizationId}`).expect(401);
    });
  });

  describe('POST /organizations/:id/members/invite', () => {
    beforeEach(async () => {
      const createDto = {
        name: 'Test Organization',
        slug: 'test-organization',
      };

      const response = await request(app.getHttpServer())
        .post('/organizations')
        .set('Authorization', `Bearer ${authToken}`)
        .send(createDto);

      organizationId = response.body.organization.organization.id;
    });

    it('should invite member', async () => {
      const inviteDto = {
        email: 'invited-user@example.com',
        role: 'member',
      };

      const response = await request(app.getHttpServer())
        .post(`/organizations/${organizationId}/members/invite`)
        .set('Authorization', `Bearer ${authToken}`)
        .send(inviteDto)
        .expect(201);

      expect(response.body.message).toBe('Invitation sent successfully');
      expect(response.body.invitation).toBeDefined();
    });

    it('should not invite same email twice', async () => {
      const inviteDto = {
        email: 'invited-user@example.com',
        role: 'member',
      };

      await request(app.getHttpServer())
        .post(`/organizations/${organizationId}/members/invite`)
        .set('Authorization', `Bearer ${authToken}`)
        .send(inviteDto);

      await request(app.getHttpServer())
        .post(`/organizations/${organizationId}/members/invite`)
        .set('Authorization', `Bearer ${authToken}`)
        .send(inviteDto)
        .expect(400);
    });

    it('should require authentication', async () => {
      await request(app.getHttpServer())
        .post(`/organizations/${organizationId}/members/invite`)
        .send({ email: 'test@example.com', role: 'member' })
        .expect(401);
    });
  });

  describe('POST /organizations/members/accept-invitation', () => {
    let invitationToken: string;

    beforeEach(async () => {
      const createDto = {
        name: 'Test Organization',
        slug: 'test-organization',
      };

      const response = await request(app.getHttpServer())
        .post('/organizations')
        .set('Authorization', `Bearer ${authToken}`)
        .send(createDto);

      organizationId = response.body.organization.organization.id;

      const inviteResponse = await request(app.getHttpServer())
        .post(`/organizations/${organizationId}/members/invite`)
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          email: 'test-org-user@example.com',
          role: 'member',
        });

      invitationToken = inviteResponse.body.invitation.token;
    });

    it('should accept invitation with valid token', async () => {
      const response = await request(app.getHttpServer())
        .post('/organizations/members/accept-invitation')
        .set('Authorization', `Bearer ${authToken}`)
        .send({ token: invitationToken })
        .expect(200);

      expect(response.body.message).toBe('Successfully joined organization');
    });

    it('should fail with invalid token', async () => {
      await request(app.getHttpServer())
        .post('/organizations/members/accept-invitation')
        .set('Authorization', `Bearer ${authToken}`)
        .send({ token: 'invalid-token' })
        .expect(404);
    });

    it('should require authentication', async () => {
      await request(app.getHttpServer())
        .post('/organizations/members/accept-invitation')
        .send({ token: invitationToken })
        .expect(401);
    });
  });

  describe('DELETE /organizations/:id/members/:memberId', () => {
    let memberId: string;

    beforeEach(async () => {
      const createDto = {
        name: 'Test Organization',
        slug: 'test-organization',
      };

      const response = await request(app.getHttpServer())
        .post('/organizations')
        .set('Authorization', `Bearer ${authToken}`)
        .send(createDto);

      organizationId = response.body.organization.organization.id;

      const hashedPassword = await bcrypt.hash('TestPassword123!', 12);

      const [memberUser] = await drizzle.db
        .insert(drizzle.db.schema.users)
        .values({
          id: crypto.randomUUID(),
          email: 'member-user@example.com',
          password: hashedPassword,
          firstName: 'Member',
          lastName: 'User',
          isEmailVerified: true,
          isActive: true,
          createdAt: new Date(),
          updatedAt: new Date(),
        })
        .returning();

      memberId = memberUser.id;

      await drizzle.db.insert(drizzle.db.schema.organizationMembers).values({
        organizationId,
        userId: memberId,
        role: 'member',
        joinedAt: new Date(),
        updatedAt: new Date(),
      });
    });

    it('should remove member as owner', async () => {
      const response = await request(app.getHttpServer())
        .delete(`/organizations/${organizationId}/members/${memberId}`)
        .set('Authorization', `Bearer ${authToken}`)
        .expect(200);

      expect(response.body.message).toBe('Member removed successfully');
    });

    it('should require authentication', async () => {
      await request(app.getHttpServer())
        .delete(`/organizations/${organizationId}/members/${memberId}`)
        .expect(401);
    });
  });
});
