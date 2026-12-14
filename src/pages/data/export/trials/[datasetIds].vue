<template>
  <v-container fluid>
    <Teleport to="#breadcrumb-last" defer>
      <DatasetList :datasets="tdStore.storeDatasets" v-if="tdStore.storeDatasets" />
    </Teleport>

    <SimilarDatasetWidget
      class="mb-5"
      :dataset-ids="tdStore.storeDatasetIds"
      dataset-type="trials"
      @datasets-added="addDatasets"
    />

    <div v-if="tdStore.storeDatasets && tdStore.storeDatasets.length > 0">
      <v-expansion-panels multiple class="g-expansion-panels">
        <v-expansion-panel eager>
          <template #title>
            <v-icon :icon="mdiDatabase" class="me-2" /> {{ $t('widgetSelectedDatasetsTitle') }}
          </template>
          <template #text>
            <DatasetTable :get-data="getDatasetTableData" disabled ref="datasetTable" />
          </template>
        </v-expansion-panel>
        <v-expansion-panel eager v-if="hasFileResources">
          <template #title>
            <v-icon :icon="mdiFileDownload" class="me-2" /> {{ $t('widgetAvailableFileresourcesTitle') }}
          </template>
          <template #text>
            <FileresourceTable :get-data="getFileresourceTableData" :filter-on="fileresourceFilter" disabled ref="fileresourceTable" />
          </template>
        </v-expansion-panel>
      </v-expansion-panels>

      <DatasetTimelineChart class="mt-5" :datasets="tdStore.datasets" v-if="datasetsHaveDates" />

      <v-tabs
        center-active
        scroll-to-active
        grow
        class="my-5"
      >
        <v-tab
          v-for="(tab, index) in tabs" :key="`trait-tab-${tab.key}`"
          :text="tab.text"
          :prepend-icon="tab.path"
          :base-color="selectedTab === tab.key ? getTemplateColor(index) : 'muted'"
          variant="tonal"
          @click="selectedTab = tab.key"
        >
          <template #append>
            <v-icon :icon="mdiHelpCircle" v-tooltip:bottom="tab.help" color="muted" />
          </template>
        </v-tab>
      </v-tabs>

      <RevealOnShowPanel
        v-show="selectedTab === 'overview'"
        :showing="selectedTab === 'overview'"
      >
        <TraitBoxplots />
      </RevealOnShowPanel>

      <RevealOnShowPanel
        v-show="selectedTab === 'matrix'"
        :showing="selectedTab === 'matrix'"
      >
        <TraitMatrix />
      </RevealOnShowPanel>

      <RevealOnShowPanel
        v-show="selectedTab === 'comparison'"
        :showing="selectedTab === 'comparison'"
      >
        <TraitComparison />
      </RevealOnShowPanel>

      <RevealOnShowPanel
        v-show="selectedTab === 'table'"
        :showing="selectedTab === 'table'"
      >
        <TraitDataTable
          :get-data="getTableData"
          :get-ids="getTableIds"
          :download="downloadTable"
        />
      </RevealOnShowPanel>

      <RevealOnShowPanel
        v-show="selectedTab === 'locations'"
        :showing="selectedTab === 'locations'"
      >
        <TrialLocationMap
          ref="trialLocationMap"
          :has-layout="trialLayoutAvailable"
        />
      </RevealOnShowPanel>

      <RevealOnShowPanel
        v-show="selectedTab === 'timeseries'"
        :showing="selectedTab === 'timeseries'"
      >
        <TraitTimeseries />
      </RevealOnShowPanel>

      <RevealOnShowPanel
        v-show="selectedTab === 'export'"
        :showing="selectedTab === 'export'"
      >
        <TraitDataDownload />
      </RevealOnShowPanel>
    </div>
  </v-container>
</template>

<route lang="yaml">
meta:
  navGroup: trials
name: exporTrials
</route>

<script setup lang="ts">
  import TrialLocationMap from '@/components/map/TrialLocationMap.vue'
  import DatasetTable from '@/components/tables/DatasetTable.vue'
  import TraitDataTable from '@/components/tables/TraitDataTable.vue'
  import TraitBoxplots from '@/components/trials/TraitBoxplots.vue'
  import TraitDataDownload from '@/components/trials/TraitDataDownload.vue'
  import RevealOnShowPanel from '@/components/widgets/RevealOnShowPanel.vue'
  import { MAX_JAVA_INTEGER } from '@/plugins/api/base'
  import { apiPostDatasetTable, apiPostFileResourceTable } from '@/plugins/api/dataset'
  import { apiPostDatasetGroups } from '@/plugins/api/group'
  import { apiPostTableExport } from '@/plugins/api/misc'
  import { apiPostDatasetTraits, apiPostTrialLayoutCount, apiPostTrialLocationCount, apiPostTrialsDataTable, apiPostTrialsDataTableIds, apiPostTrialsDataTimepoints } from '@/plugins/api/trait'
  import { useBreadcrumbIcon } from '@/plugins/composables/breadcrumbs'
  import { Pages } from '@/plugins/pages'
  import { FilterComparator, FilterOperator, type PaginatedResult, type ViewTableDatasets, type PaginatedRequest, type TrialsExportDatasetRequest } from '@/plugins/types/germinate'
  import { isAccepted } from '@/plugins/util'
  import { getTemplateColor } from '@/plugins/util/colors'
  import { datasetTypes } from '@/plugins/util/types'
  import { mdiChartBellCurve, mdiCompare, mdiDatabase, mdiEye, mdiFileDownload, mdiFileDownloadOutline, mdiGrid, mdiHelpCircle, mdiMapMarkerPath, mdiTableSearch } from '@mdi/js'
  import type { AxiosResponse } from 'axios'

  import emitter from 'tiny-emitter/instance'

  import { useRouteUpdate } from '@/plugins/composables/useRouteUpdate'
  import { useHelpRegistration } from '@/plugins/composables/useHelp'
  const { updateRouter } = useRouteUpdate()

  type TabType = 'overview' | 'matrix' | 'comparison' | 'table' | 'locations' | 'timeseries' | 'export'

  interface Tab {
    key: TabType
    text: string
    path: string
    help: string
  }

  const { t } = useI18n()

  const tdStore = useTraitDataStore()

  const router = useRouter()
  const route = useRoute('exporTrials')

  const trialLocationMap = useTemplateRef('trialLocationMap')
  const datasetTable = useTemplateRef('datasetTable')
  const fileresourceTable = useTemplateRef('fileresourceTable')

  const selectedTab = ref<TabType>('overview')
  const datasetIds = ref<number[]>([])

  const trialLocationsAvailable = ref(false)
  const trialLayoutAvailable = ref<boolean[]>()
  const trialTimepointsAvailable = ref(false)

  const datasetsHaveDates = computed(() => tdStore.storeDatasets && tdStore.storeDatasets.some(d => d.startDate !== undefined || d.endDate !== undefined))

  useBreadcrumbIcon(() => datasetTypes.trials.path)

  useHelpRegistration({
    label: 'Trial-based exploration',
    url: '/user/phenotypes/#trial-based-exploration',
  })

  const hasFileResources = computed(() => tdStore.storeDatasets.some(ds => ds.fileresourceIds && ds.fileresourceIds.length > 0))

  const fileresourceFilter = computed(() => {
    return tdStore.storeDatasets
      ? [{
        filters: [{
          column: 'datasetIds',
          comparator: FilterComparator.arrayContains,
          values: tdStore.storeDatasets.map(ds => `${ds.datasetId}`),
        }],
        operator: FilterOperator.and,
      }]
      : []
  })

  const tabs: ComputedRef<Tab[]> = computed(() => {
    const result: Tab[] = [{
      key: 'overview',
      text: t('pageDataExportTabDataStatistics'),
      path: mdiEye,
      help: t('pageDataExportTabHelpDataStatistics'),
    }, {
      key: 'matrix',
      text: t('pageDataExportTabDataMatrix'),
      path: mdiGrid,
      help: t('pageDataExportTabHelpDataMatrix'),
    }, {
      key: 'comparison',
      text: t('pageDataExportTabComparison'),
      path: mdiCompare,
      help: t('pageDataExportTabHelpComparison'),
    // }, {
    //   key: 'comparison',
    //   text: t('pageDataExportTabComparison'),
    //   path: mdiDistributeHorizontalCenter,
    //   help: t('pageDataExportTabHelpComparison'),
    }, {
      key: 'table',
      text: t('pageDataExportTabDataTable'),
      path: mdiTableSearch,
      help: t('pageDataExportTabHelpDataTable'),
    }]

    if (trialLocationsAvailable.value || (trialLayoutAvailable.value && trialLayoutAvailable.value.some(v => v))) {
      result.push({
        key: 'locations',
        text: t('pageDataExportTabLocations'),
        path: mdiMapMarkerPath,
        help: t('pageDataExportTabHelpLocations'),
      })
    }

    if (trialTimepointsAvailable.value) {
      result.push({
        key: 'timeseries',
        text: t('pageDataExportTabTimeseries'),
        path: mdiChartBellCurve,
        help: t('pageDataExportTabHelpTimeseries'),
      })
    }

    result.push({
      key: 'export',
      text: t('pageDataExportTabDataExport'),
      path: mdiFileDownloadOutline,
      help: t('pageDataExportTabHelpDataExport'),
    })

    return result
  })

  watch(datasetIds, async newValue => {
    emitter.emit('show-loading', true)

    apiPostDatasetTraits(newValue || [], result => {
      tdStore.setTraits(result)

      getDatasets()
      updateGroups()
    }).finally(() => emitter.emit('show-loading', false))
  })

  function getTableData (data: PaginatedRequest) {
    const request = data as TrialsExportDatasetRequest
    request.datasetIds = datasetIds.value
    return apiPostTrialsDataTable(request)
  }

  function getTableIds (data: PaginatedRequest) {
    const request = data as TrialsExportDatasetRequest
    request.datasetIds = datasetIds.value
    return apiPostTrialsDataTableIds(request)
  }

  function downloadTable (data: PaginatedRequest) {
    return apiPostTableExport({
      page: 1,
      datasetIds: datasetIds.value,
      limit: MAX_JAVA_INTEGER,
      filters: data.filters,
    }, 'dataset/data/trial')
  }

  function getFileresourceTableData (query: PaginatedRequest) {
    return apiPostFileResourceTable(query)
  }

  function getDatasetTableData () {
    // Fake an API call by just returning the datasets we already know exist
    return new Promise<AxiosResponse<PaginatedResult<ViewTableDatasets[]>>>(resolve => {
      // @ts-ignore
      resolve({
        data: {
          data: tdStore.storeDatasets || [],
          count: tdStore.storeDatasets.length || 0,
        },
      })
    })
  }

  function getDatasets () {
    // Set up the dataset request based on the provided ids
    const request: PaginatedRequest = {
      page: 1,
      limit: MAX_JAVA_INTEGER,
      filters: [{
        filters: [{
          column: 'datasetType',
          comparator: FilterComparator.equals,
          values: ['trials'],
        }, {
          column: 'isExternal',
          comparator: FilterComparator.equals,
          values: ['0'],
        }, {
          column: 'datasetId',
          comparator: FilterComparator.inSet,
          values: datasetIds.value?.map(String) || [],
        }],
        operator: FilterOperator.and,
      }],
    }

    apiPostDatasetTable(request, result => {
      const datasets = result.data.filter(d => {
        // Exclude the ones where a license exists, but hasn't been accepted
        return (!d.licenseName || isAccepted(d))
      })

      if (datasets.length === 0) {
        redirectBack()
      }

      tdStore.setDatasets(datasets)
    }, {
      codes: [404],
      callback: () => {
        redirectBack()
      },
    })
  }

  function redirectBack () {
    // Navigate to the germplasm page
    router.push({
      path: Pages.getPath(Pages.exportType, 'trials'),
      query: {
        'datasets-filter': JSON.stringify([{
          filters: [{
            column: 'datasetId',
            comparator: FilterComparator.inSet,
            values: datasetIds.value || [],
          }],
        }]),
      },
    })
  }

  function updateGroups () {
    const request = {
      datasetIds: datasetIds.value || [],
      groupType: 'germinatebase',
      datasetType: 'trials',
    }
    // Get groups
    apiPostDatasetGroups(request, result => {
      tdStore.setGroups(result)
    })
  }

  function addDatasets (ids: number[]) {
    datasetIds.value = datasetIds.value.concat(ids)
  }

  watch(() => tdStore.storeDatasets, async newValue => {
    datasetTable.value?.refresh()
    fileresourceTable.value?.refresh()

    const ids = (newValue ?? []).map(d => d.datasetId).join(',')

    updateRouter({ params: { datasetIds: ids } })
  })

  watch(selectedTab, async newValue => {
    const query = Object.assign({}, route.query)
    query.tab = newValue

    updateRouter({ query })

    if (newValue === 'locations') {
      nextTick(() => {
        trialLocationMap.value?.invalidateSize()
      })
    }
  })

  watch(datasetIds, async newValue => {
    apiPostTrialLocationCount({
      datasetIds: newValue,
    }, result => {
      if (result) {
        trialLocationsAvailable.value = result > 0
      }
    })

    apiPostTrialLayoutCount({
      datasetIds: newValue,
    }, result => {
      if (result) {
        trialLayoutAvailable.value = newValue.map(ds => result[ds] !== undefined && result[ds] > 0)
      }
    })

    apiPostTrialsDataTimepoints({
      datasetIds: newValue,
    }, result => {
      if (result && result.length > 1) {
        trialTimepointsAvailable.value = true
      }
    })
  })

  onBeforeMount(() => {
    if (route.query && route.query.tab) {
      selectedTab.value = route.query.tab as TabType
    }
  })

  onMounted(() => {
    if (route && route.params && route.params.datasetIds) {
      try {
        datasetIds.value = (route.params.datasetIds as string).split(',').map(Number)
      } catch {
        datasetIds.value = []
      }
    }
  })
</script>

<style scoped>
.g-expansion-panels :deep(.v-expansion-panel-text__wrapper) {
  padding: 0;
}
</style>
