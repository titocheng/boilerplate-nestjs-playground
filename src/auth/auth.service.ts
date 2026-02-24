import {
  Injectable,
  BadRequestException,
  UnauthorizedException,
  NotFoundException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { MailService } from '../mail/mail.service';
import { ActivityLoggerService } from '../activity-logger/activity-logger.service';
import { AuthActivityEvent, AuthActivityStatus } from '../drizzle/schema';
import { RequestMeta } from '../activity-logger/interfaces/activity-log.interface';
import * as bcrypt from 'bcrypt';
import { v4 as uuidv4 } from 'uuid';
import { UserRepository } from '../repositories/user.repository';
import { RefreshTokenRepository } from '../repositories/refresh-token.repository';
import { EmailVerificationRepository } from '../repositories/email-verification.repository';
import { PasswordResetRepository } from '../repositories/password-reset.repository';
import { MfaTokenRepository } from '../repositories/mfa-token.repository';
import { MfaBackupCodeRepository } from '../repositories/mfa-backup-code.repository';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { RbacService } from '../rbac/rbac.service';
import { Roles } from '../rbac/constants/roles';
import { RoleRepository } from '../repositories/role.repository';

@Injectable()
export class AuthService {
  constructor(
    private userRepository: UserRepository,
    private refreshTokenRepository: RefreshTokenRepository,
    private emailVerificationRepository: EmailVerificationRepository,
    private passwordResetRepository: PasswordResetRepository,
    private mfaTokenRepository: MfaTokenRepository,
    private mfaBackupCodeRepository: MfaBackupCodeRepository,
    private jwtService: JwtService,
    private configService: ConfigService,
    private mailService: MailService,
    private activityLogger: ActivityLoggerService,
    private rbacService: RbacService,
    private roleRepository: RoleRepository,
  ) {}

  async register(registerDto: RegisterDto, meta?: RequestMeta) {
    const { email, password, firstName, lastName } = registerDto;

    // Check if user already exists
    const existingUser = await this.userRepository.findByEmail(email);

    if (existingUser) {
      this.activityLogger.logAuthEvent({
        username: email,
        eventType: AuthActivityEvent.REGISTER,
        loginType: 'credentials',
        status: AuthActivityStatus.FAILURE,
        ipAddress: meta?.ip,
        userAgent: meta?.userAgent,
        metadata: { reason: 'User with this email already exists' },
      });
      throw new BadRequestException('User with this email already exists');
    }

    // Hash password
    const hashedPassword = await bcrypt.hash(password, 12);

    // Create user
    const user = await this.userRepository.create({
      id: uuidv4(),
      email,
      password: hashedPassword,
      firstName,
      lastName,
    });

    await this.syncRoles(Roles.USER, user.id);

    // Create verification token
    const verificationToken = uuidv4();
    const expiresAt = new Date();
    expiresAt.setHours(expiresAt.getHours() + 24); // 24 hours

    await this.emailVerificationRepository.create({
      id: uuidv4(),
      token: verificationToken,
      email,
      expiresAt,
    });

    // Send verification email
    // await this.mailService.sendVerificationEmail(email, verificationToken);

    // Log registration event
    this.activityLogger.logAuthEvent({
      userId: user.id,
      username: email,
      eventType: AuthActivityEvent.REGISTER,
      loginType: 'credentials',
      status: AuthActivityStatus.SUCCESS,
      ipAddress: meta?.ip,
      userAgent: meta?.userAgent,
      metadata: {
        reason: 'Registration successful',
      },
    });

    const loginResponse = await this.login({ email, password }, meta);

    return {
      message: 'Registration successful. Please check your email to verify your account.',
      data: {
        user,
      },
      ...loginResponse,
    };
  }

  async login(loginDto: LoginDto, meta?: RequestMeta) {
    const { email, password, rememberMe } = loginDto;

    // Find user
    const user = await this.userRepository.findByEmail(email);

    if (!user) {
      // Log failed login - user not found
      this.activityLogger.logAuthEvent({
        username: email,
        eventType: AuthActivityEvent.LOGIN_FAILED,
        loginType: 'credentials',
        status: AuthActivityStatus.FAILURE,
        ipAddress: meta?.ip,
        userAgent: meta?.userAgent,
        metadata: { reason: 'User not found' },
      });
      throw new BadRequestException({ errors: { email: 'Invalid credentials' } });
    }

    // Check if user is active
    if (!user.isActive) {
      // Log failed login - account deactivated
      this.activityLogger.logAuthEvent({
        userId: user.id,
        username: email,
        eventType: AuthActivityEvent.LOGIN_FAILED,
        loginType: 'credentials',
        status: AuthActivityStatus.BLOCKED,
        ipAddress: meta?.ip,
        userAgent: meta?.userAgent,
        metadata: { reason: 'Account deactivated' },
      });
      throw new BadRequestException({ errors: { email: 'Account is deactivated' } });
    }

    // Verify password
    const isPasswordValid = await bcrypt.compare(password, user.password);
    if (!isPasswordValid) {
      // Log failed login - wrong password
      this.activityLogger.logAuthEvent({
        userId: user.id,
        username: email,
        eventType: AuthActivityEvent.LOGIN_FAILED,
        loginType: 'credentials',
        status: AuthActivityStatus.FAILURE,
        ipAddress: meta?.ip,
        userAgent: meta?.userAgent,
        metadata: { reason: 'Invalid password' },
      });
      throw new BadRequestException({ errors: { email: 'Invalid credentials' } });
    }

    // Check if MFA is enabled
    if (user.mfaEnabled) {
      // Generate MFA token
      const mfaToken = uuidv4();
      const expiresAt = new Date();
      expiresAt.setMinutes(expiresAt.getMinutes() + 5);

      await this.mfaTokenRepository.create({
        id: uuidv4(),
        token: mfaToken,
        userId: user.id,
        expiresAt,
      });

      // Build available MFA methods (TOTP only + backup codes)
      const mfaMethods: string[] = [];
      if (user.mfaMethod === 'TOTP' && user.totpVerified) {
        mfaMethods.push('TOTP');
      }

      // Check if backup codes exist
      const backupCodesResult = await this.mfaBackupCodeRepository.findUnusedByUserId(user.id);
      if (backupCodesResult.length > 0) {
        mfaMethods.push('BACKUP');
      }

      // Log MFA challenge
      this.activityLogger.logAuthEvent({
        userId: user.id,
        username: email,
        eventType: AuthActivityEvent.MFA_CHALLENGE,
        loginType: 'credentials',
        status: AuthActivityStatus.SUCCESS,
        ipAddress: meta?.ip,
        userAgent: meta?.userAgent,
        metadata: { mfaMethods },
      });

      return {
        mfaRequired: true,
        mfaToken,
        mfaMethods,
        expiresIn: 300, // 5 minutes
        message: 'MFA verification required',
      };
    }

    // No MFA - proceed with normal login
    // Generate tokens
    const tokens = await this.generateTokens(user.id, user.email, rememberMe);

    // Store refresh token
    const hashedRefreshToken = await bcrypt.hash(tokens.refreshToken, 10);
    const refreshTokenExpiration = new Date();
    refreshTokenExpiration.setDate(refreshTokenExpiration.getDate() + (rememberMe ? 30 : 7));

    await this.refreshTokenRepository.create({
      id: uuidv4(),
      token: hashedRefreshToken,
      userId: user.id,
      expiresAt: refreshTokenExpiration,
    });

    // Log successful login
    this.activityLogger.logAuthEvent({
      userId: user.id,
      username: email,
      eventType: AuthActivityEvent.LOGIN,
      loginType: 'credentials',
      status: AuthActivityStatus.SUCCESS,
      ipAddress: meta?.ip,
      userAgent: meta?.userAgent,
      metadata: {
        reason: 'Login successful',
      },
    });

    const role = await this.roleRepository.getModelRoles(user.id);
    
    return {
      message: 'Login successful',
      data: {
        tokens: {
          accessToken: tokens.accessToken,
          refreshToken: tokens.refreshToken,
        },
        user: {
          id: user.id,
          email: user.email,
          firstName: user.firstName || '',
          lastName: user.lastName || '',
          isEmailVerified: user.isEmailVerified,
          role: role[0].name,
          mfaEnabled: user.mfaEnabled,
        },
      },
    };
  }

  async completeMfaLogin(userId: string, rememberMe = false) {
    const user = await this.userRepository.findById(userId);

    if (!user) {
      throw new BadRequestException({ errors: { email: 'User not found' } });
    }

    // Generate tokens
    const tokens = await this.generateTokens(user.id, user.email, rememberMe);

    // Store refresh token
    const hashedRefreshToken = await bcrypt.hash(tokens.refreshToken, 10);
    const refreshTokenExpiration = new Date();
    refreshTokenExpiration.setDate(refreshTokenExpiration.getDate() + (rememberMe ? 30 : 7));

    await this.refreshTokenRepository.create({
      id: uuidv4(),
      token: hashedRefreshToken,
      userId: user.id,
      expiresAt: refreshTokenExpiration,
    });
    
    const role = await this.roleRepository.getModelRoles(user.id);

    return {
      message: 'Login successful',
      data: {
        tokens: {
          accessToken: tokens.accessToken,
          refreshToken: tokens.refreshToken,
        },
        user: {
          id: user.id,
          email: user.email,
          firstName: user.firstName || '',
          lastName: user.lastName || '',
          isEmailVerified: user.isEmailVerified,
          role: role[0].name,
          mfaEnabled: user.mfaEnabled,
        },
      },
    };
  }

  async verifyEmail(token: string, meta?: RequestMeta) {
    const verificationToken = await this.emailVerificationRepository.findByToken(token);

    console.log(verificationToken);

    if (!verificationToken || verificationToken.used) {
      throw new BadRequestException('Invalid or expired verification token');
    }

    if (new Date() > verificationToken.expiresAt) {
      throw new BadRequestException('Verification token has expired');
    }

    // Update user
    await this.userRepository.setEmailVerified(verificationToken.email, true);

    // Mark token as used
    await this.emailVerificationRepository.markAsUsed(token);

    // Get user ID for logging
    const user = await this.userRepository.findByEmail(verificationToken.email);

    // Log email verification
    this.activityLogger.logAuthEvent({
      userId: user?.id,
      username: verificationToken.email,
      eventType: AuthActivityEvent.EMAIL_VERIFY,
      status: AuthActivityStatus.SUCCESS,
      ipAddress: meta?.ip,
      userAgent: meta?.userAgent,
      metadata: {
        reason: 'Email verified successfully',
      },
    });

    return { message: 'Email verified successfully' };
  }

  async resendVerification(email: string) {
    const user = await this.userRepository.findByEmail(email);

    if (!user) {
      throw new NotFoundException('User not found');
    }

    if (user.isEmailVerified) {
      throw new BadRequestException('Email is already verified');
    }

    // Delete old tokens
    await this.emailVerificationRepository.deleteUnusedByEmail(email);

    // Create new token
    const verificationToken = uuidv4();
    const expiresAt = new Date();
    expiresAt.setHours(expiresAt.getHours() + 24);

    await this.emailVerificationRepository.create({
      id: uuidv4(),
      token: verificationToken,
      email,
      expiresAt,
    });

    // Send email
    await this.mailService.sendVerificationEmail(email, verificationToken);

    return { message: 'Verification email sent successfully' };
  }

  async forgotPassword(email: string, meta?: RequestMeta) {
    const user = await this.userRepository.findByEmail(email);

    // Don't reveal if user exists
    if (!user) {
      this.activityLogger.logAuthEvent({
        username: email,
        eventType: AuthActivityEvent.PASSWORD_RESET_REQUEST,
        status: AuthActivityStatus.FAILURE,
        ipAddress: meta?.ip,
        userAgent: meta?.userAgent,
        metadata: { reason: 'User not found' },
      });
      return {
        message: 'If an account exists with this email, a password reset link has been sent',
      };
    }

    // Delete old reset tokens
    await this.passwordResetRepository.deleteUnusedByUserId(user.id);

    // Create reset token
    const resetToken = uuidv4();
    const expiresAt = new Date();
    expiresAt.setHours(expiresAt.getHours() + 1); // 1 hour

    await this.passwordResetRepository.create({
      id: uuidv4(),
      token: resetToken,
      userId: user.id,
      expiresAt,
    });

    // Send email
    await this.mailService.sendPasswordResetEmail(email, resetToken);

    // Log password reset request
    this.activityLogger.logAuthEvent({
      userId: user.id,
      username: email,
      eventType: AuthActivityEvent.PASSWORD_RESET_REQUEST,
      status: AuthActivityStatus.SUCCESS,
      ipAddress: meta?.ip,
      userAgent: meta?.userAgent,
      metadata: {
        reason: 'Password reset request successful',
      },
    });

    return {
      message: 'If an account exists with this email, a password reset link has been sent',
    };
  }

  async resetPassword(token: string, newPassword: string, meta?: RequestMeta) {
    const resetToken = await this.passwordResetRepository.findByToken(token);

    if (!resetToken || resetToken.used) {
      throw new BadRequestException('Invalid or expired reset token');
    }

    if (new Date() > resetToken.expiresAt) {
      throw new BadRequestException('Reset token has expired');
    }

    // Get user email
    const user = await this.userRepository.findById(resetToken.userId);

    if (!user) {
      throw new NotFoundException('User not found');
    }

    // Hash new password
    const hashedPassword = await bcrypt.hash(newPassword, 12);

    // Update password
    await this.userRepository.updatePassword(resetToken.userId, hashedPassword);

    // Mark token as used
    await this.passwordResetRepository.markAsUsed(token);

    // Invalidate all refresh tokens
    await this.refreshTokenRepository.deleteByUserId(resetToken.userId);

    // Send notification email
    await this.mailService.sendPasswordChangedNotification(user.email);

    // Log password reset completion
    this.activityLogger.logAuthEvent({
      userId: user.id,
      username: user.email,
      eventType: AuthActivityEvent.PASSWORD_RESET_COMPLETE,
      status: AuthActivityStatus.SUCCESS,
      ipAddress: meta?.ip,
      userAgent: meta?.userAgent,
      metadata: {
        reason: 'Password reset successful',
      },
    });

    return { message: 'Password reset successfully' };
  }

  async refreshTokens(refreshToken: string, meta?: RequestMeta) {
    // Verify refresh token
    let payload;
    try {
      payload = this.jwtService.verify(refreshToken, {
        secret: this.configService.get('jwt.refreshSecret'),
      });
    } catch (error) {
      throw new BadRequestException({ errors: { refreshToken: 'Invalid refresh token' } });
    }

    // Find stored refresh token
    const storedTokens = await this.refreshTokenRepository.findByUserId(payload.sub);

    let validToken = null;
    for (const storedToken of storedTokens) {
      const isValid = await bcrypt.compare(refreshToken, storedToken.token);
      if (isValid && new Date() < storedToken.expiresAt) {
        validToken = storedToken;
        break;
      }
    }

    if (!validToken) {
      throw new BadRequestException({ errors: { refreshToken: 'Invalid refresh token' } });
    }

    // Delete old refresh token
    await this.refreshTokenRepository.deleteById(validToken.id);

    // Generate new tokens
    const tokens = await this.generateTokens(payload.sub, payload.email);

    // Store new refresh token
    const hashedRefreshToken = await bcrypt.hash(tokens.refreshToken, 10);
    const refreshTokenExpiration = new Date();
    refreshTokenExpiration.setDate(refreshTokenExpiration.getDate() + 7);

    await this.refreshTokenRepository.create({
      id: uuidv4(),
      token: hashedRefreshToken,
      userId: payload.sub,
      expiresAt: refreshTokenExpiration,
    });

    // Log token refresh
    this.activityLogger.logAuthEvent({
      userId: payload.sub,
      username: payload.email,
      eventType: AuthActivityEvent.TOKEN_REFRESH,
      loginType: 'refresh',
      status: AuthActivityStatus.SUCCESS,
      ipAddress: meta?.ip,
      userAgent: meta?.userAgent,
      metadata: {
        reason: 'Tokens refreshed successfully',
      },
    });

    return {
      message: 'Tokens refreshed successfully',
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
    };
  }

  async logout(userId: string, refreshToken: string, meta?: RequestMeta) {
    // Find and delete the specific refresh token
    const storedTokens = await this.refreshTokenRepository.findByUserId(userId);

    // Get user email for logging
    const user = await this.userRepository.findById(userId);

    for (const storedToken of storedTokens) {
      const isValid = await bcrypt.compare(refreshToken, storedToken.token);
      if (isValid) {
        await this.refreshTokenRepository.deleteById(storedToken.id);
        break;
      }
    }

    // Log logout
    this.activityLogger.logAuthEvent({
      userId,
      username: user?.email || 'unknown',
      eventType: AuthActivityEvent.LOGOUT,
      status: AuthActivityStatus.SUCCESS,
      ipAddress: meta?.ip,
      userAgent: meta?.userAgent,
      metadata: {
        reason: 'Logged out successfully',
      },
    });

    return { message: 'Logged out successfully' };
  }

  async logoutAll(userId: string, meta?: RequestMeta) {
    // Get user email for logging
    const user = await this.userRepository.findById(userId);

    // Delete all refresh tokens for user
    await this.refreshTokenRepository.deleteByUserId(userId);

    // Log logout all
    this.activityLogger.logAuthEvent({
      userId,
      username: user?.email || 'unknown',
      eventType: AuthActivityEvent.LOGOUT_ALL,
      status: AuthActivityStatus.SUCCESS,
      ipAddress: meta?.ip,
      userAgent: meta?.userAgent,
      metadata: {
        reason: 'Logged out from all devices successfully',
      },
    });

    return { message: 'Logged out from all devices successfully' };
  }

  private async generateTokens(userId: string, email: string, rememberMe = false) {
    const payload = { sub: userId, email };

    const accessToken = this.jwtService.sign(payload, {
      secret: this.configService.get('jwt.accessSecret'),
      expiresIn: this.configService.get('jwt.accessExpiration'),
    });

    const refreshTokenExpiration = rememberMe ? '30d' : '7d';
    const refreshToken = this.jwtService.sign(payload, {
      secret: this.configService.get('jwt.refreshSecret'),
      expiresIn: refreshTokenExpiration,
    });

    return { accessToken, refreshToken };
  }

  private async syncRoles(role: string, userId: string) {
    await this.rbacService.syncRoles(role, userId);

    return { message: 'Roles synced successfully' };
  }
}
