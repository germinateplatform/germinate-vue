<template>
  <v-container fluid>
    <DataExportComponent :dataset-type="datasetType" :header-icon="datasetType ? datasetTypes[datasetType].path : mdiDatabase" :header-title="$t('pageDatasetsTitle')" />
  </v-container>
</template>

<route lang="yaml">
name: exportType
</route>

<script setup lang="ts">
  import { datasetTypes } from '@/plugins/util/types'
  import { mdiDatabase } from '@mdi/js'

  const route = useRoute('exportType')

  const datasetType = ref<string>()

  onMounted(() => {
    if (route && route.params && route.params.id && datasetTypes[`${route.params.id}`]) {
      datasetType.value = `${route.params.id}`
    }
  })
</script>
