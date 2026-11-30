import { UserDto, UpdateProfileInput } from '@fokuslah/schemas';

export interface IUsersApi {
  getProfile(): Promise<UserDto>;
  updateProfile(body: UpdateProfileInput): Promise<UserDto>;
}
