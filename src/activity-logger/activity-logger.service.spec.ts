import { Test, TestingModule } from '@nestjs/testing';
import { ActivityLoggerService } from './activity-logger.service';
import { AuthActivityLogRepository } from '../repositories/auth-activity-log.repository';
import { PageActivityLogRepository } from '../repositories/page-activity-log.repository';
import { IpLocationHelper } from './helpers/ip-location.helper';
import { AuthEventLogData, PageVisitLogData } from './interfaces/activity-log.interface';

// Mock repositories
const mockAuthActivityLogRepository = {
  db: {},
  drizzleService: {},
  create: jest.fn(),
  query: jest.fn(),
  countFailedAttempts: jest.fn(),
  getStats: jest.fn(),
  getSuspiciousLogs: jest.fn(),
  deleteOlderThan: jest.fn(),
  getDailyActiveUsers: jest.fn(),
  getWeeklyActiveUsers: jest.fn(),
  getMostActiveUsers: jest.fn(),
  getUserEngagementMetrics: jest.fn(),
  getAuthByLocation: jest.fn(),
  getSuspiciousLocations: jest.fn(),
  getPeakUsageHours: jest.fn(),
  getWeeklyPatterns: jest.fn(),
  getBruteForceAnalysis: jest.fn(),
  getIpReputationScores: jest.fn(),
};

const mockPageActivityLogRepository = {
  db: {},
  drizzleService: {},
  create: jest.fn(),
  query: jest.fn(),
  getStats: jest.fn(),
  deleteOlderThan: jest.fn(),
  getPageViewsByLocation: jest.fn(),
  getUserPageJourney: jest.fn(),
  getResponseTimePercentiles: jest.fn(),
  getResponseTimeByPath: jest.fn(),
  getErrorRateAnalysis: jest.fn(),
  getDeviceAnalytics: jest.fn(),
  getPeakUsageHours: jest.fn(),
  getWeeklyPatterns: jest.fn(),
};

// Mock IpLocationHelper
jest.mock('./helpers/ip-location.helper', () => ({
  IpLocationHelper: {
    resolve: jest.fn(),
  },
}));

describe('ActivityLoggerService', () => {
  let service: ActivityLoggerService;
  let authRepository: jest.Mocked<AuthActivityLogRepository>;
  let pageRepository: jest.Mocked<PageActivityLogRepository>;

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ActivityLoggerService,
        {
          provide: AuthActivityLogRepository,
          useValue: mockAuthActivityLogRepository,
        },
        {
          provide: PageActivityLogRepository,
          useValue: mockPageActivityLogRepository,
        },
      ],
    }).compile();

    service = module.get<ActivityLoggerService>(ActivityLoggerService);
    authRepository = mockAuthActivityLogRepository as any;
    pageRepository = mockPageActivityLogRepository as any;

    // Setup default mocks
    (IpLocationHelper.resolve as jest.Mock).mockResolvedValue('US');
    authRepository.countFailedAttempts.mockResolvedValue(0);
  });

  describe('logAuthEvent', () => {
    it('should log auth event successfully', async () => {
      const data: AuthEventLogData = {
        userId: 'user-123',
        username: 'testuser',
        eventType: 'LOGIN',
        status: 'success',
        ipAddress: '192.168.1.1',
        userAgent: 'Mozilla/5.0',
      };

      await service.logAuthEvent(data);

      expect(IpLocationHelper.resolve).toHaveBeenCalledWith('192.168.1.1');
      expect(authRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: 'user-123',
          username: 'testuser',
          eventType: 'LOGIN',
          status: 'success',
          attempts: 1,
        }),
      );
    });

    it('should handle failed login and count attempts', async () => {
      authRepository.countFailedAttempts.mockResolvedValue(3);

      const data: AuthEventLogData = {
        username: 'testuser',
        eventType: 'LOGIN',
        status: 'failure',
        ipAddress: '192.168.1.1',
      };

      await service.logAuthEvent(data);

      expect(authRepository.countFailedAttempts).toHaveBeenCalledWith(
        '192.168.1.1',
        'testuser',
        15,
      );
      expect(authRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({
          attempts: 4, // 3 + 1
          status: 'failure',
        }),
      );
    });

    it('should handle foreign key constraint error and retry without userId', async () => {
      authRepository.create
        .mockRejectedValueOnce({ message: 'foreign key constraint', code: '23503' })
        .mockResolvedValueOnce(undefined);

      const data: AuthEventLogData = {
        userId: 'deleted-user',
        username: 'testuser',
        eventType: 'LOGIN',
        status: 'success',
      };

      await service.logAuthEvent(data);

      expect(authRepository.create).toHaveBeenCalledTimes(2);
      expect(authRepository.create).toHaveBeenLastCalledWith(
        expect.objectContaining({
          userId: null,
          metadata: { deletedUser: 'deleted-user' },
        }),
      );
    });
  });

  describe('logPageVisit', () => {
    it('should log page visit successfully', async () => {
      const data: PageVisitLogData = {
        userId: 'user-123',
        method: 'GET',
        path: '/api/users',
        statusCode: 200,
        responseTime: 150,
        ipAddress: '192.168.1.1',
        userAgent: 'Mozilla/5.0',
      };

      await service.logPageVisit(data);

      expect(IpLocationHelper.resolve).toHaveBeenCalledWith('192.168.1.1');
      expect(pageRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: 'user-123',
          method: 'GET',
          path: '/api/users',
          statusCode: 200,
          responseTime: 150,
        }),
      );
    });
  });

  describe('getUserEngagement', () => {
    it('should get user engagement metrics', async () => {
      const mockMetrics = {
        dailyActiveUsers: 100,
        weeklyActiveUsers: 250,
        monthlyActiveUsers: 500,
        userRetentionRate: 60,
        avgSessionsPerUser: 5,
        avgSessionDuration: 15,
      };

      authRepository.getUserEngagementMetrics.mockResolvedValue(mockMetrics);

      const result = await service.getUserEngagement('week');

      expect(authRepository.getUserEngagementMetrics).toHaveBeenCalledWith(7);
      expect(result).toEqual(mockMetrics);
    });
  });

  describe('getMostActiveUsers', () => {
    it('should get most active users with page visit counts', async () => {
      const mockUsers = [
        { userId: 'user-1', username: 'user1', loginCount: 50, lastActive: new Date() },
        { userId: 'user-2', username: 'user2', loginCount: 30, lastActive: new Date() },
      ];

      const mockPageJourneys = [
        { sessionId: 'session-1', visitCount: 100 },
        { sessionId: 'session-2', visitCount: 50 },
      ];

      authRepository.getMostActiveUsers.mockResolvedValue(mockUsers);
      pageRepository.getUserPageJourney
        .mockResolvedValueOnce(mockPageJourneys)
        .mockResolvedValueOnce([{ sessionId: 'session-3', visitCount: 75 }]);

      const result = await service.getMostActiveUsers(10, 'week');

      expect(authRepository.getMostActiveUsers).toHaveBeenCalledWith(10, 7);
      expect(result.data).toHaveLength(2);
      expect(result.data[0].pageVisitCount).toBe(150); // 100 + 50
      expect(result.data[1].pageVisitCount).toBe(75);
      expect(result.period).toBe('week');
    });
  });

  describe('getUserJourney', () => {
    it('should get user journey with session durations', async () => {
      const mockSessions = [
        {
          sessionId: 'session-1',
          startTime: new Date('2024-01-01T10:00:00Z'),
          endTime: new Date('2024-01-01T10:30:00Z'),
          pagesVisited: ['/page1', '/page2'],
          actions: ['GET', 'POST'],
          visitCount: 5,
        },
      ];

      pageRepository.getUserPageJourney.mockResolvedValue(mockSessions);

      const result = await service.getUserJourney('user-123', 'week');

      expect(pageRepository.getUserPageJourney).toHaveBeenCalledWith('user-123', 7);
      expect(result.userId).toBe('user-123');
      expect(result.sessions[0].duration).toBe(30); // 30 minutes
    });
  });

  describe('getGeographicAnalytics', () => {
    it('should get geographic analytics with failure rates', async () => {
      const mockAuthLocations = [
        { location: 'US', successCount: 80, failureCount: 20, totalCount: 100 },
        { location: 'UK', successCount: 90, failureCount: 10, totalCount: 100 },
      ];

      const mockPageLocations = [
        { location: 'US', visitCount: 500, uniqueUsers: 50 },
        { location: 'UK', visitCount: 300, uniqueUsers: 30 },
      ];

      authRepository.getAuthByLocation.mockResolvedValue(mockAuthLocations);
      pageRepository.getPageViewsByLocation.mockResolvedValue(mockPageLocations);

      const result = await service.getGeographicAnalytics('week');

      expect(authRepository.getAuthByLocation).toHaveBeenCalledWith(7);
      expect(pageRepository.getPageViewsByLocation).toHaveBeenCalledWith(7);
      expect(result.authByLocation[0].failureRate).toBe(20); // 20/100 * 100
      expect(result.authByLocation[1].failureRate).toBe(10);
    });
  });

  describe('getSuspiciousLocations', () => {
    it('should get suspicious locations with risk levels', async () => {
      const mockLocations = [
        { location: 'US', failedAttempts: 60, uniqueIps: 15, affectedUsers: ['user1', 'user2'] },
        { location: 'UK', failedAttempts: 25, uniqueIps: 6, affectedUsers: ['user3'] },
        { location: 'CA', failedAttempts: 10, uniqueIps: 3, affectedUsers: ['user4'] },
      ];

      authRepository.getSuspiciousLocations.mockResolvedValue(mockLocations);

      const result = await service.getSuspiciousLocations(10);

      expect(authRepository.getSuspiciousLocations).toHaveBeenCalledWith(10);
      expect(result.data[0].riskLevel).toBe('high'); // > 50 attempts, > 10 IPs
      expect(result.data[1].riskLevel).toBe('medium'); // > 20 attempts, > 5 IPs
      expect(result.data[2].riskLevel).toBe('low');
    });
  });

  describe('getPeakUsageHours', () => {
    it('should get peak usage hours for both auth and page activity', async () => {
      const mockAuthHours = [{ hour: 9, successCount: 50, failureCount: 5, totalCount: 55 }];

      const mockPageHours = [{ hour: 9, visitCount: 100, uniqueUsers: 20, totalCount: 100 }];

      authRepository.getPeakUsageHours.mockResolvedValue(mockAuthHours);
      pageRepository.getPeakUsageHours.mockResolvedValue(mockPageHours);

      const result = await service.getPeakUsageHours('week');

      expect(authRepository.getPeakUsageHours).toHaveBeenCalledWith(7);
      expect(pageRepository.getPeakUsageHours).toHaveBeenCalledWith(7);
      expect(result.authActivity[0].hour).toBe(9);
      expect(result.pageActivity[0].visitCount).toBe(100);
    });
  });

  describe('getBruteForceAnalysis', () => {
    it('should get brute force analysis with summary statistics', async () => {
      const mockAnalysis = [
        {
          ipAddress: '192.168.1.1',
          failedAttempts: 20,
          uniqueUsernames: 5,
          firstAttempt: new Date(),
          lastAttempt: new Date(),
        },
        {
          ipAddress: '192.168.1.2',
          failedAttempts: 8,
          uniqueUsernames: 2,
          firstAttempt: new Date(),
          lastAttempt: new Date(),
        },
        {
          ipAddress: '192.168.1.3',
          failedAttempts: 15,
          uniqueUsernames: 3,
          firstAttempt: new Date(),
          lastAttempt: new Date(),
        },
      ];

      authRepository.getBruteForceAnalysis.mockResolvedValue(mockAnalysis);

      const result = await service.getBruteForceAnalysis(60);

      expect(authRepository.getBruteForceAnalysis).toHaveBeenCalledWith(60);
      expect(result.summary.totalSuspiciousIps).toBe(3);
      expect(result.summary.totalFailedAttempts).toBe(43); // 20 + 8 + 15
      expect(result.summary.potentiallyBlocked).toBe(2); // > 10 attempts
      expect(result.data[0].isBlocked).toBe(true); // 20 > 10
      expect(result.data[1].isBlocked).toBe(false); // 8 <= 10
    });
  });

  describe('getIpReputation', () => {
    it('should get IP reputation scores with risk levels', async () => {
      const mockScores = [
        {
          ipAddress: '192.168.1.1',
          totalAttempts: 200,
          successCount: 50,
          failureCount: 150,
          uniqueUsers: 10,
          locations: ['US', 'CA'],
        },
        {
          ipAddress: '192.168.1.2',
          totalAttempts: 50,
          successCount: 40,
          failureCount: 10,
          uniqueUsers: 3,
          locations: ['UK'],
        },
      ];

      authRepository.getIpReputationScores.mockResolvedValue(mockScores);

      const result = await service.getIpReputation();

      expect(authRepository.getIpReputationScores).toHaveBeenCalled();
      expect(result.data[0].riskLevel).toBe('high'); // High failure rate, many attempts (riskScore: 73)
      expect(result.data[1].riskLevel).toBe('low'); // Good success rate
      expect(result.data[0].successRate).toBe(25); // 50/200 * 100
      expect(result.data[1].successRate).toBe(80); // 40/50 * 100
    });
  });

  describe('getDeviceAnalytics', () => {
    it('should get device analytics with suspicion flags', async () => {
      const mockDevices = [
        { userAgent: 'Mozilla/5.0', loginCount: 150, uniqueIps: 12, locations: ['US', 'CA', 'MX'] },
        { userAgent: 'Chrome/90.0', loginCount: 50, uniqueIps: 3, locations: ['UK'] },
      ];

      pageRepository.getDeviceAnalytics.mockResolvedValue(mockDevices);

      const result = await service.getDeviceAnalytics('week');

      expect(pageRepository.getDeviceAnalytics).toHaveBeenCalledWith(7);
      expect(result.data[0].isSuspicious).toBe(true); // > 100 logins, > 10 IPs
      expect(result.data[1].isSuspicious).toBe(false);
    });
  });

  describe('getResponseTimeAnalysis', () => {
    it('should get response time analysis with percentiles', async () => {
      const mockPercentiles = {
        p50: 100,
        p75: 150,
        p90: 200,
        p95: 250,
        p99: 500,
      };

      const mockByPath = [
        { path: '/api/users', avgResponseTime: 150, maxResponseTime: 300, requestCount: 1000 },
        { path: '/api/auth/login', avgResponseTime: 200, maxResponseTime: 400, requestCount: 500 },
      ];

      pageRepository.getResponseTimePercentiles.mockResolvedValue(mockPercentiles);
      pageRepository.getResponseTimeByPath.mockResolvedValue(mockByPath);

      const result = await service.getResponseTimeAnalysis('week');

      expect(pageRepository.getResponseTimePercentiles).toHaveBeenCalledWith(7);
      expect(pageRepository.getResponseTimeByPath).toHaveBeenCalledWith(7);
      expect(result.percentiles).toEqual(mockPercentiles);
    });
  });

  describe('getErrorRateAnalysis', () => {
    it('should get error rate analysis', async () => {
      const mockAnalysis = {
        summary: { totalRequests: 1000, errorCount: 50, errorRate: 5 },
        byPath: [
          { path: '/api/users', errorCount: 20, successCount: 180, totalCount: 200, errorRate: 10 },
        ],
        byStatusCode: { '404': 30, '500': 20 },
      };

      pageRepository.getErrorRateAnalysis.mockResolvedValue(mockAnalysis);

      const result = await service.getErrorRateAnalysis('week');

      expect(pageRepository.getErrorRateAnalysis).toHaveBeenCalledWith(7);
      expect(result.summary.errorRate).toBe(5);
    });
  });
});
