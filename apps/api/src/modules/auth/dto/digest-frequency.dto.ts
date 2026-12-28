import { IsIn } from 'class-validator';

export const DIGEST_FREQUENCIES = ['AUTO', 'WEEKLY', 'MONTHLY', 'OFF'] as const;
export type DigestFrequencyValue = (typeof DIGEST_FREQUENCIES)[number];

export class UpdateDigestFrequencyDto {
  @IsIn(DIGEST_FREQUENCIES, {
    message: 'digestFrequency must be one of: ' + DIGEST_FREQUENCIES.join(', '),
  })
  digestFrequency!: DigestFrequencyValue;
}
