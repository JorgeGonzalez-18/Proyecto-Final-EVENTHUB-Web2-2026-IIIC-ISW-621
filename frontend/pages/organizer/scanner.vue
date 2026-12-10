<template>
  <div
    class="max-w-lg mx-auto bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-sm space-y-6"
  >
    <div>
      <h1 class="text-2xl font-bold text-slate-900">
        Validación de Entradas QR
      </h1>
      <p class="text-sm text-slate-500 mt-1">
        Escanea o pega el código de la entrada digital para verificar su
        autenticidad y marcar el ingreso.
      </p>
    </div>

    <form class="space-y-4" @submit.prevent="validateCode">
      <div>
        <label class="block text-sm font-medium text-slate-700 mb-1"
          >Código de entrada</label
        >
        <input
          v-model="code"
          type="text"
          required
          placeholder="EH.xxxxxxxx..."
          class="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:border-indigo-500 focus:outline-none"
        />
      </div>

      <button
        type="submit"
        :disabled="loading"
        class="w-full py-2.5 rounded-lg bg-indigo-600 text-white font-medium text-sm hover:bg-indigo-700 disabled:opacity-50"
      >
        {{ loading ? "Validando..." : "Validar entrada" }}
      </button>
    </form>

    <div
      v-if="result"
      class="bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl p-4 space-y-1 text-sm"
    >
      <p class="font-bold">✅ {{ result.message }}</p>
      <p><strong>Evento:</strong> {{ result.ticket.event?.title }}</p>
      <p>
        <strong>Asistente:</strong> {{ result.ticket.user?.name }} ({{
          result.ticket.user?.email
        }})
      </p>
    </div>

    <div
      v-if="errorMsg"
      class="bg-red-50 border border-red-200 text-red-700 rounded-xl p-4 text-sm font-medium"
    >
      ❌ {{ errorMsg }}
    </div>
  </div>
</template>

<script setup lang="ts">
const { request } = useApi();

const code = ref("");
const loading = ref(false);
const result = ref<any>(null);
const errorMsg = ref("");

const validateCode = async () => {
  loading.value = true;
  result.value = null;
  errorMsg.value = "";
  try {
    result.value = await request("/tickets/validate", {
      method: "POST",
      body: { code: code.value.trim() },
    });
    code.value = "";
  } catch (err: any) {
    errorMsg.value = err?.data?.error || "No se pudo validar la entrada.";
  } finally {
    loading.value = false;
  }
};
</script>
