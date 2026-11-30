import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { promises as fs } from 'fs';
import * as path from 'path';
import { Application } from '../entity/festival/application.entity';
import { Block } from '../entity/festival/block.entity';
import { ScheduleContainer } from '../entity/festival/schedule-container.entity';
import { ScheduleItem } from '../entity/festival/schedule-item.entity';
import { FieldType } from '../enums/fieldType';
import { StageExportBlockDTO, StageExportDTO, StageExportFileDTO, StageExportItemDTO } from '../dto/stage-export.dto';
import { ScheduleService } from './schedule.service';

export const STAGE_EXPORT_SCHEMA_VERSION = 1;
export const DEFAULT_STAGE_CONTAINER_CODE = 'main-stage';

/** Contact details and legal names stay on the server: the stage app only needs what is shown or played on stage. */
export const STAGE_EXPORT_EXCLUDED_FIELD_CODES: ReadonlySet<string> = new Set([
    'mobile',
    'email',
    'socmedia',
    'FIO',
    'FIO_model',
    'fio_group',
]);

const NICKNAME_CODES = ['nick_or_team', 'nick_model', 'team_name', 'nickname', 'name'];
const CHARACTER_CODES = ['char_name', 'song_name'];
const FILE_FIELD_TYPES: ReadonlySet<string> = new Set([FieldType.UploadImage, FieldType.UploadMusic]);

/** True for a bare file name that can only point inside the uploads directory. */
export const isPlainFileName = (value: string): boolean =>
    value.length > 0 && value !== '.' && value !== '..' && !/[\\/\0]/.test(value) && path.basename(value) === value;

/** The first non-empty value among the codes, in the order given. */
export const firstFieldValue = (fields: Record<string, string>, codes: string[]): string | null => {
    for (const code of codes) {
        const value = fields[code]?.trim();
        if (value) return value;
    }
    return null;
};

export const describeUploadedFile = async (uploadDir: string, code: string, name: string): Promise<StageExportFileDTO> => {
    if (!isPlainFileName(name)) {
        return { code, name, url: null, size: null, exists: false };
    }

    const url = `/u/${encodeURIComponent(name)}`;
    try {
        const stat = await fs.stat(path.join(uploadDir, name));
        if (stat.isFile()) {
            return { code, name, url, size: stat.size, exists: true };
        }
    } catch {
        // Missing or unreadable: reported as exists=false.
    }
    return { code, name, url, size: null, exists: false };
};

@Injectable()
export class StageExportService {
    constructor(
        @InjectRepository(ScheduleContainer) private readonly containerRepository: Repository<ScheduleContainer>,
        @InjectRepository(Block) private readonly blockRepository: Repository<Block>,
        @InjectRepository(ScheduleItem) private readonly scheduleItemRepository: Repository<ScheduleItem>,
        @InjectRepository(Application) private readonly applicationRepository: Repository<Application>,
        private readonly scheduleService: ScheduleService,
    ) {}

    async getExport(containerCode = DEFAULT_STAGE_CONTAINER_CODE): Promise<StageExportDTO> {
        const container = await this.containerRepository.findOne({ where: { code: containerCode } });
        if (!container) {
            throw new NotFoundException(`Schedule container "${containerCode}" not found`);
        }

        const blocks = await this.blockRepository.find({
            where: { scheduleContainerId: container.scheduleContainerId },
            order: { order: 'ASC' },
        });
        const scheduleItems = blocks.length
            ? await this.scheduleItemRepository.find({
                  where: { blockId: In(blocks.map(block => block.blockId)) },
                  order: { order: 'ASC' },
              })
            : [];
        const applications = await this.getApplications(scheduleItems);
        const startTimes = this.scheduleService.getBlockStartTimes(container, blocks);
        const uploadDir = process.env.UPLOAD_PATH || './uploads';

        const items: StageExportItemDTO[] = [];
        for (const block of blocks) {
            for (const scheduleItem of scheduleItems.filter(item => item.blockId === block.blockId)) {
                items.push(await this.mapItem(scheduleItem, applications.get(scheduleItem.applicationId), uploadDir));
            }
        }

        return {
            schemaVersion: STAGE_EXPORT_SCHEMA_VERSION,
            generatedAt: new Date().toISOString(),
            container: {
                code: container.code,
                name: container.name,
                timeMode: container.timeMode,
                defaultStartTime: container.defaultStartTime || null,
            },
            blocks: blocks.map(
                (block): StageExportBlockDTO => ({
                    id: block.blockId,
                    name: block.name,
                    order: block.order,
                    durationSeconds: Number(block.durationInSeconds) || 0,
                    startTime: startTimes.get(block.blockId) || null,
                    endTime: container.timeMode === 'explicit' ? block.endTime || null : null,
                }),
            ),
            items,
        };
    }

    private async getApplications(scheduleItems: ScheduleItem[]): Promise<Map<string, Application>> {
        const ids = [...new Set(scheduleItems.map(item => item.applicationId).filter(Boolean))];
        if (!ids.length) {
            return new Map();
        }

        // schedule_item.applicationId is varchar and application.applicationId is uuid.
        const applications = await this.applicationRepository
            .createQueryBuilder('application')
            .leftJoinAndSelect('application.subNomination', 'subNomination')
            .leftJoinAndSelect('subNomination.nomination', 'nomination')
            .leftJoinAndSelect('application.applicationData', 'applicationData')
            .leftJoinAndSelect('applicationData.field', 'field')
            .where('"application"."applicationId"::text IN (:...ids)', { ids })
            .orderBy('field.order', 'ASC')
            .addOrderBy('field.code', 'ASC')
            .getMany();

        return new Map(applications.map(application => [application.applicationId, application]));
    }

    private async mapItem(
        scheduleItem: ScheduleItem,
        application: Application | undefined,
        uploadDir: string,
    ): Promise<StageExportItemDTO> {
        const fields: Record<string, string> = {};
        const files: StageExportFileDTO[] = [];

        for (const data of application?.applicationData ?? []) {
            const code = data.field?.code;
            if (!code || STAGE_EXPORT_EXCLUDED_FIELD_CODES.has(code)) continue;

            const value = data.value ?? '';
            fields[code] = value;
            if (FILE_FIELD_TYPES.has(data.field.type) && value.trim()) {
                files.push(await describeUploadedFile(uploadDir, code, value));
            }
        }

        return {
            id: scheduleItem.scheduleItemId,
            blockId: scheduleItem.blockId,
            order: scheduleItem.order,
            number: scheduleItem.assignedSequenceNumber ?? null,
            title: scheduleItem.title || scheduleItem.name,
            subtitle: scheduleItem.subtitle || null,
            applicationId: scheduleItem.applicationId || null,
            nomination: application?.subNomination?.nomination?.name ?? null,
            nicknames: firstFieldValue(fields, NICKNAME_CODES),
            characters: firstFieldValue(fields, CHARACTER_CODES),
            original: firstFieldValue(fields, ['fandom']),
            city: firstFieldValue(fields, ['city']),
            fields,
            files,
        };
    }
}
