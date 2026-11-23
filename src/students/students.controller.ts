import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { StudentsService } from './students.service.js';
import { CreateStudentDto } from './dto/create-student.dto.js';
import { UpdateStudentDto } from './dto/update-student.dto.js';
import { FilterStudentDto } from './dto/filter-student.dto.js';
import { ParseStudentIdPipe } from './pipes/parse-student-id.pipe.js';

@Controller('students')
@ApiTags('Estudiantes')
export class StudentsController {
  constructor(private readonly studentsService: StudentsService) {}

  @Get()
  @ApiOperation({ summary: 'Lista estudiantes con filtros' })
  @ApiOkResponse({ description: 'Lista de estudiantes.' })
  findAll(@Query() filters: FilterStudentDto) {
    return this.studentsService.findAll(filters);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Obtiene un estudiante por identificador' })
  @ApiOkResponse({ description: 'Estudiante encontrado.' })
  @ApiBadRequestResponse({ description: 'El identificador no es válido.' })
  @ApiNotFoundResponse({ description: 'El estudiante no existe.' })
  findOne(@Param('id', ParseStudentIdPipe) id: number) {
    return this.studentsService.findOne(id);
  }

  @Post()
  @ApiOperation({ summary: 'Registra un estudiante' })
  @ApiCreatedResponse({ description: 'Estudiante creado.' })
  @ApiBadRequestResponse({ description: 'El cuerpo no cumple el DTO.' })
  create(@Body() createStudentDto: CreateStudentDto) {
    return this.studentsService.create(createStudentDto);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Actualiza un estudiante' })
  @ApiOkResponse({ description: 'Estudiante actualizado.' })
  @ApiBadRequestResponse({ description: 'Identificador o cuerpo inválido.' })
  @ApiNotFoundResponse({ description: 'El estudiante no existe.' })
  update(
    @Param('id', ParseStudentIdPipe) id: number,
    @Body() updateStudentDto: UpdateStudentDto,
  ) {
    return this.studentsService.update(id, updateStudentDto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Elimina un estudiante' })
  @ApiNoContentResponse({ description: 'Estudiante eliminado.' })
  @ApiBadRequestResponse({ description: 'El identificador no es válido.' })
  @ApiNotFoundResponse({ description: 'El estudiante no existe.' })
  remove(@Param('id', ParseStudentIdPipe) id: number) {
    return this.studentsService.remove(id);
  }

  @Patch(':id/status')
  @ApiOperation({ summary: 'Alterna el estado activo del estudiante' })
  @ApiOkResponse({ description: 'Estado actualizado.' })
  @ApiBadRequestResponse({ description: 'El identificador no es válido.' })
  @ApiNotFoundResponse({ description: 'El estudiante no existe.' })
  toggleStatus(@Param('id', ParseStudentIdPipe) id: number) {
    return this.studentsService.toggleStatus(id);
  }
}
