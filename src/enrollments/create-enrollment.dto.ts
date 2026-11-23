import { IsInt, IsPositive } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreateEnrollmentDto {
  @ApiProperty({ example: 7, minimum: 1 })
  @IsInt({ message: 'studentId debe ser un número entero' })
  @IsPositive({ message: 'studentId debe ser un número positivo' })
  studentId: number;

  @ApiProperty({ example: 12, minimum: 1 })
  @IsInt({ message: 'courseId debe ser un número entero' })
  @IsPositive({ message: 'courseId debe ser un número positivo' })
  courseId: number;
}
