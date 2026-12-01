import { MigrationInterface, QueryRunner } from 'typeorm';

export class UniqueStageVotes1795852800000 implements MigrationInterface {
    async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DELETE FROM stage_vote a USING stage_vote b WHERE a."userId" = b."userId" AND a."applicationId" = b."applicationId" AND a."stageVoteId" > b."stageVoteId"`);
        await queryRunner.query(`CREATE UNIQUE INDEX stage_vote_user_application_unique ON stage_vote ("userId", "applicationId")`);
    }

    async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP INDEX stage_vote_user_application_unique`);
    }
}
