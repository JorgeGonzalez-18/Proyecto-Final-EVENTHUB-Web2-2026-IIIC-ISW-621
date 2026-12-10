export interface AuthUser {
  _id: string;
  name: string;
  email: string;
  role: "admin" | "organizer" | "attendee";
  avatar?: string | null;
  isEmailVerified?: boolean;
}

export const useAuth = () => {
  const { request } = useApi();
  const user = useState<AuthUser | null>("auth_user", () => null);
  const initialized = useState<boolean>("auth_initialized", () => false);

  const setTokens = (accessToken: string, refreshToken?: string) => {
    if (import.meta.client) {
      localStorage.setItem("accessToken", accessToken);
      if (refreshToken) {
        localStorage.setItem("refreshToken", refreshToken);
      }
    }
  };

  const clearSession = () => {
    user.value = null;
    if (import.meta.client) {
      localStorage.removeItem("accessToken");
      localStorage.removeItem("refreshToken");
    }
  };

  const fetchMe = async () => {
    if (import.meta.client && !localStorage.getItem("accessToken")) {
      initialized.value = true;
      user.value = null;
      return null;
    }

    try {
      const res = await request<{ user: AuthUser }>("/auth/me");
      user.value = res.user;
      return res.user;
    } catch {
      clearSession();
      return null;
    } finally {
      initialized.value = true;
    }
  };

  const login = async (email: string, password: string) => {
    const res = await request<{
      user: AuthUser;
      accessToken: string;
      refreshToken: string;
    }>("/auth/login", {
      method: "POST",
      body: { email, password },
    });

    setTokens(res.accessToken, res.refreshToken);
    user.value = res.user;
    initialized.value = true;
    return res.user;
  };

  const register = async (payload: {
    name: string;
    email: string;
    password: string;
    role: "attendee" | "organizer";
  }) => {
    return await request<{ user: AuthUser; message: string }>("/auth/register", {
      method: "POST",
      body: payload,
    });
  };

  const loginWithGoogle = async (idToken: string) => {
    const res = await request<{
      user: AuthUser;
      accessToken: string;
      refreshToken: string;
    }>("/auth/google", {
      method: "POST",
      body: { idToken },
    });

    setTokens(res.accessToken, res.refreshToken);
    user.value = res.user;
    initialized.value = true;
    return res.user;
  };

  const logout = async () => {
    try {
      const refreshToken = import.meta.client
        ? localStorage.getItem("refreshToken")
        : null;
      await request("/auth/logout", {
        method: "POST",
        body: refreshToken ? { refreshToken } : {},
      });
    } catch {
      // Si el token ya expiró, igual limpiamos la sesión local
    } finally {
      clearSession();
      await navigateTo("/auth/login");
    }
  };

  return {
    user,
    initialized,
    fetchMe,
    login,
    register,
    loginWithGoogle,
    logout,
    clearSession,
  };
};