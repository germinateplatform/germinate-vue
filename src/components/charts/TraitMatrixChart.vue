<template>
  <div>
    <BaseChart
      title="pageTrialsExportChartTitle"
      :chart-id="id"
      :filename="filename"
      :source-file="sourceFile"
      v-model:loading="loading"
      :badge-count="markedItemCount"
      :header-icon="mdiGrid"
      :download-width="1280"
      :download-height="1280"
      :supports-svg-download="false"
      @force-redraw="redraw"
      @download-png-manually="downloadD3"
      chart-type="d3.js"
      ref="baseChart"
    >
      <template #card-text>
        <v-card-text>
          <p class="text-info">{{ $t('pageTrialsExportChartText') }}</p>
        </v-card-text>
      </template>
      <template #toolbar-append>
        <v-btn-group class="mx-2" density="compact">
          <v-btn v-tooltip:top="$t('tooltipTableMarkedItems')" :to="Pages.getPath(Pages.markedItemType, 'germplasm')"><v-chip size="small" label>{{ getNumberWithSuffix(store.storeMarkedGermplasm.length, 1) }}</v-chip></v-btn>
          <v-btn v-tooltip:top="$t('tooltipTableMarkedItemsClear')" @click="clearMarkedItems"><v-icon :icon="mdiDelete" /></v-btn>
        </v-btn-group>
      </template>
      <template #list-append>
        <v-divider />
        <v-list-item :prepend-icon="mdiCheckboxMarked" :disabled="markedItemCount === 0" @click="toggleItems(true)">{{ $t('widgetChartMarkSelectedItems') }}</v-list-item>
        <v-list-item :prepend-icon="mdiCheckboxBlankOutline" :disabled="markedItemCount === 0" @click="toggleItems(false)">{{ $t('widgetChartUnmarkSelectedItems') }}</v-list-item>
      </template>
      <template #chart-content>
        <v-switch v-model="swapAxes" v-if="isScatterChart" :label="$t('formLabelChartScatterSwapAxes')" color="primary" />

        <template v-else>
          <h3>{{ $t('widgetChartMatrixDiagonalTitle') }}</h3>
          <v-btn-toggle v-model="diagonalMode" mandatory variant="tonal" color="primary">
            <v-btn value="histogram" :prepend-icon="mdiChartBarStacked" :text="$t('widgetChartMatrixDiagonalHistogram')" />
            <v-btn value="box" :prepend-icon="mdiChartGantt" :text="$t('widgetChartMatrixDiagonalBox')" />
            <v-btn value="scatter" :prepend-icon="mdiChartScatterPlot" :text="$t('widgetChartMatrixDiagonalScatter')" />
          </v-btn-toggle>
        </template>
        <div :id="id" ref="matrixChart" />
      </template>
    </BaseChart>

    <v-bottom-sheet
      v-model="bottomSheetVisible"
      inset
      max-height="75vh"
      v-if="selectedGermplasmId"
    >
      <v-card
        :title="$t('pagePassportTitle')"
        class="pb-10"
      >
        <v-card-text>
          <Passport :top-gap="false" :germplasm-id="selectedGermplasmId" />
        </v-card-text>
      </v-card>
    </v-bottom-sheet>
  </div>
</template>

<script setup lang="ts">
  import BaseChart from '@/components/charts/BaseChart.vue'
  import { uuidv4, type DownloadBlob } from '@/plugins/util'

  import splom from 'plotly.js/lib/splom'
  import scattergl from 'plotly.js/lib/scattergl'
  import histogram from 'plotly.js/lib/histogram'

  import { ScatterPlot } from '@/plugins/charts/plotly-scatter-plot.ts'
  import { getColors } from '@/plugins/util/colors'
  import { Pages } from '@/plugins/pages'
  import { getDateTimeString, getNumberWithSuffix, stripFirstLineFast } from '@/plugins/util/formatting'
  import { tsvParse } from 'd3-dsv'
  import type { ViewTableTraits } from '@/plugins/types/germinate'
  import Passport from '@/components/widgets/Passport.vue'
  import type { UserSelection } from '@/components/widgets/selections/TraitHighlightSelection.vue'
  import { mdiChartBarStacked, mdiChartGantt, mdiChartScatterPlot, mdiCheckboxBlankOutline, mdiCheckboxMarked, mdiDelete, mdiGrid } from '@mdi/js'
  import { useHelpRegistration } from '@/plugins/composables/useHelp'
  import { ScatterMatrix, type DiagonalType } from '@/plugins/charts/d3-scatter-matrix'

  const compProps = defineProps<{
    traits: ViewTableTraits[]
    plotData: Blob
    hasGroupsData: boolean
    userSelection?: UserSelection
  }>()

  const store = useCoreStore()
  const tdStore = useTraitDataStore()

  useHelpRegistration({
    label: 'Item marking',
    url: '/user/lists-groups/#chart-marking',
  })

  const sourceFile = ref<DownloadBlob>()
  const matrixChart = useTemplateRef('matrixChart')
  const baseChart = useTemplateRef('baseChart')
  const id = ref('scattermatrixplot-' + uuidv4())
  const loading = ref(false)
  const selectedIds = ref<number[]>([])
  const selectedGermplasmId = ref<number>()
  const bottomSheetVisible = ref(false)
  const swapAxes = ref(false)
  const diagonalMode = ref<DiagonalType>('histogram')

  const isScatterChart = computed(() => compProps.traits.length < 3)

  let chart: ScatterMatrix

  const filename = computed(() => {
    let name = 'trait-matrix'
    if (tdStore.storeDatasets) {
      name += `-${tdStore.storeDatasets.map(ds => ds.datasetId).join('-')}`
    } else {
      name += '-all-datasets'
    }
    if (compProps.traits) {
      name += `-${compProps.traits.map(t => t.variableId).join('-')}`
    } else {
      name += '-all-traits'
    }

    return name
  })

  const groupsMapped = computed(() => {
    const result: { [index: string]: string } = {}

    tdStore.storeGroups.forEach(g => {
      result[`${g.groupId}`] = g.groupName || 'N/A'
    })

    return result
  })

  const datasetsMapped = computed(() => {
    const result: { [index: string]: string } = {}

    tdStore.storeDatasets.forEach(d => {
      result[`${d.datasetId}`] = d.datasetName || 'N/A'
    })

    return result
  })

  const markedItemCount = computed(() => selectedIds.value.length)

  async function redraw () {
    loading.value = true
    if (compProps.plotData) {
      sourceFile.value = {
        blob: compProps.plotData,
        filename: filename.value,
        extension: 'json',
      }
    }

    if (matrixChart.value) {
      loading.value = true

      const dirtyTsv = await sourceFile.value?.blob.text() || ''
      const tsvData = tsvParse(stripFirstLineFast(dirtyTsv))

      if (isScatterChart.value) {
        const one = compProps.traits[0]
        const two = compProps.traits[1]

        const oneName = one.scaleUnit ? `${one.variableName} [${one.scaleUnit}]` : one.variableName
        const twoName = two.scaleUnit ? `${two.variableName} [${two.scaleUnit}]` : two.variableName

        new ScatterPlot({
          userSelection: compProps.userSelection,
          swapAxes: false,
          xColumn: swapAxes.value ? twoName : oneName,
          yColumn: swapAxes.value ? oneName : twoName,
          element: matrixChart.value,
          darkMode: store.storeIsDarkMode,
          colors: getColors(),
          groups: groupsMapped.value,
          datasets: datasetsMapped.value,
          clickHandler: (dbId: number) => {
            // For trials we show the passport page on click
            selectedGermplasmId.value = dbId
            nextTick(() => {
              bottomSheetVisible.value = true
            })
          },
          selectionHandler: (dbIds: number[]) => {
            selectedIds.value = dbIds
          },
        }).create(baseChart.value, tsvData)
      } else {
        if (chart) {
          chart.destroy()
        }

        chart = new ScatterMatrix({
          darkMode: store.storeIsDarkMode,
          colors: getColors(),
          diagonal: diagonalMode.value,
          datasets: datasetsMapped.value,
          groups: groupsMapped.value,
          userSelection: compProps.userSelection,
          columnsToIgnore: ['name', 'puid', 'taxonomy', 'latitude', 'longitude', 'elevation', 'germplasm_synonyms', 'entity_parent_name', 'entity_parent_general_identifier', 'rep', 'block', 'trial_row', 'trial_column', 'dbId', 'general_identifier', 'dataset_ids', 'dataset_name', 'dataset_description', 'dataset_version', 'license_name', 'location_name', 'location', 'trial_site', 'Site', 'treatment', 'year', 'groups'],
          element: matrixChart.value!,
          clickHandler: (dbId: number) => {
            // For trials we show the passport page on click
            selectedGermplasmId.value = dbId
            nextTick(() => {
              bottomSheetVisible.value = true
            })
          },
          selectionHandler: (dbIds: number[]) => {
            selectedIds.value = dbIds
          },
        })
        chart.create(tsvData)
      }
    }

    loading.value = false
  }

  function clearMarkedItems () {
    store.clearMarkedIds('germplasm')
  }

  function toggleItems (add: boolean) {
    if (add === true) {
      store.addMarkedIds('germplasm', selectedIds.value)
    } else {
      store.removeMarkedIds('germplasm', selectedIds.value)
    }
  }

  async function downloadD3 () {
    if (!chart) return
    const url = URL.createObjectURL(await chart.toPngBlob(3))
    const link = document.createElement('a')
    link.href = url
    link.download = `trait-matrix-${getDateTimeString()}.png`
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  watch(swapAxes, async () => redraw())
  watch(() => compProps.plotData, async () => nextTick(() => redraw()), { immediate: true })
  watch(diagonalMode, async newValue => chart?.update({ diagonal: newValue }))

  onMounted(() => {
    // Only register the chart types we're actually using to reduce the final bundle size
    baseChart.value?.register([
      splom,
      scattergl,
      histogram,
    ])
  })

  defineExpose({
    redraw,
  })
</script>
