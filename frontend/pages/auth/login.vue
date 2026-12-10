<template>
  <div
    class="max-w-md mx-auto bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-sm"
  >
    <h1 class="text-2xl font-bold text-slate-900">Iniciar sesión</h1>
    <p class="text-sm text-slate-500 mt-1">Accede a tu cuenta de EventHub</p>

    <div
      v-if="errorMsg"
      class="mt-4 bg-red-50 border border-red-200 text-red-700 rounded-lg p-3 text-sm"
    >
      {{ errorMsg }}
    </div>

    <form class="mt-6 space-y-4" @submit.prevent="handleLogin">
      <div>
        <label class="block text-sm font-medium text-slate-700 mb-1"
          >Correo electrónico</label
        >
        <input
          v-model="form.email"
          type="email"
          required
          placeholder="correo@ejemplo.com"
          class="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
        />
      </div>

      <div>
        <div class="flex items-center justify-between mb-1">
          <label class="block text-sm font-medium text-slate-700"
            >Contraseña</label
          >
          <NuxtLink
            to="/auth/forgot-password"
            class="text-xs text-indigo-600 hover:underline"
          >
            ¿Olvidaste tu contraseña?
          </NuxtLink>
        </div>
        <input
          v-model="form.password"
          type="password"
          required
          placeholder="••••••••"
          class="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
        />
      </div>

      <button
        type="submit"
        :disabled="loading"
        class="w-full py-2.5 rounded-lg bg-indigo-600 text-white font-medium text-sm hover:bg-indigo-700 disabled:opacity-50"
      >
        {{ loading ? "Ingresando..." : "Iniciar sesión" }}
      </button>
    </form>

    <!-- Google OAuth 2.0 -->
    <div v-if="hasGoogle" class="mt-6">
      <div class="relative flex py-2 items-center">
        <div class="flex-grow border-t border-slate-200"></div>
        <span class="flex-shrink mx-3 text-xs text-slate-400 uppercase"
          >o continúa con</span
        >
        <div class="flex-grow border-t border-slate-200"></div>
      </div>
      <div ref="googleBtnRef" class="mt-3 flex justify-center"></div>
    </div>

    <p class="mt-6 text-center text-sm text-slate-600">
      ¿No tienes cuenta?
      <NuxtLink
        to="/auth/register"
        class="text-indigo-600 font-medium hover:underline"
      >
        Regístrate aquí
      </NuxtLink>
    </p>
  </div>
</template>

<script setup lang="ts">
const config = useRuntimeConfig();
const { login, loginWithGoogle } = useAuth();

const form = reactive({ email: "", password: "" });
const loading = ref(false);
const errorMsg = ref("");
const googleBtnRef = ref<HTMLElement | null>(null);
const hasGoogle = computed(() => Boolean(config.public.googleClientId));

const redirectByRole = async (role: string) => {
  if (role === "admin") return await navigateTo("/admin");
  if (role === "organizer") return await navigateTo("/organizer/dashboard");
  return await navigateTo("/");
};

const handleLogin = async () => {
  errorMsg.value = "";
  loading.value = true;
  try {
    const loggedUser = await login(form.email, form.password);
    await redirectByRole(loggedUser.role);
  } catch (err: any) {
    errorMsg.value = err?.data?.error || "Error al iniciar sesión";
  } finally {
    loading.value = false;
  }
};

onMounted(() => {
  if (!hasGoogle.value) return;

  const initGoogle = () => {
    const g = (window as any).google;
    if (!g?.accounts?.id || !googleBtnRef.value) return false;

    g.accounts.id.initialize({
      client_id: config.public.googleClientId,
      callback: async (response: { credential: string }) => {
        errorMsg.value = "";
        try {
          const loggedUser = await loginWithGoogle(response.credential);
          await redirectByRole(loggedUser.role);
        } catch (err: any) {
          errorMsg.value =
            err?.data?.error || "Error al iniciar sesión con Google";
        }
      },
    });

    g.accounts.id.renderButton(googleBtnRef.value, {
      theme: "outline",
      size: "large",
      width: 320,
    });
    return true;
  };

  if (!initGoogle()) {
    const timer = setInterval(() => {
      if (initGoogle()) clearInterval(timer);
    }, 300);
    setTimeout(() => clearInterval(timer), 5000);
  }
});
</script>
