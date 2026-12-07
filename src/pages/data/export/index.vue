<template>
  <v-container fluid>
    <DataExportComponent :header-icon="mdiDatabase" :header-title="$t('pageDatasetsTitle')" />
  </v-container>
</template>

<route lang="yaml">
name: export
</route>

<script setup lang="ts">
  import { mdiDatabase } from '@mdi/js'
</script>
