<template>
  <v-container fluid>
    <p v-html="$t('pageMapsText')" />

    <MapTable :get-data="getData" />
  </v-container>
</template>

<route lang="yaml">
name: maps
</route>

<script setup lang="ts">
  import MapTable from '@/components/tables/MapTable.vue'
  import { apiPostMapsTable } from '@/plugins/api/genotype'
  import { useHelpRegistration } from '@/plugins/composables/useHelp'
  import type { PaginatedRequest } from '@/plugins/types/germinate'

  useHelpRegistration({
    label: 'Genotypic maps',
    url: '/user/genotypes/#maps',
  })

  function getData (data: PaginatedRequest) {
    return apiPostMapsTable(data)
  }
</script>
