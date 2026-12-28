import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { JwtStrategy } from '../../strategies/jwt.strategy';
import { resolveJwtSecret } from '../../strategies/jwt-secret';
import { PrismaModule } from '../../prisma/prisma.module';
import { TrustModule } from '../trust/trust.module';
import { MailModule } from '../mail/mail.module';
import { ReferralsModule } from '../referrals/referrals.module';

@Module({
  imports: [
    PassportModule,
    JwtModule.register({
      secret: resolveJwtSecret(),
      signOptions: { expiresIn: '1h', algorithm: 'HS256' as const },
    }),
    PrismaModule,
    TrustModule,
    MailModule,
    // Referral attribution (registration) + qualification (email verification)
    ReferralsModule,
  ],
  controllers: [AuthController],
  providers: [AuthService, JwtStrategy],
  exports: [AuthService, JwtModule],
})
export class AuthModule {}
