import { Column, Entity, Index, PrimaryGeneratedColumn } from "typeorm";

@Entity()
@Index('stage_vote_user_application_unique', ['userId', 'applicationId'], { unique: true })
export class StageVote
{
    @PrimaryGeneratedColumn()
    stageVoteId: string;

    @Column()
    applicationId: string;

    @Column()
    userId: string;
}
