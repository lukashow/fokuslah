import { TeamDto } from '@fokuslah/schemas';

export interface ITeamsApi {
  listTeams(): Promise<TeamDto[]>;
  getTeam(id: string): Promise<TeamDto>;
}
