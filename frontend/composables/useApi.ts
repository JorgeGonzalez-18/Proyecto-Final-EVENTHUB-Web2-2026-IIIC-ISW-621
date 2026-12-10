export const useApi = () => {
  const config = useRuntimeConfig();
  const baseURL = config.public.apiBase;

  const getToken = () => {
    if (import.meta.client) {
      return localStorage.getItem("accessToken") || useCookie<string | null>("accessToken").value;
    }
    return useCookie<string | null>("accessToken").value;
  };

  const request = async <T>(path: string, options: any = {}): Promise<T> => {
    const token = getToken();
    const headers: Record<string, string> = {
      ...(options.headers || {}),
    };

    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    return await $fetch<T>(`${baseURL}${path}`, {
      ...options,
      headers,
    });
  };

  return { baseURL, request };
};
