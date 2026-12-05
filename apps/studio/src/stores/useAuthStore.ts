import { create } from 'zustand';
import type { 
  AuthUserDto, 
  AuthWorkspaceDto, 
  AuthResponseDto,
  LoginDto, 
  RegisterDto,
  UserProfileResponseDto 
} from '@/api/model';
import {
  getAccessToken,
  getRefreshToken,
  setAuthTokens,
  clearAuthTokens,
  getActiveWorkspaceId,
  setActiveWorkspaceId,
  clearActiveWorkspaceId,
} from '@/api/custom-instance';
import {
  platformAuthControllerGetMe0,
  platformAuthControllerLogin0,
  platformAuthControllerRegister0,
  platformAuthControllerLogout0,
} from '@/api/generated/platform-iam/platform-iam';
import { setActiveStorageMode } from '@/services/storage';

/**
 * Extracts a user-facing error message from RFC 7807 Problem Details or Axios error envelopes.
 */
export function extractAuthErrorMessage(error: unknown, fallback = 'Authentication failed'): string {
  if (typeof error === 'string') return error;
  if (error && typeof error === 'object') {
    const axiosErr = error as { 
      response?: { 
        data?: { 
          message?: string | string[]; 
          detail?: string; 
          title?: string; 
          errors?: Array<{ field?: string; message?: string }>;
        }; 
        status?: number; 
      }; 
      message?: string; 
    };

    const data = axiosErr.response?.data;
    if (data) {
      if (Array.isArray(data.message) && data.message.length > 0) {
        return data.message.join('; ');
      }
      if (typeof data.detail === 'string' && data.detail.trim()) {
        return data.detail;
      }
      if (typeof data.message === 'string' && data.message.trim()) {
        return data.message;
      }
      if (Array.isArray(data.errors) && data.errors.length > 0) {
        return data.errors.map((e) => e.message || e.field || 'Invalid field').join('; ');
      }
      if (typeof data.title === 'string' && data.title.trim()) {
        return data.title;
      }
    }
    const status = axiosErr.response?.status;
    if (status === 401) {
      return 'Invalid email or password';
    }
    if (status === 409) {
      return 'User with this email already exists';
    }
    if (status === 429) {
      return 'Too many login attempts. Please try again later.';
    }
    if (axiosErr.message) {
      return axiosErr.message;
    }
  }
  return fallback;
}

export interface AuthState {
  user: AuthUserDto | null;
  workspaces: AuthWorkspaceDto[];
  activeWorkspaceId: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  isInitialized: boolean;
  error: string | null;

  // Computed helper
  getActiveWorkspace: () => AuthWorkspaceDto | null;

  // Lifecycle & actions
  initializeAuth: () => Promise<void>;
  login: (credentials: LoginDto) => Promise<AuthResponseDto>;
  register: (payload: RegisterDto) => Promise<AuthResponseDto>;
  logout: () => Promise<void>;
  switchWorkspace: (workspaceId: string) => void;
  clearError: () => void;
  setUser: (user: AuthUserDto | null) => void;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  workspaces: [],
  activeWorkspaceId: typeof window !== 'undefined' ? getActiveWorkspaceId() : null,
  isAuthenticated: false,
  isLoading: false,
  isInitialized: false,
  error: null,

  getActiveWorkspace: () => {
    const { workspaces, activeWorkspaceId } = get();
    if (!activeWorkspaceId || workspaces.length === 0) return null;
    return workspaces.find((w) => w.id === activeWorkspaceId) || workspaces[0] || null;
  },

  initializeAuth: async () => {
    const token = getAccessToken();
    // Fast path: if no token exists, immediately mark as initialized guest mode (0ms)
    if (!token) {
      set({
        user: null,
        workspaces: [],
        activeWorkspaceId: null,
        isAuthenticated: false,
        isLoading: false,
        isInitialized: true,
        error: null,
      });
      return;
    }

    set({ isLoading: true, error: null });
    try {
      const profile: UserProfileResponseDto = await platformAuthControllerGetMe0();
      const workspaces = profile.workspaces || [];
      let activeWsId = profile.activeWorkspaceId || getActiveWorkspaceId();

      // If active workspace is not in user's memberships, fallback to first workspace
      if (!activeWsId || !workspaces.some((w) => w.id === activeWsId)) {
        activeWsId = workspaces[0]?.id || null;
      }

      if (activeWsId) {
        setActiveWorkspaceId(activeWsId);
      }

      set({
        user: profile.user,
        workspaces,
        activeWorkspaceId: activeWsId,
        isAuthenticated: true,
        isLoading: false,
        isInitialized: true,
        error: null,
      });
      setActiveStorageMode('cloud');
    } catch (err: any) {
      const status = err?.response?.status;
      if (status === 401 || status === 403) {
        clearAuthTokens();
        clearActiveWorkspaceId();
        set({
          user: null,
          workspaces: [],
          activeWorkspaceId: null,
          isAuthenticated: false,
          isLoading: false,
          isInitialized: true,
          error: null,
        });
        setActiveStorageMode('indexeddb');
      } else {
        // Offline or server connection failure: maintain initialized state without clearing credentials
        set({
          isLoading: false,
          isInitialized: true,
          error: extractAuthErrorMessage(err, 'Failed to hydrate authenticated session'),
        });
      }
    }
  },

  login: async (credentials: LoginDto) => {
    set({ isLoading: true, error: null });
    try {
      const res: AuthResponseDto = await platformAuthControllerLogin0(credentials);
      
      // Store JWT token pair
      setAuthTokens({
        accessToken: res.tokens.accessToken,
        refreshToken: res.tokens.refreshToken,
      });

      // Bind active workspace
      const activeWsId = res.workspace?.id || null;
      if (activeWsId) {
        setActiveWorkspaceId(activeWsId);
      }

      set({
        user: res.user,
        workspaces: res.workspace ? [res.workspace] : [],
        activeWorkspaceId: activeWsId,
        isAuthenticated: true,
        isLoading: false,
        isInitialized: true,
        error: null,
      });
      setActiveStorageMode('cloud');

      // Hydrate all workspaces in background if user has multiple
      platformAuthControllerGetMe0()
        .then((profile) => {
          const allWorkspaces = profile.workspaces || [];
          set({
            user: profile.user,
            workspaces: allWorkspaces,
            activeWorkspaceId: activeWsId || profile.activeWorkspaceId || allWorkspaces[0]?.id || null,
          });
        })
        .catch(() => {
          // Non-critical background sync
        });

      return res;
    } catch (err: any) {
      const errMsg = extractAuthErrorMessage(err, 'Login failed');
      set({ isLoading: false, error: errMsg });
      throw err;
    }
  },

  register: async (payload: RegisterDto) => {
    set({ isLoading: true, error: null });
    try {
      const res: AuthResponseDto = await platformAuthControllerRegister0(payload);
      
      setAuthTokens({
        accessToken: res.tokens.accessToken,
        refreshToken: res.tokens.refreshToken,
      });

      const activeWsId = res.workspace?.id || null;
      if (activeWsId) {
        setActiveWorkspaceId(activeWsId);
      }

      set({
        user: res.user,
        workspaces: res.workspace ? [res.workspace] : [],
        activeWorkspaceId: activeWsId,
        isAuthenticated: true,
        isLoading: false,
        isInitialized: true,
        error: null,
      });
      setActiveStorageMode('cloud');

      return res;
    } catch (err: any) {
      const errMsg = extractAuthErrorMessage(err, 'Registration failed');
      set({ isLoading: false, error: errMsg });
      throw err;
    }
  },

  logout: async () => {
    set({ isLoading: true });
    const refreshToken = getRefreshToken();
    if (refreshToken) {
      try {
        await platformAuthControllerLogout0({ refreshToken });
      } catch {
        // Fallback gracefully on network / token revocation errors
      }
    }

    clearAuthTokens();
    clearActiveWorkspaceId();

    set({
      user: null,
      workspaces: [],
      activeWorkspaceId: null,
      isAuthenticated: false,
      isLoading: false,
      isInitialized: true,
      error: null,
    });
    setActiveStorageMode('indexeddb');
  },

  switchWorkspace: (workspaceId: string) => {
    const { workspaces } = get();
    const target = workspaces.find((w) => w.id === workspaceId);
    if (target) {
      setActiveWorkspaceId(workspaceId);
      set({ activeWorkspaceId: workspaceId });
    }
  },

  clearError: () => set({ error: null }),

  setUser: (user: AuthUserDto | null) => set({ user, isAuthenticated: Boolean(user) }),
}));

if (typeof window !== 'undefined') {
  (window as any).__AUTH_STORE__ = useAuthStore;
}
