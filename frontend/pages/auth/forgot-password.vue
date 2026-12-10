<template>
  <div
    class="max-w-md mx-auto bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-sm"
  >
    <h1 class="text-2xl font-bold text-slate-900">Recuperar contraseña</h1>
    <p class="text-sm text-slate-500 mt-1">
      Ingresa tu correo y te enviaremos un enlace de un solo uso para
      restablecerla.
    </p>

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

    <form class="mt-6 space-y-4" @submit.prevent="handleForgot">
      <div>
        <label class="block text-sm font-medium text-slate-700 mb-1"
          >Correo electrónico</label
        >
        <input
          v-model="email"
          type="email"
          required
          placeholder="correo@ejemplo.com"
          class="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
        />
      </div>

      <button
        type="submit"
        :disabled="loading"
        class="w-full py-2.5 rounded-lg bg-indigo-600 text-white font-medium text-sm hover:bg-indigo-700 disabled:opacity-50"
      >
        {{ loading ? "Enviando..." : "Enviar enlace de recuperación" }}
      </button>
    </form>
  </div>
</template>

<script setup lang="ts">
const { request } = useApi();

const email = ref("");
const loading = ref(false);
const errorMsg = ref("");
const successMsg = ref("");

const handleForgot = async () => {
  errorMsg.value = "";
  successMsg.value = "";
  loading.value = true;
  try {
    const res = await request<{ message: string }>("/auth/forgot-password", {
      method: "POST",
      body: { email: email.value },
    });
    successMsg.value = res.message;
  } catch (err: any) {
    errorMsg.value = err?.data?.error || "Error al procesar la solicitud";
  } finally {
    loading.value = false;
  }
};
</script>
