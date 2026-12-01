import { VotingService } from './voting.service';

describe('stage voting desired state', () => {
    const setup = () => {
        const query = { insert: jest.fn().mockReturnThis(), values: jest.fn().mockReturnThis(), orIgnore: jest.fn().mockReturnThis(), execute: jest.fn().mockResolvedValue({}) };
        const votes = { createQueryBuilder: jest.fn().mockReturnValue(query), delete: jest.fn().mockResolvedValue({}) };
        const ticket = { existsBy: jest.fn().mockResolvedValue(true) };
        const items = { existsBy: jest.fn().mockResolvedValue(true) };
        const containers = { findOneBy: jest.fn().mockResolvedValue({ scheduleContainerId: 'stage' }) };
        const service = new VotingService(null, null, votes as never, null, ticket as never, items as never, containers as never);
        return { service, query, votes, ticket, items };
    };

    it('sets a vote with conflict-safe insertion', async () => {
        const { service, query } = setup();
        await service.setStageVote('app', 'user', true);
        await service.setStageVote('app', 'user', true);
        expect(query.values).toHaveBeenCalledWith({ applicationId: 'app', userId: 'user' });
        expect(query.orIgnore).toHaveBeenCalledTimes(2);
    });

    it('removes a vote without toggling', async () => {
        const { service, votes } = setup();
        await service.setStageVote('app', 'user', false);
        await service.setStageVote('app', 'user', false);
        expect(votes.delete).toHaveBeenCalledTimes(2);
        expect(votes.delete).toHaveBeenCalledWith({ applicationId: 'app', userId: 'user' });
    });

    it('requires a confirmed ticket and scheduled application', async () => {
        const { service, ticket, items, query } = setup();
        ticket.existsBy.mockResolvedValueOnce(false);
        await expect(service.setStageVote('app', 'user', true)).rejects.toThrow('Ticket required');
        items.existsBy.mockResolvedValueOnce(false);
        await expect(service.setStageVote('app', 'user', true)).rejects.toThrow('Application is not on the stage schedule');
        expect(query.execute).not.toHaveBeenCalled();
    });
});
