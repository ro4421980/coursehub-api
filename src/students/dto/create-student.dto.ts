import {
  IsString,
  IsEmail,
  IsInt,
  IsBoolean,
  IsOptional,
  Min,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateStudentDto {
  @ApiProperty({ example: 'Ana Pérez' })
  @IsString()
  name: string;

  @ApiProperty({ example: 'ana@example.test' })
  @IsEmail()
  email: string;

  @ApiProperty({ example: 20, minimum: 1 })
  @IsInt()
  @Min(1)
  age: number;

  @ApiProperty({ example: 'Ingeniería' })
  @IsString()
  career: string;

  @ApiProperty({ example: 3, minimum: 1 })
  @IsInt()
  @Min(1)
  semester: number;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
