import { ProjectDto, CreateProjectInput } from '@fokuslah/schemas';

export interface IProjectsApi {
  listProjects(): Promise<ProjectDto[]>;
  createProject(body: CreateProjectInput): Promise<ProjectDto>;
  getProject(id: string): Promise<ProjectDto>;
  deleteProject(id: string): Promise<void>;
}
