import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { EnrollmentsService } from './enrollments.service.js';
import { CreateEnrollmentDto } from './create-enrollment.dto.js';
import { EnrollmentsQueryDto } from './dto/enrollments-query.dto.js';

@Controller('enrollments')
@ApiTags('Matrículas')
export class EnrollmentsController {
  constructor(private readonly enrollmentsService: EnrollmentsService) {}

  @Post()
  @ApiOperation({ summary: 'Matricula a un estudiante en un curso' })
  @ApiCreatedResponse({ description: 'Matrícula creada.' })
  @ApiBadRequestResponse({ description: 'Los identificadores no son válidos.' })
  create(@Body() dto: CreateEnrollmentDto) {
    return this.enrollmentsService.create(dto);
  }

  @Get()
  @ApiOperation({ summary: 'Lista matrículas' })
  @ApiOkResponse({ description: 'Lista paginada de matrículas.' })
  @ApiBadRequestResponse({ description: 'Los filtros no son válidos.' })
  findAll(@Query() query: EnrollmentsQueryDto) {
    return this.enrollmentsService.findAll(query);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Elimina una matrícula' })
  @ApiNoContentResponse({ description: 'Matrícula eliminada.' })
  @ApiBadRequestResponse({ description: 'El identificador no es válido.' })
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.enrollmentsService.remove(id);
  }
}
