import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  getSiteUser,
  loginSiteUser,
  logoutSiteUser,
  registerSiteUser,
  type AuthCredentials,
} from '@client/src/api/site-auth';

export const SITE_AUTH_QUERY_KEY = ['site-auth', 'me'] as const;

export type SiteAuthMode = 'login' | 'register';

export function useSiteAuth() {
  const queryClient = useQueryClient();
  const { data: user = null, isLoading } = useQuery({
    queryKey: SITE_AUTH_QUERY_KEY,
    queryFn: getSiteUser,
    staleTime: 60 * 1000,
    retry: false,
  });

  const authenticate = useMutation({
    mutationFn: ({
      mode,
      ...credentials
    }: AuthCredentials & { mode: SiteAuthMode }) =>
      mode === 'register'
        ? registerSiteUser(credentials)
        : loginSiteUser(credentials),
    onSuccess: (loggedInUser) => {
      queryClient.setQueryData(SITE_AUTH_QUERY_KEY, loggedInUser);
    },
  });

  const logout = useMutation({
    mutationFn: logoutSiteUser,
    onSuccess: () => {
      queryClient.setQueryData(SITE_AUTH_QUERY_KEY, null);
    },
  });

  return { user, isLoading, authenticate, logout };
}
