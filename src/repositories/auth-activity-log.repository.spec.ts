import { Test, TestingModule } from '@nestjs/testing';
import { AuthActivityLogRepository } from './auth-activity-log.repository';
import { DrizzleService } from '../drizzle/drizzle.service';
import { authActivityLogs, AuthActivityEvent } from '../drizzle/schema';
import { eq, and, desc, gte, lte, sql, count } from 'drizzle-orm';

// Mock DrizzleService
const mockDrizzleService = {
  db: {
    insert: jest.fn(),
    select: jest.fn(),
    delete: jest.fn(),
  },
};

// Mock query builder
const mockQueryBuilder = {
  values: jest.fn().mockReturnThis(),
  where: jest.fn().mockReturnThis(),
  orderBy: jest.fn().mockReturnThis(),
  limit: jest.fn().mockReturnThis(),
  offset: jest.fn().mockReturnThis(),
  groupBy: jest.fn().mockReturnThis(),
  having: jest.fn().mockReturnThis(),
  from: jest.fn().mockReturnThis(),
};

describe('AuthActivityLogRepository', () => {
  let repository: AuthActivityLogRepository;
  let drizzleService: DrizzleService;

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthActivityLogRepository,
        {
          provide: DrizzleService,
          useValue: mockDrizzleService,
        },
      ],
    }).compile();

    repository = module.get<AuthActivityLogRepository>(AuthActivityLogRepository);
    drizzleService = module.get<DrizzleService>(DrizzleService);

    // Setup default mock implementations
    mockDrizzleService.db.insert.mockReturnValue(mockQueryBuilder);
    mockDrizzleService.db.select.mockReturnValue(mockQueryBuilder);
    mockDrizzleService.db.delete.mockReturnValue(mockQueryBuilder);
    mockQueryBuilder.values.mockResolvedValue(undefined);
  });

  describe('create', () => {
    it('should create a new auth activity log', async () => {
      const data = {
        id: 'test-id',
        userId: 'user-123',
        username: 'testuser',
        eventType: 'LOGIN' as AuthActivityEvent,
        status: 'success' as const,
        attempts: 1,
        ipAddress: '192.168.1.1',
        userAgent: 'Mozilla/5.0',
        location: 'US',
        metadata: { test: 'data' },
      };

      await repository.create(data);

      expect(mockDrizzleService.db.insert).toHaveBeenCalledWith(authActivityLogs);
      expect(mockQueryBuilder.values).toHaveBeenCalledWith({
        ...data,
        attempts: 1,
        createdAt: expect.any(Date),
      });
    });
  });

  describe('query', () => {
    it('should query auth logs with filters', async () => {
      const mockLogs = [
        {
          id: '1',
          userId: 'user-123',
          username: 'testuser',
          eventType: 'login',
          status: 'success',
        },
        {
          id: '2',
          userId: 'user-456',
          username: 'testuser2',
          eventType: 'logout',
          status: 'success',
        },
      ];

      mockQueryBuilder.where.mockReturnThis();
      mockQueryBuilder.orderBy.mockReturnThis();
      mockQueryBuilder.limit.mockReturnThis();
      mockQueryBuilder.offset.mockResolvedValue(mockLogs);

      const filters = {
        userId: 'user-123',
        eventType: 'login',
        status: 'success',
        limit: 10,
        offset: 0,
      };

      const result = await repository.query(filters);

      expect(mockDrizzleService.db.select).toHaveBeenCalled();
      expect(mockDrizzleService.db.select().from).toHaveBeenCalledWith(authActivityLogs);
      expect(result).toEqual(mockLogs);
    });
  });

  describe('countFailedAttempts', () => {
    it('should count failed attempts within time window', async () => {
      const mockCount = [{ count: 5 }];

      mockQueryBuilder.where.mockReturnThis();
      mockQueryBuilder.offset.mockResolvedValue(mockCount);

      const result = await repository.countFailedAttempts('192.168.1.1', 'testuser', 15);

      expect(result).toBe(5);
      expect(mockDrizzleService.db.select).toHaveBeenCalled();
    });
  });

  describe('getStats', () => {
    it('should get auth stats for a range', async () => {
      const mockTotal = [{ count: 100 }];
      const mockSuccess = [{ count: 80 }];
      const mockFailure = [{ count: 20 }];
      const mockTrend = [{ date: '2024-01-01', count: 10 }];

      mockQueryBuilder.where.mockReturnThis();
      mockQueryBuilder.offset
        .mockResolvedValueOnce(mockTotal)
        .mockResolvedValueOnce(mockSuccess)
        .mockResolvedValueOnce(mockFailure)
        .mockResolvedValueOnce(mockTrend);

      const result = await repository.getStats('week');

      expect(result.summary.total).toBe(100);
      expect(result.summary.successful).toBe(80);
      expect(result.summary.failed).toBe(20);
      expect(result.summary.successRate).toBe(80);
      expect(result.summary.failureRate).toBe(20);
    });
  });

  describe('getSuspiciousLogs', () => {
    it('should get suspicious logs with default threshold', async () => {
      const mockLogs = [
        { id: '1', username: 'testuser', attempts: 5, status: 'failure' },
        { id: '2', username: 'testuser2', attempts: 4, status: 'failure' },
      ];

      mockQueryBuilder.where.mockReturnThis();
      mockQueryBuilder.orderBy.mockReturnThis();
      mockQueryBuilder.limit.mockResolvedValue(mockLogs);

      const result = await repository.getSuspiciousLogs();

      expect(result).toEqual(mockLogs);
      expect(mockQueryBuilder.limit).toHaveBeenCalledWith(100);
    });

    it('should get suspicious logs with custom threshold', async () => {
      const mockLogs = [{ id: '1', username: 'testuser', attempts: 10, status: 'failure' }];

      mockQueryBuilder.where.mockReturnThis();
      mockQueryBuilder.orderBy.mockReturnThis();
      mockQueryBuilder.limit.mockResolvedValue(mockLogs);

      const result = await repository.getSuspiciousLogs(10);

      expect(result).toEqual(mockLogs);
    });
  });

  describe('deleteOlderThan', () => {
    it('should delete logs older than specified days', async () => {
      mockQueryBuilder.where.mockResolvedValue(undefined);

      await repository.deleteOlderThan(30);

      expect(mockDrizzleService.db.delete).toHaveBeenCalledWith(authActivityLogs);
      expect(mockQueryBuilder.where).toHaveBeenCalled();
    });
  });

  describe('getDailyActiveUsers', () => {
    it('should get daily active users', async () => {
      const mockResult = [{ count: 50 }];

      mockQueryBuilder.where.mockReturnThis();
      mockQueryBuilder.offset.mockResolvedValue(mockResult);

      const result = await repository.getDailyActiveUsers(7);

      expect(result).toBe(50);
      expect(mockDrizzleService.db.select).toHaveBeenCalled();
    });
  });

  describe('getWeeklyActiveUsers', () => {
    it('should get weekly active users', async () => {
      const mockResult = [{ count: 200 }];

      mockQueryBuilder.where.mockReturnThis();
      mockQueryBuilder.offset.mockResolvedValue(mockResult);

      const result = await repository.getWeeklyActiveUsers(4);

      expect(result).toBe(200);
    });
  });

  describe('getMostActiveUsers', () => {
    it('should get most active users', async () => {
      const mockUsers = [
        { userId: 'user-1', username: 'user1', loginCount: 50, lastActive: new Date() },
        { userId: 'user-2', username: 'user2', loginCount: 30, lastActive: new Date() },
      ];

      mockQueryBuilder.where.mockReturnThis();
      mockQueryBuilder.groupBy.mockReturnThis();
      mockQueryBuilder.orderBy.mockReturnThis();
      mockQueryBuilder.limit.mockResolvedValue(mockUsers);

      const result = await repository.getMostActiveUsers(10, 7);

      expect(result).toEqual(mockUsers);
      expect(mockQueryBuilder.limit).toHaveBeenCalledWith(10);
    });
  });

  describe('getUserEngagementMetrics', () => {
    it('should get user engagement metrics', async () => {
      const mockTotalUsers = [{ count: 100 }];
      const mockReturningUsers = [{ count: 60 }];
      const mockAvgSessions = [{ avg: 5.5 }];
      const mockAvgDuration = [{ avg: 10 }];

      mockQueryBuilder.where.mockReturnThis();
      mockQueryBuilder.offset
        .mockResolvedValueOnce(mockTotalUsers)
        .mockResolvedValueOnce(mockReturningUsers)
        .mockResolvedValueOnce(mockAvgSessions)
        .mockResolvedValueOnce(mockAvgDuration);

      const result = await repository.getUserEngagementMetrics(7);

      expect(result.dailyActiveUsers).toBe(100);
      expect(result.userRetentionRate).toBe(60); // 60/100 * 100
      expect(result.avgSessionsPerUser).toBe(6); // rounded 5.5
      expect(result.avgSessionDuration).toBe(10);
    });
  });

  describe('getAuthByLocation', () => {
    it('should get authentication activity by location', async () => {
      const mockLocations = [
        { location: 'US', successCount: 80, failureCount: 20, totalCount: 100 },
        { location: 'UK', successCount: 90, failureCount: 10, totalCount: 100 },
      ];

      mockQueryBuilder.where.mockReturnThis();
      mockQueryBuilder.groupBy.mockReturnThis();
      mockQueryBuilder.orderBy.mockReturnThis();
      mockQueryBuilder.offset.mockResolvedValue(mockLocations);

      const result = await repository.getAuthByLocation(7);

      expect(result).toEqual(mockLocations);
      expect(mockQueryBuilder.groupBy).toHaveBeenCalled();
    });
  });

  describe('getSuspiciousLocations', () => {
    it('should get suspicious locations', async () => {
      const mockLocations = [
        { location: 'US', failedAttempts: 50, uniqueIps: 5, affectedUsers: ['user1', 'user2'] },
      ];

      mockQueryBuilder.where.mockReturnThis();
      mockQueryBuilder.groupBy.mockReturnThis();
      mockQueryBuilder.having.mockReturnThis();
      mockQueryBuilder.orderBy.mockReturnThis();
      mockQueryBuilder.offset.mockResolvedValue(mockLocations);

      const result = await repository.getSuspiciousLocations(10);

      expect(result).toEqual(mockLocations);
      expect(mockQueryBuilder.having).toHaveBeenCalled();
    });
  });

  describe('getPeakUsageHours', () => {
    it('should get peak usage hours', async () => {
      const mockHours = [
        { hour: 9, successCount: 50, failureCount: 5, totalCount: 55 },
        { hour: 10, successCount: 60, failureCount: 10, totalCount: 70 },
      ];

      mockQueryBuilder.where.mockReturnThis();
      mockQueryBuilder.groupBy.mockReturnThis();
      mockQueryBuilder.orderBy.mockReturnThis();
      mockQueryBuilder.offset.mockResolvedValue(mockHours);

      const result = await repository.getPeakUsageHours(7);

      expect(result).toEqual(mockHours);
    });
  });

  describe('getWeeklyPatterns', () => {
    it('should get weekly patterns', async () => {
      const mockPatterns = [
        { day: 1, successCount: 100, failureCount: 10, totalCount: 110 },
        { day: 2, successCount: 120, failureCount: 15, totalCount: 135 },
      ];

      mockQueryBuilder.where.mockReturnThis();
      mockQueryBuilder.groupBy.mockReturnThis();
      mockQueryBuilder.orderBy.mockReturnThis();
      mockQueryBuilder.offset.mockResolvedValue(mockPatterns);

      const result = await repository.getWeeklyPatterns(7);

      expect(result).toEqual(mockPatterns);
    });
  });

  describe('getBruteForceAnalysis', () => {
    it('should get brute force analysis', async () => {
      const mockAnalysis = [
        {
          ipAddress: '192.168.1.1',
          failedAttempts: 20,
          uniqueUsernames: 5,
          firstAttempt: new Date(),
          lastAttempt: new Date(),
        },
      ];

      mockQueryBuilder.where.mockReturnThis();
      mockQueryBuilder.groupBy.mockReturnThis();
      mockQueryBuilder.having.mockReturnThis();
      mockQueryBuilder.orderBy.mockReturnThis();
      mockQueryBuilder.offset.mockResolvedValue(mockAnalysis);

      const result = await repository.getBruteForceAnalysis(60);

      expect(result).toEqual(mockAnalysis);
      expect(mockQueryBuilder.having).toHaveBeenCalled();
    });
  });

  describe('getIpReputationScores', () => {
    it('should get IP reputation scores', async () => {
      const mockScores = [
        {
          ipAddress: '192.168.1.1',
          totalAttempts: 100,
          successCount: 80,
          failureCount: 20,
          uniqueUsers: 5,
          locations: ['US', 'CA'],
        },
      ];

      mockQueryBuilder.where.mockReturnThis();
      mockQueryBuilder.groupBy.mockReturnThis();
      mockQueryBuilder.orderBy.mockReturnThis();
      mockQueryBuilder.offset.mockResolvedValue(mockScores);

      const result = await repository.getIpReputationScores();

      expect(result).toEqual(mockScores);
    });
  });
});
