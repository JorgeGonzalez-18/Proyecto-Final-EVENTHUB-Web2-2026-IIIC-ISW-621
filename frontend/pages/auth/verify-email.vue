<template>
  <div
    class="max-w-md mx-auto bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-sm text-center"
  >
    <h1 class="text-xl font-bold text-slate-900">Verificación de correo</h1>

    <p v-if="loading" class="mt-4 text-sm text-slate-500">
      Verificando tu cuenta...
    </p>

    <div
      v-else-if="successMsg"
      class="mt-4 bg-emerald-50 border border-emerald-200 text-emerald-700 rounded-lg p-4 text-sm"
    >
      {{ successMsg }}
    </div>

    <div
      v-else
      class="mt-4 bg-red-50 border border-red-200 text-red-700 rounded-lg p-4 text-sm"
    >
      {{ errorMsg }}
    </div>

    <NuxtLink
      to="/auth/login"
      class="inline-block mt-6 px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-700"
    >
      Ir a iniciar sesión
    </NuxtLink>
  </div>
</template>

<script setup lang="ts">
const route = useRoute();
const { request } = useApi();

const loading = ref(true);
const successMsg = ref("");
const errorMsg = ref("");

onMounted(async () => {
  const token = route.query.token as string;
  if (!token) {
    errorMsg.value = "Token de verificación no proporcionado";
    loading.value = false;
    return;
  }

  try {
    const res = await request<{ message: string }>(
      `/auth/verify-email/${token}`,
    );
    successMsg.value = res.message;
  } catch (err: any) {
    errorMsg.value = err?.data?.error || "El enlace es inválido o ha expirado";
  } finally {
    loading.value = false;
  }
});
</script>
