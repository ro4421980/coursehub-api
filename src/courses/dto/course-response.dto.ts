import { ApiProperty } from '@nestjs/swagger';

export class CourseResponseDto {
  @ApiProperty({ example: 5 })
  id: number;

  @ApiProperty({ example: 'NestJS' })
  title: string;

  @ApiProperty({ enum: ['beginner', 'intermediate', 'advanced'] })
  level: string;

  @ApiProperty({ example: 2, nullable: true })
  createdByUserId: number | null;
}

export class CoursePageMetaResponseDto {
  @ApiProperty({ example: 25 })
  total: number;

  @ApiProperty({ example: 1 })
  page: number;

  @ApiProperty({ example: 10 })
  limit: number;

  @ApiProperty({ example: 3 })
  totalPages: number;
}

export class CoursePageResponseDto {
  @ApiProperty({ type: [CourseResponseDto] })
  items: CourseResponseDto[];

  @ApiProperty({ type: () => CoursePageMetaResponseDto })
  meta: CoursePageMetaResponseDto;
}
