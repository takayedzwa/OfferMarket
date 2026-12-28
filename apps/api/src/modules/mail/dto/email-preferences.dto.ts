import { IsBoolean, IsEnum, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { DigestFrequency } from '@prisma/client';

export class UpdateEmailPreferencesDto {
  @IsString()
  @IsNotEmpty()
  token!: string;

  @IsOptional()
  @IsEnum(DigestFrequency)
  digestFrequency?: DigestFrequency;

  @IsOptional()
  @IsBoolean()
  nudgeConsent?: boolean;
}
