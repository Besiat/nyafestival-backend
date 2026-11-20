import { Controller, Get, Header, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiResponse, ApiTags } from '@nestjs/swagger';
import { StageExportGuard } from '../guards/stage-export-guard';
import { StageExportDTO } from '../dto/stage-export.dto';
import { DEFAULT_STAGE_CONTAINER_CODE, StageExportService } from '../services/stage-export.service';

@Controller('api/stage')
@ApiTags('Stage')
export class StageController {
    constructor(private readonly stageExportService: StageExportService) {}

    @Get('export')
    @UseGuards(StageExportGuard)
    @ApiBearerAuth()
    @Header('Cache-Control', 'no-store')
    @ApiOperation({
        operationId: 'getStageExport',
        summary: 'Schedule with application data and uploaded files for the stage app',
        description:
            'Read-only. Requires `Authorization: Bearer <STAGE_EXPORT_TOKEN>`. Files are downloaded from their `url`, resolved against the site origin.',
    })
    @ApiQuery({ name: 'container', required: false, description: `Schedule container code (default ${DEFAULT_STAGE_CONTAINER_CODE})` })
    @ApiResponse({ status: 200, type: StageExportDTO })
    @ApiResponse({ status: 401, description: 'Missing or wrong token' })
    @ApiResponse({ status: 404, description: 'No schedule container with this code' })
    @ApiResponse({ status: 503, description: 'STAGE_EXPORT_TOKEN is not set on the server' })
    async getExport(@Query('container') container?: string): Promise<StageExportDTO> {
        const code = typeof container === 'string' && container.trim() ? container.trim() : DEFAULT_STAGE_CONTAINER_CODE;
        return this.stageExportService.getExport(code);
    }
}
