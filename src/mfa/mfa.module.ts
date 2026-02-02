import { Module, forwardRef } from '@nestjs/common';
import { MfaController } from './mfa.controller';
import { MfaService } from './mfa.service';
import { TotpService } from './totp.service';
import { BackupCodesService } from './backup-codes.service';
import { MailModule } from '../mail/mail.module';
import { AuthModule } from '../auth/auth.module';

@Module({
  imports: [MailModule, forwardRef(() => AuthModule)],
  controllers: [MfaController],
  providers: [MfaService, TotpService, BackupCodesService],
  exports: [MfaService, TotpService, BackupCodesService],
})
export class MfaModule {}

