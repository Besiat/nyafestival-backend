import { CanActivate, ExecutionContext, Injectable, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { createHash, timingSafeEqual } from 'crypto';

const digest = (value: string) => createHash('sha256').update(value).digest();

/**
 * Lets a request through when it carries `Authorization: Bearer <STAGE_EXPORT_TOKEN>`.
 * When STAGE_EXPORT_TOKEN is not set, the endpoints it protects are disabled.
 */
@Injectable()
export class StageExportGuard implements CanActivate {
    canActivate(context: ExecutionContext): boolean {
        const expected = process.env.STAGE_EXPORT_TOKEN?.trim();
        if (!expected) {
            throw new ServiceUnavailableException('Stage export is disabled on this server');
        }

        const header = context.switchToHttp().getRequest().headers?.authorization;
        const token = typeof header === 'string' ? /^Bearer\s+(\S+)\s*$/i.exec(header)?.[1] : undefined;
        if (!token || !timingSafeEqual(digest(token), digest(expected))) {
            throw new UnauthorizedException();
        }

        return true;
    }
}
