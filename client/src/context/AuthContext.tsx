import { createContext, useCallback, useContext, useEffect, useMemo } from 'react';
import type { ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AUTH_EXPIRED_EVENT, ApiError, createAuthRepository } from '../repositories';
import type { AuthUser, LoginInput, RegisterInput } from '../repositories';

const AUTH_QUERY_KEY = ['auth', 'current-user'] as const;

interface AuthContextValue {
  user: AuthUser | null;
  isLoading: boolean;
  isSubmitting: boolean;
  error: Error | null;
  tryDemo(): Promise<void>;
  login(input: LoginInput): Promise<void>;
  register(input: RegisterInput): Promise<void>;
  logout(): Promise<void>;
  retry(): Promise<unknown>;
}

type AuthCommand =
  | { kind: 'login'; input: LoginInput }
  | { kind: 'register'; input: RegisterInput }
  | { kind: 'demo' }
  | { kind: 'logout' };

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const authQuery = useQuery({
    queryKey: AUTH_QUERY_KEY,
    queryFn: () => createAuthRepository().currentUser(),
    retry: false,
    staleTime: 60_000,
  });
  const authMutation = useMutation({
    mutationFn: async (command: AuthCommand) => {
      const repository = createAuthRepository();
      switch (command.kind) {
        case 'login':
          return repository.login(command.input);
        case 'register':
          return repository.register(command.input);
        case 'demo':
          return repository.tryDemo();
        case 'logout':
          await repository.logout();
          return null;
      }
    },
    onSuccess: async (user) => {
      await queryClient.cancelQueries({ queryKey: AUTH_QUERY_KEY });
      queryClient.setQueryData(AUTH_QUERY_KEY, user);
      if (!user) queryClient.removeQueries({ queryKey: ['app-data'] });
    },
  });
  const { mutateAsync } = authMutation;

  useEffect(() => {
    const onExpired = () => {
      queryClient.setQueryData(AUTH_QUERY_KEY, null);
      queryClient.removeQueries({ queryKey: ['app-data'] });
    };
    window.addEventListener(AUTH_EXPIRED_EVENT, onExpired);
    return () => window.removeEventListener(AUTH_EXPIRED_EVENT, onExpired);
  }, [queryClient]);

  const login = useCallback(
    async (input: LoginInput) => {
      await mutateAsync({ kind: 'login', input });
    },
    [mutateAsync],
  );
  const tryDemo = useCallback(async () => {
    await mutateAsync({ kind: 'demo' });
  }, [mutateAsync]);
  const register = useCallback(
    async (input: RegisterInput) => {
      await mutateAsync({ kind: 'register', input });
    },
    [mutateAsync],
  );
  const logout = useCallback(async () => {
    try {
      await mutateAsync({ kind: 'logout' });
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        queryClient.setQueryData(AUTH_QUERY_KEY, null);
        queryClient.removeQueries({ queryKey: ['app-data'] });
        return;
      }
      throw error;
    }
  }, [mutateAsync, queryClient]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user: authQuery.data ?? null,
      isLoading: authQuery.isPending,
      isSubmitting: authMutation.isPending,
      error: authQuery.error,
      tryDemo,
      login,
      register,
      logout,
      retry: authQuery.refetch,
    }),
    [
      authQuery.data,
      authQuery.isPending,
      authMutation.isPending,
      authQuery.error,
      authQuery.refetch,
      tryDemo,
      login,
      register,
      logout,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside AuthProvider');
  return value;
}
