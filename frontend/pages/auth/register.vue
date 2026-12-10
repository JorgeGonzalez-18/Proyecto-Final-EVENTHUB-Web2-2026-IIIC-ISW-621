<template>
  <div
    class="max-w-md mx-auto bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-sm"
  >
    <h1 class="text-2xl font-bold text-slate-900">Crear cuenta</h1>
    <p class="text-sm text-slate-500 mt-1">
      Únete a EventHub como asistente u organizador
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

    <form class="mt-6 space-y-4" @submit.prevent="handleRegister">
      <div>
        <label class="block text-sm font-medium text-slate-700 mb-1"
          >Nombre completo</label
        >
        <input
          v-model="form.name"
          type="text"
          required
          minlength="2"
          placeholder="Jorge González"
          class="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
        />
      </div>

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
        <label class="block text-sm font-medium text-slate-700 mb-1"
          >Contraseña</label
        >
        <input
          v-model="form.password"
          type="password"
          required
          minlength="6"
          placeholder="Mínimo 6 caracteres"
          class="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
        />
      </div>

      <div>
        <label class="block text-sm font-medium text-slate-700 mb-1"
          >Tipo de cuenta</label
        >
        <select
          v-model="form.role"
          class="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
        >
          <option value="attendee">
            Asistente (Descubrir y reservar eventos)
          </option>
          <option value="organizer">
            Organizador (Crear y administrar eventos)
          </option>
        </select>
      </div>

      <button
        type="submit"
        :disabled="loading"
        class="w-full py-2.5 rounded-lg bg-indigo-600 text-white font-medium text-sm hover:bg-indigo-700 disabled:opacity-50"
      >
        {{ loading ? "Registrando..." : "Crear cuenta" }}
      </button>
    </form>

    <p class="mt-6 text-center text-sm text-slate-600">
      ¿Ya tienes cuenta?
      <NuxtLink
        to="/auth/login"
        class="text-indigo-600 font-medium hover:underline"
      >
        Inicia sesión
      </NuxtLink>
    </p>
  </div>
</template>

<script setup lang="ts">
const { register } = useAuth();

const form = reactive({
  name: "",
  email: "",
  password: "",
  role: "attendee" as "attendee" | "organizer",
});

const loading = ref(false);
const errorMsg = ref("");
const successMsg = ref("");

const handleRegister = async () => {
  errorMsg.value = "";
  successMsg.value = "";
  loading.value = true;

  try {
    const res = await register(form);
    successMsg.value = res.message;
    form.password = "";
  } catch (err: any) {
    errorMsg.value =
      err?.data?.details?.join(", ") ||
      err?.data?.error ||
      "Error al registrar usuario";
  } finally {
    loading.value = false;
  }
};
</script>
