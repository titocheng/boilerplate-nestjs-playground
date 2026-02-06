import {
  Controller,
  Post,
  Get,
  Body,
  UseGuards,
  Req,
  BadRequestException,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { ThrottlerGuard } from '@nestjs/throttler';
import { MfaService } from './mfa.service';
import { BackupCodesService } from './backup-codes.service';
import { AuthService } from '../auth/auth.service';
import { ActivityLoggerService } from '../activity-logger/activity-logger.service';
import { AuthActivityEvent, AuthActivityStatus } from '../drizzle/schema';
import { VerifyTotpDto } from './dto/verify-totp.dto';
import { VerifyMfaDto, MfaVerificationMethod } from './dto/verify-mfa.dto';
import { DisableMfaDto } from './dto/disable-mfa.dto';
import { GenerateBackupCodesDto } from './dto/generate-backup-codes.dto';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Public } from '../common/decorators/public.decorator';
import { MfaMethod, users } from '../drizzle/schema';
import { DrizzleService } from '../drizzle/drizzle.service';
import { eq } from 'drizzle-orm';
import { Request } from 'express';

@ApiTags('Multi-Factor Authentication')
@Controller('mfa')
@UseGuards(ThrottlerGuard)
export class MfaController {
  constructor(
    private readonly mfaService: MfaService,
    private readonly backupCodesService: BackupCodesService,
    private readonly activityLogger: ActivityLoggerService,
    private readonly drizzle: DrizzleService,
    @Inject(forwardRef(() => AuthService))
    private readonly authService: AuthService,
  ) {}

  @Get('status')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get MFA status for current user' })
  @ApiResponse({ status: 200, description: 'MFA status retrieved' })
  async getStatus(@CurrentUser('id') userId: string) {
    return this.mfaService.getMfaStatus(userId);
  }

  @Post('totp/setup')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Initialize TOTP setup - get QR code and secret' })
  @ApiResponse({
    status: 201,
    description: 'TOTP setup initialized, returns QR code and secret for authenticator app',
  })
  async setupTotp(@CurrentUser('id') userId: string) {
    return this.mfaService.setupTotp(userId);
  }

  @Post('totp/verify')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Verify TOTP setup and enable MFA' })
  @ApiResponse({ status: 201, description: 'TOTP verified and MFA enabled' })
  @ApiResponse({ status: 400, description: 'Invalid TOTP code' })
  async verifyTotp(@CurrentUser('id') userId: string, @Body() verifyTotpDto: VerifyTotpDto) {
    return this.mfaService.verifyTotpSetup(userId, verifyTotpDto.code);
  }

  @Post('backup-codes/generate')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Generate new backup codes (invalidates existing ones)' })
  @ApiResponse({ status: 201, description: 'New backup codes generated' })
  @ApiResponse({ status: 401, description: 'Invalid password' })
  async generateBackupCodes(
    @CurrentUser('id') userId: string,
    @Body() generateDto: GenerateBackupCodesDto,
  ) {
    return this.mfaService.generateBackupCodes(userId, generateDto.password);
  }

  @Get('backup-codes/count')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get remaining backup codes count' })
  @ApiResponse({ status: 200, description: 'Backup codes count retrieved' })
  async getBackupCodesCount(@CurrentUser('id') userId: string) {
    const remaining = await this.backupCodesService.getRemainingCodesCount(userId);
    return {
      remaining,
      total: 10,
    };
  }

  @Post('disable')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Disable MFA for your account' })
  @ApiResponse({ status: 200, description: 'MFA disabled' })
  @ApiResponse({ status: 401, description: 'Invalid credentials' })
  async disableMfa(@CurrentUser('id') userId: string, @Body() disableDto: DisableMfaDto) {
    return this.mfaService.disableMfa(userId, disableDto.password, disableDto.mfaCode);
  }

  @Public()
  @Post('verify')
  @ApiOperation({ summary: 'Verify MFA code during login (TOTP or backup code)' })
  @ApiResponse({ status: 200, description: 'MFA verified successfully, returns access token' })
  @ApiResponse({ status: 401, description: 'Invalid code or token' })
  async verifyMfa(@Body() verifyMfaDto: VerifyMfaDto, @Req() req: Request) {
    const { mfaToken, code, method } = verifyMfaDto;

    // Verify MFA token is valid
    const userId = await this.mfaService.verifyMfaToken(mfaToken);
    if (!userId) {
      throw new BadRequestException('Invalid or expired MFA token. Please login again.');
    }

    // Get user email for logging
    const [user] = await this.drizzle.db
      .select({ email: users.email })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    // Check rate limiting
    const isRateLimited = await this.mfaService.isRateLimited(userId);
    if (isRateLimited) {
      throw new BadRequestException('Too many failed attempts. Please try again in 15 minutes.');
    }

    let isValid = false;
    const ipAddress = req.ip;
    const userAgent = req.headers['user-agent'];

    // Verify based on method
    switch (method) {
      case MfaVerificationMethod.TOTP:
        isValid = await this.mfaService.verifyTotp(userId, code);
        await this.mfaService.logVerificationAttempt(
          userId,
          MfaMethod.TOTP,
          isValid,
          ipAddress,
          userAgent,
        );
        break;

      case MfaVerificationMethod.BACKUP:
        isValid = await this.backupCodesService.verifyBackupCode(userId, code);
        await this.mfaService.logVerificationAttempt(
          userId,
          MfaMethod.NONE, // Using NONE for backup codes
          isValid,
          ipAddress,
          userAgent,
        );
        break;

      default:
        throw new BadRequestException('Invalid MFA method. Use TOTP or BACKUP.');
    }

    if (!isValid) {
      // Log MFA failure
      this.activityLogger.logAuthEvent({
        userId,
        username: user?.email || 'unknown',
        eventType: AuthActivityEvent.MFA_FAILURE,
        loginType: method === MfaVerificationMethod.TOTP ? 'mfa_totp' : 'mfa_backup',
        status: AuthActivityStatus.FAILURE,
        ipAddress,
        userAgent,
        metadata: { method },
      });

      throw new BadRequestException('Invalid MFA code');
    }

    // Log MFA success
    this.activityLogger.logAuthEvent({
      userId,
      username: user?.email || 'unknown',
      eventType: AuthActivityEvent.MFA_SUCCESS,
      loginType: method === MfaVerificationMethod.TOTP ? 'mfa_totp' : 'mfa_backup',
      status: AuthActivityStatus.SUCCESS,
      ipAddress,
      userAgent,
      metadata: { method },
    });

    // Complete login and generate tokens
    return await this.authService.completeMfaLogin(userId);
  }
}
