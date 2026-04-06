import { Module, Global } from '@nestjs/common';
import { DrizzleModule } from '../drizzle/drizzle.module';

// Import all repositories
import { UserRepository } from './user.repository';
import { RefreshTokenRepository } from './refresh-token.repository';
import { EmailVerificationRepository } from './email-verification.repository';
import { PasswordResetRepository } from './password-reset.repository';
import { MfaBackupCodeRepository } from './mfa-backup-code.repository';
import { MfaTokenRepository } from './mfa-token.repository';
import { MfaVerificationAttemptRepository } from './mfa-verification-attempt.repository';
import { RoleRepository } from './role.repository';
import { PermissionRepository } from './permission.repository';
import { AuthActivityLogRepository } from './auth-activity-log.repository';
import { PageActivityLogRepository } from './page-activity-log.repository';
import { OrganizationRepository } from './organization.repository';

const repositories = [
  UserRepository,
  RefreshTokenRepository,
  EmailVerificationRepository,
  PasswordResetRepository,
  MfaBackupCodeRepository,
  MfaTokenRepository,
  MfaVerificationAttemptRepository,
  RoleRepository,
  PermissionRepository,
  AuthActivityLogRepository,
  PageActivityLogRepository,
  OrganizationRepository,
];

@Global()
@Module({
  imports: [DrizzleModule],
  providers: [...repositories],
  exports: [...repositories],
})
export class RepositoriesModule {}
