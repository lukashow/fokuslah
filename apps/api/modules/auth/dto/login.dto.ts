import { ApiProperty } from '@nestjs/swagger';

export class LoginDto {
  @ApiProperty({ example: 'dev@stuckqueuevalley.com' })
  email!: string;

  @ApiProperty({ example: 'securePassword123!' })
  password!: string;
}
