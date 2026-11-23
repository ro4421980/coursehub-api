import { ApiProperty } from '@nestjs/swagger';
import { UserRole } from '../../users/user-role.enum.js';

export class AuthenticatedUserResponseDto {
  @ApiProperty({ example: 7 })
  id: number;

  @ApiProperty({ example: 'student@example.test' })
  email: string;

  @ApiProperty({ enum: UserRole, example: UserRole.STUDENT })
  role: UserRole;
}

export class RegisteredUserResponseDto extends AuthenticatedUserResponseDto {
  @ApiProperty({ type: String, format: 'date-time' })
  createdAt: string;
}

export class LoginResponseDto {
  @ApiProperty({ example: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...' })
  accessToken: string;

  @ApiProperty({ type: RegisteredUserResponseDto })
  user: RegisteredUserResponseDto;
}
