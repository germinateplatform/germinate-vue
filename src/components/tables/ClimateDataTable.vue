<template>
  <!-- @vue-generic {import('@/plugins/types/germinate').ViewTableClimateData} -->
  <BaseTable
    ref="baseTable"
    v-model:bottom-sheet-visible="bottomVisible"
    :headers="headers"
    item-key="locationId"
    :item-id="(item: ViewTableClimateData) => `${item.locationId}-${item.climateId}-${item.datasetId}-${item.recordingDate}`"
    table-key="trialsData"
    marked-item-type="germplasm"
    :header-icon="mdiWeatherPartlySnowyRainy"
    :show-details="false"
    :header-title="$t('pageDataExportTabDataTable')"
    v-bind="{ ...$attrs, ...compProps }"
  >
    <template #item.locationType="{ item }">
      <v-chip label :color="locationTypes[item.locationType].color()" :prepend-icon="locationTypes[item.locationType].path">{{ $t(locationTypes[item.locationType].text) }}</v-chip>
    </template>

    <!-- Country flag -->
    <template #item.countryName="{ item }">
      <v-chip :text="item.countryCode2" label v-tooltip:top="item.countryName" v-if="item.countryCode2">
        <template #prepend>
          <v-icon start><i :class="'fi fi-' + item.countryCode2.toLowerCase()" /></v-icon>
        </template>
      </v-chip>
      <span v-else>
        {{ item.countryName }}
      </span>
    </template>

    <template #item.climateDataType="{ item }">
      <v-chip label :color="dataTypes[item.climateDataType].color()" :prepend-icon="dataTypes[item.climateDataType].path">{{ $t(dataTypes[item.climateDataType].text) }}</v-chip>
    </template>

    <!-- Pass on all named slots -->
    <template v-for="slot in Object.keys($slots)" #[slot]="slotProps">
      <slot :name="slot" v-bind="slotProps" />
    </template>

    <template #bottom-sheet-content>
      <ClimateDetails :climate-id="selectedClimateId" v-if="selectedClimateId" />
    </template>
  </BaseTable>
</template>

<script setup lang="ts">
  import BaseTable from '@/components/tables/BaseTable.vue'

  import type { ExtendedDataTableHeader } from '@/plugins/types/client'
  import type { ViewTableClimateData } from '@/plugins/types/germinate'
  import { columns } from '@/plugins/util/table-columns'
  import { mdiWeatherPartlySnowyRainy } from '@mdi/js'
  import { dataTypes, locationTypes } from '@/plugins/util/types'
  import type { BaseTableProps } from '@/plugins/types/BaseTableProps'
  import { useHelpRegistration } from '@/plugins/composables/useHelp'

  const compProps = defineProps<Pick<BaseTableProps<ViewTableClimateData>, 'sortBy' | 'getData' | 'getIds' | 'download' | 'filterOn' | 'selectionType' | 'displayType' | 'headerIconColor'>>()

  const selectedClimateId = ref<number>()

  const baseTable = useTemplateRef('baseTable')
  const { t } = useI18n()
  const bottomVisible = ref(false)

  useHelpRegistration({
    url: '/user/environment/#data-table',
    label: 'Environmental data table',
  })

  function showVariableInfo (climateId: number) {
    selectedClimateId.value = climateId

    nextTick(() => {
      bottomVisible.value = true
    })
  }

  // @ts-ignore
  const headers: ComputedRef<ExtendedDataTableHeader[]> = computed(() => {
    const result = columns.climateData.map(c => {
      return {
        ...c,
        title: t(c.title || ''),
      }
    })

    return result
  })

  defineExpose({
    refresh: (readFilter?: boolean) => baseTable.value?.refresh({ readFilter }),
    getSelection: () => baseTable.value?.getSelection(),
  })

  watch(bottomVisible, async newValue => {
    if (!newValue) {
      selectedClimateId.value = undefined
    }
  })
</script>

<style scoped>
</style>
