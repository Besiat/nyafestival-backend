/* global describe, it, expect, beforeEach, afterEach */
import { ExecutionContext, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { StageExportGuard } from './stage-export-guard';

const contextWith = (authorization?: string) =>
    ({
        switchToHttp: () => ({ getRequest: () => ({ headers: authorization === undefined ? {} : { authorization } }) }),
    }) as ExecutionContext;

describe('StageExportGuard', () => {
    const guard = new StageExportGuard();
    const original = process.env.STAGE_EXPORT_TOKEN;

    beforeEach(() => {
        process.env.STAGE_EXPORT_TOKEN = 'correct-token';
    });
    afterEach(() => {
        if (original === undefined) delete process.env.STAGE_EXPORT_TOKEN;
        else process.env.STAGE_EXPORT_TOKEN = original;
    });

    it('accepts the configured bearer token', () => {
        expect(guard.canActivate(contextWith('Bearer correct-token'))).toBe(true);
        expect(guard.canActivate(contextWith('bearer correct-token'))).toBe(true);
    });

    it.each([undefined, '', 'correct-token', 'Bearer', 'Bearer wrong-token', 'Bearer correct-token2', 'Basic correct-token'])(
        'rejects %p with 401',
        header => {
            expect(() => guard.canActivate(contextWith(header))).toThrow(UnauthorizedException);
        },
    );

    it.each([undefined, '', '   '])('is disabled when STAGE_EXPORT_TOKEN is %p, even for an empty bearer', token => {
        if (token === undefined) delete process.env.STAGE_EXPORT_TOKEN;
        else process.env.STAGE_EXPORT_TOKEN = token;
        expect(() => guard.canActivate(contextWith('Bearer '))).toThrow(ServiceUnavailableException);
        expect(() => guard.canActivate(contextWith('Bearer anything'))).toThrow(ServiceUnavailableException);
    });
});
