import { IsBoolean, IsIn, IsOptional } from 'class-validator';

export class RunDigestDto {
  @IsIn(['weekly', 'monthly'])
  digestType!: 'weekly' | 'monthly';

  /** Force a dry-run even while the engine is disabled. */
  @IsOptional()
  @IsBoolean()
  dryRun?: boolean;
}
