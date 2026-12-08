<script setup lang="ts">
import { onMounted, ref } from 'vue';

const isDark = ref(false);

onMounted(() => {
  isDark.value = document.documentElement.dataset.theme === 'dark';
});

function toggleTheme() {
  isDark.value = !isDark.value;
  const theme = isDark.value ? 'dark' : 'light';
  document.documentElement.dataset.theme = theme;
  try {
    localStorage.setItem('paneron-theme', theme);
  } catch (e) {}
}
</script>

<template>
  <button
    type="button"
    class="theme-toggle top-bar-item"
    :aria-label="isDark ? 'Switch to light theme' : 'Switch to dark theme'"
    @click="toggleTheme"
  >
    {{ isDark ? 'Light' : 'Dark' }}
  </button>
</template>
