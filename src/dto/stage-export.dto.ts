import { ApiProperty } from '@nestjs/swagger';
import { ScheduleContainerTimeMode } from '../entity/festival/schedule-container.entity';

export class StageExportContainerDTO {
    @ApiProperty({ example: 'main-stage' })
    code: string;

    @ApiProperty({ example: 'Сценическое расписание' })
    name: string;

    @ApiProperty({ enum: ['calculated', 'explicit', 'none'] })
    timeMode: ScheduleContainerTimeMode;

    @ApiProperty({ type: String, nullable: true, example: '12:00', description: 'Time of day (HH:MM). The festival date is not stored.' })
    defaultStartTime: string | null;
}

export class StageExportBlockDTO {
    @ApiProperty()
    id: string;

    @ApiProperty()
    name: string;

    @ApiProperty()
    order: number;

    @ApiProperty()
    durationSeconds: number;

    @ApiProperty({ type: String, nullable: true, example: '12:15', description: 'Start time of day (HH:MM), as shown on the site' })
    startTime: string | null;

    @ApiProperty({ type: String, nullable: true, description: 'End time of day (HH:MM); only for containers with explicit times' })
    endTime: string | null;
}

export class StageExportFileDTO {
    @ApiProperty({ example: 'audio', description: 'Field code' })
    code: string;

    @ApiProperty({ example: 'J9qriKmFzW.mp3', description: 'Value stored in the application, normally the uploaded file name' })
    name: string;

    @ApiProperty({
        type: String,
        nullable: true,
        example: '/u/J9qriKmFzW.mp3',
        description: 'Download URL relative to the site origin; null when the stored value is not a plain file name',
    })
    url: string | null;

    @ApiProperty({ type: Number, nullable: true, description: 'Size in bytes; null when the file does not exist' })
    size: number | null;

    @ApiProperty({ description: 'Whether the file exists in the uploads directory' })
    exists: boolean;
}

export class StageExportItemDTO {
    @ApiProperty({ description: 'Schedule item id' })
    id: string;

    @ApiProperty()
    blockId: string;

    @ApiProperty({ description: 'Order within the block' })
    order: number;

    @ApiProperty({
        type: Number,
        nullable: true,
        description: 'Sequence number assigned when the numbering was locked; null while it is not locked',
    })
    number: number | null;

    @ApiProperty()
    title: string;

    @ApiProperty({ type: String, nullable: true })
    subtitle: string | null;

    @ApiProperty({ type: String, nullable: true, description: 'Null for items without an application (breaks, announcements)' })
    applicationId: string | null;

    @ApiProperty({ type: String, nullable: true })
    nomination: string | null;

    @ApiProperty({ type: String, nullable: true })
    nicknames: string | null;

    @ApiProperty({ type: String, nullable: true })
    characters: string | null;

    @ApiProperty({ type: String, nullable: true })
    original: string | null;

    @ApiProperty({ type: String, nullable: true })
    city: string | null;

    @ApiProperty({
        type: 'object',
        additionalProperties: { type: 'string' },
        description: 'Raw application values by field code, except contact details',
    })
    fields: Record<string, string>;

    @ApiProperty({ type: StageExportFileDTO, isArray: true })
    files: StageExportFileDTO[];
}

export class StageExportDTO {
    @ApiProperty({ example: 1 })
    schemaVersion: number;

    @ApiProperty({ example: '2026-11-20T10:00:00.000Z' })
    generatedAt: string;

    @ApiProperty({ type: StageExportContainerDTO })
    container: StageExportContainerDTO;

    @ApiProperty({ type: StageExportBlockDTO, isArray: true })
    blocks: StageExportBlockDTO[];

    @ApiProperty({ type: StageExportItemDTO, isArray: true })
    items: StageExportItemDTO[];
}
