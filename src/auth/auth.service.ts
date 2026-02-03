import {
  Injectable,
  BadRequestException,
  UnauthorizedException,
  NotFoundException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { DrizzleService } from '../drizzle/drizzle.service';
import { MailService } from '../mail/mail.service';
import * as bcrypt from 'bcrypt';
import { v4 as uuidv4 } from 'uuid';
import { eq, and } from 'drizzle-orm';
import { users, emailVerificationTokens, refreshTokens, passwordResetTokens, mfaTokens, mfaBackupCodes } from '../drizzle/schema';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';

@Injectable()
export class AuthService {
  constructor(
    private drizzle: DrizzleService,
    private jwtService: JwtService,
    private configService: ConfigService,
    private mailService: MailService,
  ) {}

  async register(registerDto: RegisterDto) {
    const { email, password, firstName, lastName } = registerDto;

    // Check if user already exists
    const [existingUser] = await this.drizzle.db
      .select()
      .from(users)
      .where(eq(users.email, email))
      .limit(1);

    if (existingUser) {
      throw new BadRequestException('User with this email already exists');
    }

    // Hash password
    const hashedPassword = await bcrypt.hash(password, 12);

    // Create user
    const [user] = await this.drizzle.db
      .insert(users)
      .values({
        id: uuidv4(),
        email,
        password: hashedPassword,
        firstName,
        lastName,
      })
      .returning({
        id: users.id,
        email: users.email,
        firstName: users.firstName,
        lastName: users.lastName,
        isEmailVerified: users.isEmailVerified,
        role: users.role,
        createdAt: users.createdAt,
      });

    // Create verification token
    const verificationToken = uuidv4();
    const expiresAt = new Date();
    expiresAt.setHours(expiresAt.getHours() + 24); // 24 hours

    await this.drizzle.db.insert(emailVerificationTokens).values({
      id: uuidv4(),
      token: verificationToken,
      email,
      expiresAt,
    });

    // Send verification email
    await this.mailService.sendVerificationEmail(email, verificationToken);

    return {
      message: 'Registration successful. Please check your email to verify your account.',
      user,
    };
  }

  async login(loginDto: LoginDto) {
    const { email, password, rememberMe } = loginDto;

    // Find user
    const [user] = await this.drizzle.db
      .select()
      .from(users)
      .where(eq(users.email, email))
      .limit(1);

    if (!user) {
      throw new UnauthorizedException('Invalid credentials');
    }

    // Check if user is active
    if (!user.isActive) {
      throw new UnauthorizedException('Account is deactivated');
    }

    // Verify password
    const isPasswordValid = await bcrypt.compare(password, user.password);
    if (!isPasswordValid) {
      throw new UnauthorizedException('Invalid credentials');
    }

    // Check if MFA is enabled
    if (user.mfaEnabled) {
      // Generate MFA token
      const mfaToken = uuidv4();
      const expiresAt = new Date();
      expiresAt.setMinutes(expiresAt.getMinutes() + 5);

      await this.drizzle.db.insert(mfaTokens).values({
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
      const backupCodesResult = await this.drizzle.db
        .select()
        .from(mfaBackupCodes)
        .where(and(eq(mfaBackupCodes.userId, user.id), eq(mfaBackupCodes.used, false)))
        .limit(1);
      if (backupCodesResult.length > 0) {
        mfaMethods.push('BACKUP');
      }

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
    refreshTokenExpiration.setDate(
      refreshTokenExpiration.getDate() + (rememberMe ? 30 : 7),
    );

    await this.drizzle.db.insert(refreshTokens).values({
      id: uuidv4(),
      token: hashedRefreshToken,
      userId: user.id,
      expiresAt: refreshTokenExpiration,
    });

    return {
      message: 'Login successful',
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      user: {
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        role: user.role,
        isEmailVerified: user.isEmailVerified,
      },
    };
  }

  async completeMfaLogin(userId: string, rememberMe = false) {
    const [user] = await this.drizzle.db
      .select()
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    if (!user) {
      throw new UnauthorizedException('User not found');
    }

    // Generate tokens
    const tokens = await this.generateTokens(user.id, user.email, rememberMe);

    // Store refresh token
    const hashedRefreshToken = await bcrypt.hash(tokens.refreshToken, 10);
    const refreshTokenExpiration = new Date();
    refreshTokenExpiration.setDate(
      refreshTokenExpiration.getDate() + (rememberMe ? 30 : 7),
    );

    await this.drizzle.db.insert(refreshTokens).values({
      id: uuidv4(),
      token: hashedRefreshToken,
      userId: user.id,
      expiresAt: refreshTokenExpiration,
    });

    return {
      message: 'Login successful',
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      user: {
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        role: user.role,
        isEmailVerified: user.isEmailVerified,
      },
    };
  }

  async verifyEmail(token: string) {
    const [verificationToken] = await this.drizzle.db
      .select()
      .from(emailVerificationTokens)
      .where(eq(emailVerificationTokens.token, token))
      .limit(1);

    console.log(verificationToken);

    if (!verificationToken || verificationToken.used) {
      throw new BadRequestException('Invalid or expired verification token');
    }

    if (new Date() > verificationToken.expiresAt) {
      throw new BadRequestException('Verification token has expired');
    }

    // Update user
    await this.drizzle.db
      .update(users)
      .set({ isEmailVerified: true })
      .where(eq(users.email, verificationToken.email));

    // Mark token as used
    await this.drizzle.db
      .update(emailVerificationTokens)
      .set({ used: true })
      .where(eq(emailVerificationTokens.token, token));

    return { message: 'Email verified successfully' };
  }

  async resendVerification(email: string) {
    const [user] = await this.drizzle.db
      .select()
      .from(users)
      .where(eq(users.email, email))
      .limit(1);

    if (!user) {
      throw new NotFoundException('User not found');
    }

    if (user.isEmailVerified) {
      throw new BadRequestException('Email is already verified');
    }

    // Delete old tokens
    await this.drizzle.db
      .delete(emailVerificationTokens)
      .where(and(eq(emailVerificationTokens.email, email), eq(emailVerificationTokens.used, false)));

    // Create new token
    const verificationToken = uuidv4();
    const expiresAt = new Date();
    expiresAt.setHours(expiresAt.getHours() + 24);

    await this.drizzle.db.insert(emailVerificationTokens).values({
      id: uuidv4(),
      token: verificationToken,
      email,
      expiresAt,
    });

    // Send email
    await this.mailService.sendVerificationEmail(email, verificationToken);

    return { message: 'Verification email sent successfully' };
  }

  async forgotPassword(email: string) {
    const [user] = await this.drizzle.db
      .select()
      .from(users)
      .where(eq(users.email, email))
      .limit(1);

    // Don't reveal if user exists
    if (!user) {
      return {
        message: 'If an account exists with this email, a password reset link has been sent',
      };
    }

    // Delete old reset tokens
    await this.drizzle.db
      .delete(passwordResetTokens)
      .where(and(eq(passwordResetTokens.userId, user.id), eq(passwordResetTokens.used, false)));

    // Create reset token
    const resetToken = uuidv4();
    const expiresAt = new Date();
    expiresAt.setHours(expiresAt.getHours() + 1); // 1 hour

    await this.drizzle.db.insert(passwordResetTokens).values({
      id: uuidv4(),
      token: resetToken,
      userId: user.id,
      expiresAt,
    });

    // Send email
    await this.mailService.sendPasswordResetEmail(email, resetToken);

    return {
      message: 'If an account exists with this email, a password reset link has been sent',
    };
  }

  async resetPassword(token: string, newPassword: string) {
    const [resetToken] = await this.drizzle.db
      .select()
      .from(passwordResetTokens)
      .where(eq(passwordResetTokens.token, token))
      .limit(1);

    if (!resetToken || resetToken.used) {
      throw new BadRequestException('Invalid or expired reset token');
    }

    if (new Date() > resetToken.expiresAt) {
      throw new BadRequestException('Reset token has expired');
    }

    // Get user email
    const [user] = await this.drizzle.db
      .select({ email: users.email })
      .from(users)
      .where(eq(users.id, resetToken.userId))
      .limit(1);

    if (!user) {
      throw new NotFoundException('User not found');
    }

    // Hash new password
    const hashedPassword = await bcrypt.hash(newPassword, 12);

    // Update password
    await this.drizzle.db
      .update(users)
      .set({ password: hashedPassword })
      .where(eq(users.id, resetToken.userId));

    // Mark token as used
    await this.drizzle.db
      .update(passwordResetTokens)
      .set({ used: true })
      .where(eq(passwordResetTokens.token, token));

    // Invalidate all refresh tokens
    await this.drizzle.db
      .delete(refreshTokens)
      .where(eq(refreshTokens.userId, resetToken.userId));

    // Send notification email
    await this.mailService.sendPasswordChangedNotification(user.email);

    return { message: 'Password reset successfully' };
  }

  async refreshTokens(refreshToken: string) {
    // Verify refresh token
    let payload;
    try {
      payload = this.jwtService.verify(refreshToken, {
        secret: this.configService.get('jwt.refreshSecret'),
      });
    } catch (error) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    // Find stored refresh token
    const storedTokens = await this.drizzle.db
      .select()
      .from(refreshTokens)
      .where(eq(refreshTokens.userId, payload.sub));

    let validToken = null;
    for (const storedToken of storedTokens) {
      const isValid = await bcrypt.compare(refreshToken, storedToken.token);
      if (isValid && new Date() < storedToken.expiresAt) {
        validToken = storedToken;
        break;
      }
    }

    if (!validToken) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    // Delete old refresh token
    await this.drizzle.db
      .delete(refreshTokens)
      .where(eq(refreshTokens.id, validToken.id));

    // Generate new tokens
    const tokens = await this.generateTokens(payload.sub, payload.email);

    // Store new refresh token
    const hashedRefreshToken = await bcrypt.hash(tokens.refreshToken, 10);
    const refreshTokenExpiration = new Date();
    refreshTokenExpiration.setDate(refreshTokenExpiration.getDate() + 7);

    await this.drizzle.db.insert(refreshTokens).values({
      id: uuidv4(),
      token: hashedRefreshToken,
      userId: payload.sub,
      expiresAt: refreshTokenExpiration,
    });

    return {
      message: 'Tokens refreshed successfully',
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
    };
  }

  async logout(userId: string, refreshToken: string) {
    // Find and delete the specific refresh token
    const storedTokens = await this.drizzle.db
      .select()
      .from(refreshTokens)
      .where(eq(refreshTokens.userId, userId));

    for (const storedToken of storedTokens) {
      const isValid = await bcrypt.compare(refreshToken, storedToken.token);
      if (isValid) {
        await this.drizzle.db
          .delete(refreshTokens)
          .where(eq(refreshTokens.id, storedToken.id));
        break;
      }
    }

    return { message: 'Logged out successfully' };
  }

  async logoutAll(userId: string) {
    // Delete all refresh tokens for user
    await this.drizzle.db
      .delete(refreshTokens)
      .where(eq(refreshTokens.userId, userId));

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
}

