<template>
  <div>
    <h2>{{ $t('pageTrialsExportTraitComparisonTitle') }}</h2>

    <v-row>
      <v-col cols="12" md="6">
        <TraitSelection
          v-model="selectedTraits"
          :traits="numericOrCategoricalTraits"
          url-query-key="comparison"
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
          url-query-key="comparison"
          :groups="tdStore.storeGroups"
          marked-item-type="germplasm"
          :multiple="false"
        >
          <template #text>{{ $t('pageTrialsExportSelectGroupChartText') }}</template>
        </GroupSelection>

        <GermplasmSelection
          class="mt-5"
          url-query-key="comparison"
          :germplasm="trialGermplasm"
          v-model="selectedGermplasm"
          v-if="trialGermplasm && trialGermplasm.length > 0"
        />
      </v-col>
    </v-row>

    <v-btn class="my-5" color="primary" :disabled="!canContinue" :prepend-icon="mdiArrowRightBox" :text="$t('buttonPlot')" @click="collectGermplasm" />

    <div v-if="plotTraces && plotTraces.length > 0">
      <v-row>
        <v-col cols="12" lg="6">
          <v-card border rounded class="flex-grow-1 pa-2" :title="$t('widgetTraitSelectionReorderTitle')">
            <template #text>
              <div ref="selectedTraitsParent">
                <v-chip
                  v-for="trait in selectedTraitsOrdered"
                  :key="`trait-chip-${trait.traitId}`"
                  label
                  class="me-2 mb-1"
                  :text="trait.variableName"
                  variant="flat"
                />
              </div>
            </template>
          </v-card>
        </v-col>
        <v-col cols="12" lg="6">
          <v-card border rounded class="flex-grow-1 pa-2" :title="$t('widgetGermplasmSelectionReorderTitle')">
            <template #text>
              <div ref="selectedGermplasmParent">
                <v-chip
                  v-for="germplasm in selectedGermplasmOrdered"
                  :key="`germplasm-chip-${germplasm.germplasmId}`"
                  label
                  class="me-2 mb-1"
                  :text="germplasm.germplasmDisplayName ?? germplasm.germplasmName"
                  variant="flat"
                />
              </div>
            </template>
          </v-card>
        </v-col>
      </v-row>

      <v-row class="mt-5">
        <v-col cols="12" xl="4">
          <TraitRadarChart
            :traces="plotTraces"
            :average="plotAverageTrace"
          />
        </v-col>
        <v-col cols="12" lg="6" xl="4">
          <TraitBubbleChart
            :traces="plotTraces"
            :average="plotAverageTrace"
          />
        </v-col>
        <v-col cols="12" lg="6" xl="4">
          <TraitHeatmap
            :traces="plotTraces"
            :average="plotAverageTrace"
            :custom-range="{ from: 0, to: 100 }"
          />
        </v-col>
      </v-row>
    </div>
  </div>
</template>

<script setup lang="ts">
  import type { TraitStats, ViewTableGroups, ViewTableTraits, ViewTableGermplasm, TrialsExportDatasetRequest, ViewTableTrialsData } from '@/plugins/types/germinate'
  import { FilterComparator, FilterOperator, ViewTableTraitsScaleDatatype } from '@/plugins/types/germinate'
  import type { GroupSelectionType } from '@/components/widgets/selections/GroupSelection.vue'

  import { apiPostDatasetGermplasmTable, apiPostGermplasmTable, apiPostGroupGermplasmTableIds } from '@/plugins/api/germplasm'
  import { MAX_JAVA_INTEGER } from '@/plugins/api/base'
  import GroupSelection from '@/components/widgets/selections/GroupSelection.vue'
  import GermplasmSelection from '@/components/widgets/selections/GermplasmSelection.vue'
  import TraitSelection from '@/components/widgets/selections/TraitSelection.vue'

  import emitter from 'tiny-emitter/instance'
  import { apiPostTraitDatasetStats, apiPostTrialsDataTable } from '@/plugins/api/trait'
  import { getColor } from '@/plugins/util/colors'
  import TraitRadarChart from '@/components/charts/TraitRadarChart.vue'
  import TraitBubbleChart from '@/components/charts/TraitBubbleChart.vue'
  import TraitHeatmap from '@/components/charts/TraitHeatmap.vue'
  import { mdiArrowRightBox } from '@mdi/js'
  import { handleRouterQuery } from '@/plugins/util'
  import { useHelpRegistration } from '@/plugins/composables/useHelp'
  import { useDragAndDrop } from '@formkit/drag-and-drop/vue'

  interface StatsTrait extends ViewTableTraits {
    // Domain is original value set (e.g [3.3, 104.2]). Basically FROM
    domainMin: number
    domainMax: number
    // Range is the target value area (e.g. [0, 100]). Basically TO
    rangeMin: number
    rangeMax: number
    avg?: number
    categoricalCustomData?: string[]
  }

  export interface TraitComparisonChartTrace {
    values: (number | null)[]
    name: string
    id: number | undefined
    dimensions: string[]
    customdata: (string | undefined | null)[]
    color: string
  }

  const route = useRoute()
  const router = useRouter()
  const store = useCoreStore()
  const tdStore = useTraitDataStore()
  const { t } = useI18n()

  useHelpRegistration({
    label: 'Trait data comparison',
    url: '/user/phenotypes/#comparison',
  })

  const canContinue = computed(() => selectedTraits.value.length > 0 && (selectedGroups.value.length > 0 || selectedGermplasm.value.length > 0))

  const numericOrCategoricalTraits = computed(() => tdStore.storeTraits.filter(t => t.scaleDatatype === ViewTableTraitsScaleDatatype.numeric || t.scaleDatatype === ViewTableTraitsScaleDatatype.categorical))

  // User selections
  const [selectedTraitsParent, selectedTraitsOrdered] = useDragAndDrop<ViewTableTraits>([])
  const [selectedGermplasmParent, selectedGermplasmOrdered] = useDragAndDrop<ViewTableGermplasm>([])
  const groupSelection = ref<GroupSelectionType>('groups')
  const selectedTraits = ref<ViewTableTraits[]>([])
  const selectedGroups = ref<ViewTableGroups[]>([])
  const selectedGermplasm = ref<ViewTableGermplasm[]>([])

  // Server responses
  const trialGermplasm = ref<ViewTableGermplasm[]>([])
  const traitData = ref<ViewTableTrialsData[]>()

  // Computed
  const plotAverageTrace = ref<TraitComparisonChartTrace>()
  const plotTraces = ref<TraitComparisonChartTrace[]>([])
  const traitStatsResult = ref<TraitStats[]>([])
  const allSelectedGermplasm = ref<ViewTableGermplasm[]>([])

  watch(selectedGermplasm, async newValue => handleRouterQuery(router, route, 'comparisonGermplasm', (newValue || []).map(t => t.germplasmId).map(String).join(',')))
  watch(selectedGroups, async newValue => handleRouterQuery(router, route, 'comparisonGroups', (newValue || []).map(t => t.groupId).map(String).join(',')))

  async function collectGermplasm () {
    const germplasmIds: Set<number> = new Set()

    if (selectedGermplasm.value) {
      selectedGermplasm.value.forEach(g => germplasmIds.add(g.germplasmId))
    }

    if (selectedGroups.value.length > 0) {
      if (selectedGroups.value[0].groupId === -1) {
        store.storeMarkedGermplasm.forEach(id => germplasmIds.add(id))
      } else {
        const response = await apiPostGroupGermplasmTableIds(selectedGroups.value[0].groupId || -1, {
          page: 1,
          limit: MAX_JAVA_INTEGER,
        })

        response.data.data.forEach(id => germplasmIds.add(id))
      }
    }

    const germplasmResponse = await apiPostGermplasmTable({
      page: 1,
      limit: MAX_JAVA_INTEGER,
      filters: [{
        operator: FilterOperator.and,
        filters: [{
          column: 'germplasmId',
          comparator: FilterComparator.inSet,
          values: [...germplasmIds].map(String),
        }],
      }],
    })

    allSelectedGermplasm.value = germplasmResponse.data?.data ?? []

    update()
  }

  const selectedTraitStats = computed(() => {
    if (traitStatsResult.value) {
      const st: StatsTrait[] = JSON.parse(JSON.stringify(selectedTraitsOrdered.value))

      traitStatsResult.value.forEach(r => {
        const matchingTrait = st.find(t => t.variableId === r.variableId)

        if (matchingTrait) {
          if (matchingTrait.scaleDatatype === ViewTableTraitsScaleDatatype.categorical) {
            matchingTrait.rangeMin = 0
            matchingTrait.rangeMax = matchingTrait.scaleRestrictions.categories[0].length - 1
            matchingTrait.domainMin = 0
            matchingTrait.domainMax = matchingTrait.scaleRestrictions.categories[0].length - 1
            matchingTrait.avg = r.avg
            matchingTrait.count = r.count
            matchingTrait.categoricalCustomData = getTraitCategoryCustomdata(matchingTrait)
          } else {
            matchingTrait.rangeMin = 0
            matchingTrait.rangeMax = 100
            matchingTrait.domainMin = r.min
            matchingTrait.domainMax = r.max
            matchingTrait.avg = r.avg
            matchingTrait.count = r.count
          }
        }
      })

      return st
    } else {
      return []
    }
  })

  function update () {
    emitter.emit('show-loading', true)

    selectedTraitsOrdered.value = selectedTraits.value.concat()
    selectedGermplasmOrdered.value = allSelectedGermplasm.value.concat()
    const query: TrialsExportDatasetRequest = {
      page: 1,
      limit: MAX_JAVA_INTEGER,
      prevCount: -1,
      datasetIds: tdStore.storeDatasetIds,
      traitIds: selectedTraits.value.map(t => t.variableId),
      germplasmIds: allSelectedGermplasm.value.map(g => g.germplasmId),
      minimal: true,
    }

    apiPostTrialsDataTable(query, result => {
      traitData.value = result?.data || []

      updateChartData()
    }).finally(() => emitter.emit('show-loading', false))

    apiPostTraitDatasetStats({
      datasetIds: tdStore.storeDatasetIds,
      traitIds: selectedTraits.value.map(t => t.variableId),
    }, result => {
      traitStatsResult.value = result
    }).finally(() => emitter.emit('show-loading', false))
  }

  function findTraitValueIndex (value: string, trait: ViewTableTraits) {
    let result = -1

    trait.scaleRestrictions.categories.forEach(c => {
      result = Math.max(result, c.indexOf(value))
    })

    return result === -1 ? undefined : result
  }

  function getTraitCategoryCustomdata (trait: ViewTableTraits) {
    if (trait.scaleDatatype === ViewTableTraitsScaleDatatype.categorical) {
      const cats: string[][] = trait.scaleRestrictions.categories

      if (cats && cats.length > 0) {
        const length = cats[0].length

        if (cats.every(c => c.length === length)) {
          const values = cats[0].map((_, index) => `${index} -> `)

          for (let other = 0; other < cats.length; other++) {
            cats[other].forEach((o, i) => {
              values[i] += `${other > 0 ? ':' : ''}${o}`
            })
          }

          return values
        }
      }
    }

    return undefined
  }

  function updateChartData () {
    if (traitData.value && traitData.value.length > 0 && selectedTraitStats.value && selectedTraitStats.value.length > 0) {
      const avg: TraitComparisonChartTrace = {
        name: t('chartLegendAverageLong'),
        id: undefined,
        values: [],
        customdata: [],
        dimensions: [],
        color: 'grey',
      }

      selectedTraitStats.value.forEach(traitStats => {
        let v = traitStats.avg || 0

        if (traitStats.scaleDatatype === ViewTableTraitsScaleDatatype.categorical) {
          avg.customdata.push(`${traitStats.variableName}<br>${v}<br>${(traitStats.categoricalCustomData || []).join('<br>')}`)
        } else {
          avg.customdata.push(`${traitStats.variableName}<br>${v}`)
        }

        v = (v - traitStats.domainMin) / (traitStats.domainMax - traitStats.domainMin) * 100
        avg.values.push(v)
        avg.dimensions.push(traitStats.variableName)
      })

      if (avg.values.length > 0) {
        avg.values.push(avg.values[0])
      }
      if (avg.dimensions.length > 0) {
        avg.dimensions.push(avg.dimensions[0])
      }

      plotAverageTrace.value = avg

      const result: TraitComparisonChartTrace[] = []
      selectedGermplasmOrdered.value.forEach((gg, i) => {
        const g = trialGermplasm.value.find(g => g.germplasmId === gg.germplasmId)

        if (!g) {
          return
        }

        const germplasmData: TraitComparisonChartTrace = {
          color: getColor(i),
          id: g.germplasmId,
          name: g.germplasmDisplayName,
          dimensions: [],
          values: [],
          customdata: [],
        }

        const dataPoints = traitData.value?.filter(td => td.germplasmId === g.germplasmId) || []

        selectedTraitStats.value.forEach(trait => {
          const traitDataPoints = dataPoints?.filter(dp => dp.variableId === trait.variableId)

          if (!traitDataPoints || traitDataPoints.length === 0) {
            germplasmData.dimensions.push(trait.variableName)
            germplasmData.values.push(null)
            germplasmData.customdata.push(null)
          } else {
            let v: number

            if (trait.scaleDatatype === ViewTableTraitsScaleDatatype.categorical) {
              const existing = traitDataPoints.map(tdp => findTraitValueIndex(tdp.traitValue, trait)).filter(tv => tv !== undefined)
              v = existing.reduce((a, b) => a + b) / existing.length
              germplasmData.customdata.push(`${trait.variableName}<br>${v}<br>${(trait.categoricalCustomData || []).join('<br>')}`)
            } else {
              v = traitDataPoints.map(tdp => +tdp.traitValue).reduce((a, b) => a + b) / traitDataPoints.length
              germplasmData.customdata.push(`${trait.variableName}<br>${v}`)
            }

            v = (v - trait.domainMin) / (trait.domainMax - trait.domainMin) * 100

            germplasmData.dimensions.push(trait.variableName)
            germplasmData.values.push(v)
          }
        })

        if (germplasmData.customdata && germplasmData.customdata.length > 0) {
          germplasmData.customdata.push(germplasmData.customdata[0])
        }

        if (germplasmData.dimensions.length > 0) {
          germplasmData.dimensions.push(germplasmData.dimensions[0])
        }

        if (germplasmData.values.length > 0) {
          germplasmData.values.push(germplasmData.values[0])
        }

        result.push(germplasmData)
      })

      plotTraces.value = result
    } else {
      plotTraces.value = []
    }
  }

  watch(selectedTraitStats, async () => updateChartData())
  watch(selectedGermplasmOrdered, async () => updateChartData())

  watch(() => tdStore.storeGroups, async newValue => {
    if (route.query.comparisonGroups) {
      const ids = new Set((route.query.comparisonGroups as string).split(',').map(Number))
      selectedGroups.value = (newValue || []).filter(t => ids.has(t.groupId || -1))

      if (selectedGroups.value.length > 0) {
        groupSelection.value = 'groups'
      } else {
        groupSelection.value = 'all'
      }
    }
  }, { immediate: true })

  onMounted(() => {
    apiPostDatasetGermplasmTable(tdStore.storeDatasetIds, {
      page: 1,
      limit: MAX_JAVA_INTEGER,
      minimal: true,
    }, result => {
      if (result && result.data) {
        trialGermplasm.value = result.data
      } else {
        trialGermplasm.value = []
      }

      if (tdStore.storeTraits && route.query && route.query.comparisonGermplasm) {
        const ids = new Set((route.query.comparisonGermplasm as string).split(',').map(Number))
        selectedGermplasm.value = trialGermplasm.value.filter(t => ids.has(t.germplasmId))
      }
    })
  })
</script>
