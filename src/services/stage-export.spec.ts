/* global describe, it, expect, beforeAll, afterAll, jest */
import { promises as fs } from 'fs';
import * as os from 'os';
import * as path from 'path';
import { NotFoundException } from '@nestjs/common';
import { Repository } from 'typeorm';
import { describeUploadedFile, firstFieldValue, isPlainFileName, StageExportService } from './stage-export.service';
import { ScheduleService } from './schedule.service';
import { ScheduleContainer } from '../entity/festival/schedule-container.entity';
import { Block } from '../entity/festival/block.entity';
import { ScheduleItem } from '../entity/festival/schedule-item.entity';
import { Application } from '../entity/festival/application.entity';
import { FieldType } from '../enums/fieldType';

describe('stage export helpers', () => {
    it.each(['J9qriKmFzW.mp3', 'tTj5w1bv2Q.png', 'Ð\u0098Ð¼Ñ\u008f', 'no-extension'])('accepts plain file name %p', name => {
        expect(isPlainFileName(name)).toBe(true);
    });

    it.each(['', '.', '..', '../secret.txt', 'a/b.png', 'C:\\fakepath\\TwinsT_OnMyYouth_4-03.mp3', '/etc/passwd', 'a\0b'])(
        'rejects %p',
        name => {
            expect(isPlainFileName(name)).toBe(false);
        },
    );

    it('picks the first non-empty value in code order', () => {
        expect(firstFieldValue({ nickname: 'Nick', team_name: '  Team ' }, ['nick_or_team', 'team_name', 'nickname'])).toBe('Team');
        expect(firstFieldValue({ nickname: '  ' }, ['nickname'])).toBeNull();
    });
});

describe('describeUploadedFile', () => {
    let uploadDir: string;

    beforeAll(async () => {
        uploadDir = await fs.mkdtemp(path.join(os.tmpdir(), 'stage-export-'));
        await fs.writeFile(path.join(uploadDir, 'track.mp3'), Buffer.alloc(1234));
        await fs.mkdir(path.join(uploadDir, 'folder'));
        await fs.writeFile(path.join(path.dirname(uploadDir), 'outside.txt'), 'x');
    });

    afterAll(async () => {
        await fs.rm(uploadDir, { recursive: true, force: true });
        await fs.rm(path.join(path.dirname(uploadDir), 'outside.txt'), { force: true });
    });

    it('reports size and url for an existing file', async () => {
        expect(await describeUploadedFile(uploadDir, 'audio', 'track.mp3')).toEqual({
            code: 'audio',
            name: 'track.mp3',
            url: '/u/track.mp3',
            size: 1234,
            exists: true,
        });
    });

    it('flags a missing file and a directory as not existing', async () => {
        expect(await describeUploadedFile(uploadDir, 'audio', 'gone.mp3')).toEqual({
            code: 'audio',
            name: 'gone.mp3',
            url: '/u/gone.mp3',
            size: null,
            exists: false,
        });
        expect((await describeUploadedFile(uploadDir, 'audio', 'folder')).exists).toBe(false);
    });

    it('never looks outside the uploads directory', async () => {
        expect(await describeUploadedFile(uploadDir, 'audio', '../outside.txt')).toEqual({
            code: 'audio',
            name: '../outside.txt',
            url: null,
            size: null,
            exists: false,
        });
        expect((await describeUploadedFile(uploadDir, 'audio', 'C:\\fakepath\\TwinsT_OnMyYouth_4-03.mp3')).url).toBeNull();
    });

    it('url-encodes the name', async () => {
        expect((await describeUploadedFile(uploadDir, 'fon_pic', 'фон #1.png')).url).toBe('/u/%D1%84%D0%BE%D0%BD%20%231.png');
    });
});

describe('StageExportService', () => {
    const container = {
        scheduleContainerId: 'c1',
        code: 'main-stage',
        name: 'Сцена',
        timeMode: 'calculated',
        defaultStartTime: '12:00',
    } as ScheduleContainer;
    // durationInSeconds is a numeric column, which pg returns as a string.
    const blocks = [
        { blockId: 'b1', name: 'Открытие', order: 1, durationInSeconds: '900' },
        { blockId: 'b2', name: 'Перерыв', order: 2, durationInSeconds: '1800' },
        { blockId: 'b3', name: 'Cover Dance', order: 3, durationInSeconds: '600' },
    ] as unknown as Block[];
    const scheduleItems = [
        {
            scheduleItemId: 's2',
            blockId: 'b3',
            order: 0,
            name: 'Team (Уфа)',
            title: 'Team (Уфа)',
            applicationId: 'a1',
            assignedSequenceNumber: 7,
        },
        {
            scheduleItemId: 's1',
            blockId: 'b1',
            order: 0,
            name: 'Приветствие',
            title: 'Приветствие',
            subtitle: 'Ведущие',
            applicationId: null,
        },
    ] as ScheduleItem[];
    const field = (code: string, type = FieldType.Text) => ({ code, type });
    const application = {
        applicationId: 'a1',
        subNomination: { nomination: { name: 'Cover Dance' } },
        applicationData: [
            { field: field('team_name'), value: 'Team' },
            { field: field('song_name'), value: 'Song' },
            { field: field('city'), value: 'Уфа' },
            { field: field('mobile'), value: '+70000000000' },
            { field: field('email'), value: 'x@example.com' },
            { field: field('FIO'), value: 'Иванова Анна' },
            { field: field('fon_pic', FieldType.UploadImage), value: 'missing.png' },
            { field: field('audio', FieldType.UploadMusic), value: 'C:\\fakepath\\a.mp3' },
            { field: field('costume', FieldType.UploadImage), value: '' },
        ],
    } as unknown as Application;

    const queryBuilder = {
        leftJoinAndSelect: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        addOrderBy: jest.fn().mockReturnThis(),
        getMany: jest.fn().mockResolvedValue([application]),
    };
    const createService = (foundContainer: ScheduleContainer | null) =>
        new StageExportService(
            { findOne: jest.fn().mockResolvedValue(foundContainer) } as unknown as Repository<ScheduleContainer>,
            { find: jest.fn().mockResolvedValue(blocks) } as unknown as Repository<Block>,
            { find: jest.fn().mockResolvedValue(scheduleItems) } as unknown as Repository<ScheduleItem>,
            { createQueryBuilder: () => queryBuilder } as unknown as Repository<Application>,
            new ScheduleService(null, null, null, null, null),
        );

    it('exports blocks, items in block order, application values and files', async () => {
        const result = await createService(container).getExport();

        expect(result.schemaVersion).toBe(1);
        expect(result.container).toEqual({ code: 'main-stage', name: 'Сцена', timeMode: 'calculated', defaultStartTime: '12:00' });
        expect(result.blocks).toEqual([
            { id: 'b1', name: 'Открытие', order: 1, durationSeconds: 900, startTime: '12:00', endTime: null },
            { id: 'b2', name: 'Перерыв', order: 2, durationSeconds: 1800, startTime: '12:15', endTime: null },
            { id: 'b3', name: 'Cover Dance', order: 3, durationSeconds: 600, startTime: '12:45', endTime: null },
        ]);
        expect(result.items.map(item => item.id)).toEqual(['s1', 's2']);
        // The number is the one assigned by locking, not the position; an item without one exports null.
        expect(result.items.map(item => item.number)).toEqual([null, 7]);
        expect(result.items[0]).toMatchObject({
            title: 'Приветствие',
            subtitle: 'Ведущие',
            applicationId: null,
            nomination: null,
            nicknames: null,
            fields: {},
            files: [],
        });
        expect(result.items[1]).toMatchObject({
            blockId: 'b3',
            applicationId: 'a1',
            nomination: 'Cover Dance',
            nicknames: 'Team',
            characters: 'Song',
            original: null,
            city: 'Уфа',
        });
        expect(Object.keys(result.items[1].fields)).toEqual(['team_name', 'song_name', 'city', 'fon_pic', 'audio', 'costume']);
        expect(result.items[1].files).toEqual([
            { code: 'fon_pic', name: 'missing.png', url: '/u/missing.png', size: null, exists: false },
            { code: 'audio', name: 'C:\\fakepath\\a.mp3', url: null, size: null, exists: false },
        ]);
    });

    it('returns 404 for an unknown container', async () => {
        await expect(createService(null).getExport('nope')).rejects.toThrow(NotFoundException);
    });
});
