<template>
  <div>
    <h2>{{ $t('pageTrialsExportTraitMatrixTitle') }}</h2>

    <v-row>
      <v-col cols="12" md="6">
        <TraitSelection
          v-model="selectedTraits"
          url-query-key="matrix"
          :traits="tdStore.storeTraits"
          can-select-all
        >
          <template #text>
            <p>{{ $t('pageTrialsExportSelectTraitChartText') }}</p>
          </template>
        </TraitSelection>
      </v-col>
      <v-col cols="12" md="6">
        <GroupSelection
          v-model="selectedGroups"
          v-model:group-selection="groupSelection"
          url-query-key="matrix"
          :groups="tdStore.storeGroups"
          marked-item-type="germplasm"
        >
          <template #text>{{ $t('pageTrialsExportSelectGroupChartText') }}</template>
        </GroupSelection>
      </v-col>
    </v-row>

    <v-switch
      v-model="collapseDataPoints"
      color="primary"
      :label="$t('formLabelMatrixDataPointsCollapse')"
      :hint="$t('formDescriptionMatrixDataPointsCollapse')"
      persistent-hint
    />

    <v-btn class="my-5" :disabled="!canContinue" color="primary" :prepend-icon="mdiArrowRightBox" :text="$t('buttonPlot')" @click="plot" />

    <template v-if="chartData">
      <TraitHighlightSelection
        ref="highlightSelection"
        :plotted-groups="selectedGroups"
        :disabled="collapseDataPoints"
      />

      <v-btn @click="traitMatrixChart?.redraw()" class="mb-5" :prepend-icon="mdiRefresh" :text="$t('buttonReload')" :disabled="userSelection !== undefined && !userSelectionValid" />
    </template>

    <TraitMatrixChart
      :user-selection="userSelection"
      :plot-data="chartData"
      v-if="chartData"
      :traits="selectedTraits"
      :has-groups-data="hasGroupsData"
      ref="traitMatrixChart"
    />
  </div>
</template>

<script setup lang="ts">
  import type { TrialsExportDatasetRequest, ViewTableGroups, ViewTableTraits } from '@/plugins/types/germinate'
  import type { GroupSelectionType } from '@/components/widgets/selections/GroupSelection.vue'

  import emitter from 'tiny-emitter/instance'
  import { apiPostTrialDatasetExport } from '@/plugins/api/dataset'
  import { MAX_JAVA_INTEGER } from '@/plugins/api/base'
  import TraitMatrixChart from '@/components/charts/TraitMatrixChart.vue'
  import type HighlightSelection from '@/components/widgets/selections/TraitHighlightSelection.vue'
  import { mdiArrowRightBox, mdiRefresh } from '@mdi/js'
  import { useHelpRegistration } from '@/plugins/composables/useHelp'

  const compProps = defineProps<{
    max?: number
  }>()

  const store = useCoreStore()
  const tdStore = useTraitDataStore()

  useHelpRegistration({
    label: 'Trait data matrix',
    url: '/user/phenotypes/#data-matrix',
  })

  const selectedTraits = ref<ViewTableTraits[]>([])
  const selectedGroups = ref<ViewTableGroups[]>([])
  const groupSelection = ref<GroupSelectionType>('all')

  const collapseDataPoints = ref(false)

  const traitMatrixChart = useTemplateRef('traitMatrixChart')
  const highlightSelection = ref<InstanceType<typeof HighlightSelection>>()
  const userSelection = computed(() => highlightSelection.value?.userSelection)
  const userSelectionValid = computed(() => highlightSelection.value?.valid || false)

  const hasGroupsData = ref(false)
  const chartData = ref<Blob>()

  const canContinue = computed(() => {
    return selectedTraits.value.length > 0 && selectedTraits.value.length < (compProps.max || Number.MAX_SAFE_INTEGER) && (groupSelection.value === 'all' || selectedGroups.value.length > 0)
  })

  function plot () {
    emitter.emit('show-loading', true)

    const query: TrialsExportDatasetRequest = {
      page: 1,
      limit: MAX_JAVA_INTEGER,
      prevCount: -1,
      datasetIds: tdStore.storeDatasetIds,
      traitIds: selectedTraits.value.map(t => t.variableId),
      germplasmIds: groupSelection.value === 'groups' && selectedGroups.value.some(g => g.groupId === -1) ? store.storeMarkedGermplasm : undefined,
      germplasmGroupIds: selectedGroups.value.filter(g => g.groupId !== -1).map(g => g.groupId || -1),
      minimal: true,
    }

    hasGroupsData.value = query.germplasmGroupIds !== undefined && query.germplasmGroupIds.length > 0

    apiPostTrialDatasetExport(query, collapseDataPoints.value, result => {
      chartData.value = result
      // this.$nextTick(() => this.$refs.chart.redraw(result, {
      //   column: (this.colorBySelection === 'marked_items' || this.colorBySelection === 'specified_names') ? null : this.colorBySelection,
      //   ids: this.colorBySelection === 'marked_items' ? this.storeMarkedGermplasm : null,
      //   names: this.colorBySelection === 'specified_names' ? this.germplasmNamesSplit : null
      // }))
    }, {
      codes: [404],
      callback: () => {
        // Do nothing here, it just means there is no data.
      },
    }).finally(() => emitter.emit('show-loading', false))
  }

  watch(collapseDataPoints, async () => {
    chartData.value = undefined
  })
</script>
