import { defineStore } from 'pinia';

export type UserRole = 'Admin' | 'Supervisor' | 'Member';

export interface User {
  userId: number;
  email: string;
  role: UserRole;
}

export const useAuthStore = defineStore('auth', {
  state: () => ({
    token: localStorage.getItem('access_token') as string | null,
    user: null as User | null,
  }),

  getters: {
    isAuthenticated: (state) => !!state.token,
  },

  actions: {
    setSession(token: string, user: User) {
      this.token = token;
      this.user = user;

      localStorage.setItem('access_token', token);
    },

    setUser(user: User) {
      this.user = user;
    },

    logout() {
      this.token = null;
      this.user = null;

      localStorage.removeItem('access_token');
    },
  },
});
