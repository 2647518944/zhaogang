import { apiClient } from './http';

export interface SiteUser {
  username: string;
}

export interface AuthCredentials {
  username: string;
  password: string;
}

export const getSiteUser = (): Promise<SiteUser | null> =>
  apiClient
    .get<{ user: SiteUser | null }>('/api/auth/me')
    .then((r) => r.data.data.user);

export const loginSiteUser = (
  credentials: AuthCredentials,
): Promise<SiteUser> =>
  apiClient
    .post<SiteUser>('/api/auth/login', credentials)
    .then((r) => r.data.data);

export const registerSiteUser = (
  credentials: AuthCredentials,
): Promise<SiteUser> =>
  apiClient
    .post<SiteUser>('/api/auth/register', credentials)
    .then((r) => r.data.data);

export const logoutSiteUser = (): Promise<void> =>
  apiClient.post('/api/auth/logout').then(() => undefined);
