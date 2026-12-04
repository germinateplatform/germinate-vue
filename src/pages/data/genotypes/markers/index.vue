<template>
  <v-container fluid>
    <p v-html="$t('pageMarkersText')" />

    <MarkerTable :get-data="getData" :get-ids="getIds" />
  </v-container>
</template>

<route lang="yaml">
name: markers
</route>

<script setup lang="ts">
  import MarkerTable from '@/components/tables/MarkerTable.vue'
  import { apiPostMarkerTable, apiPostMarkerTableIds } from '@/plugins/api/genotype'
  import { useHelpRegistration } from '@/plugins/composables/useHelp'
  import type { PaginatedRequest } from '@/plugins/types/germinate'

  useHelpRegistration({
    label: 'Markers',
    url: '/user/genotypes/#markers',
  })

  function getData (data: PaginatedRequest) {
    return apiPostMarkerTable(data)
  }
  function getIds (data: PaginatedRequest) {
    return apiPostMarkerTableIds(data)
  }
</script>
