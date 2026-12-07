import {
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import * as adminApi from '@client/src/api/admin';
import type {
  AdminLoginRequest,
  AdminUpdateAccountRequest,
} from '@shared/api.interface';

export const useAdminStatus = () =>
  useQuery({
    queryKey: ['admin', 'status'],
    queryFn: () => adminApi.getAdminStatus(),
    staleTime: 0,
    retry: false,
  });

export const useAdminLogin = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: AdminLoginRequest) => adminApi.adminLogin(body),
    retry: false,
    onSuccess: (data) => {
      adminApi.setToken(data.token);
      queryClient.setQueryData(['admin', 'status'], {
        isLoggedIn: true,
        username: data.username,
        authMethod: 'password',
      });
    },
  });
};

export const useAdminLogout = () => {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  return useMutation({
    mutationFn: () => adminApi.adminLogout(),
    retry: false,
    onSettled: () => {
      adminApi.removeToken();
      queryClient.clear();
      navigate('/admin/login', { replace: true });
    },
  });
};

export const useAdminUpdateAccount = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: AdminUpdateAccountRequest) =>
      adminApi.adminUpdateAccount(body),
    retry: false,
    onSuccess: async ({ username }) => {
      await queryClient.cancelQueries({ queryKey: ['admin', 'status'] });
      queryClient.setQueryData(['admin', 'status'], {
        isLoggedIn: true,
        username,
        authMethod: 'password',
      });
    },
  });
};
