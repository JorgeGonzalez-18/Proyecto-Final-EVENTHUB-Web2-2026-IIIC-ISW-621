<template>
  <div
    class="max-w-md mx-auto bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-sm"
  >
    <h1 class="text-2xl font-bold text-slate-900">Restablecer contraseña</h1>
    <p class="text-sm text-slate-500 mt-1">Ingresa tu nueva contraseña</p>

    <div
      v-if="errorMsg"
      class="mt-4 bg-red-50 border border-red-200 text-red-700 rounded-lg p-3 text-sm"
    >
      {{ errorMsg }}
    </div>
    <div
      v-if="successMsg"
      class="mt-4 bg-emerald-50 border border-emerald-200 text-emerald-700 rounded-lg p-3 text-sm"
    >
      {{ successMsg }}
    </div>

    <form
      v-if="!successMsg"
      class="mt-6 space-y-4"
      @submit.prevent="handleReset"
    >
      <div>
        <label class="block text-sm font-medium text-slate-700 mb-1"
          >Nueva contraseña</label
        >
        <input
          v-model="password"
          type="password"
          required
          minlength="6"
          placeholder="Mínimo 6 caracteres"
          class="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
        />
      </div>

      <button
        type="submit"
        :disabled="loading"
        class="w-full py-2.5 rounded-lg bg-indigo-600 text-white font-medium text-sm hover:bg-indigo-700 disabled:opacity-50"
      >
        {{ loading ? "Actualizando..." : "Guardar nueva contraseña" }}
      </button>
    </form>

    <NuxtLink
      v-if="successMsg"
      to="/auth/login"
      class="inline-block mt-4 w-full text-center py-2.5 rounded-lg bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-700"
    >
      Ir a iniciar sesión
    </NuxtLink>
  </div>
</template>

<script setup lang="ts">
const route = useRoute();
const { request } = useApi();

const password = ref("");
const loading = ref(false);
const errorMsg = ref("");
const successMsg = ref("");

const handleReset = async () => {
  const token = route.query.token as string;
  if (!token) {
    errorMsg.value = "Token de restablecimiento no encontrado en el enlace";
    return;
  }

  errorMsg.value = "";
  loading.value = true;
  try {
    const res = await request<{ message: string }>(
      `/auth/reset-password/${token}`,
      {
        method: "POST",
        body: { password: password.value },
      },
    );
    successMsg.value = res.message;
  } catch (err: any) {
    errorMsg.value = err?.data?.error || "El enlace es inválido o ha expirado";
  } finally {
    loading.value = false;
  }
};
</script>
