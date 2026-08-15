import {
  Controller, Get, Param, Query, ParseIntPipe, DefaultValuePipe,
} from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiResponse, ApiTags } from '@nestjs/swagger';
import { ConcertsService } from './concerts.service';

@ApiTags('concerts')
@Controller('concerts')
export class ConcertsController {
  constructor(private readonly concertsService: ConcertsService) {}

  @Get()
  @ApiOperation({ summary: 'List all published concerts' })
  @ApiQuery({ name: 'page', required: false, type: Number, example: 1 })
  @ApiQuery({ name: 'limit', required: false, type: Number, example: 20 })
  @ApiResponse({ status: 200, description: 'List of published concerts' })
  findAll(
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query('limit', new DefaultValuePipe(20), ParseIntPipe) limit: number,
  ) {
    return this.concertsService.findPublished(page, limit);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get concert details with ticket categories' })
  @ApiResponse({ status: 200, description: 'Concert details' })
  @ApiResponse({ status: 404, description: 'Concert not found or not published' })
  findOne(@Param('id') id: string) {
    return this.concertsService.findOne(id);
  }
}
