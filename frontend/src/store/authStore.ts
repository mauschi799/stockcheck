import { create } from 'zustand';
import { User, Role } from '../types';

interface AuthState {
  user: User | null;
  token: string | null;
  permissions: string[];
  isAuthenticated: boolean;
  setAuth: (user: User, token: string, permissions: string[]) => void;
  clearAuth: () => void;
  hasPermission: (permission: string) => boolean;
  hasRole: (...roles: Role[]) => boolean;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: (() => {
    try {
      const stored = localStorage.getItem('stockcheck_user');
      return stored ? JSON.parse(stored) : null;
    } catch { return null; }
  })(),
  token: localStorage.getItem('stockcheck_token'),
  permissions: (() => {
    try {
      const stored = localStorage.getItem('stockcheck_permissions');
      return stored ? JSON.parse(stored) : [];
    } catch { return []; }
  })(),
  isAuthenticated: !!localStorage.getItem('stockcheck_token'),

  setAuth: (user, token, permissions) => {
    localStorage.setItem('stockcheck_token', token);
    localStorage.setItem('stockcheck_user', JSON.stringify(user));
    localStorage.setItem('stockcheck_permissions', JSON.stringify(permissions));
    set({ user, token, permissions, isAuthenticated: true });
  },

  clearAuth: () => {
    localStorage.removeItem('stockcheck_token');
    localStorage.removeItem('stockcheck_user');
    localStorage.removeItem('stockcheck_permissions');
    set({ user: null, token: null, permissions: [], isAuthenticated: false });
  },

  hasPermission: (permission) => get().permissions.includes(permission),
  hasRole: (...roles) => !!get().user && roles.includes(get().user!.role),
}));
