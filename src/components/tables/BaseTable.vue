<template>
  <v-card>
    <div
      v-if="filters !== undefined && localDisplayType === 'grid'"
      class="v-table v-table--has-top v-table--has-bottom v-table--striped-even v-table--density-default v-data-table base-table"
    >
      <TableToolbar
        v-model="localDisplayType"
        :headers="componentProps.headers"
        :marked-item-type="componentProps.markedItemType"
        @clear-filter="clearFilter"
        @show-filter="tableFilterModal?.show()"
        @force-marked-item-filter="forceMarkedItemFilter"
        @toggle-header="toggleHeader"
        :can-filter="canFilter"
        :total-count="totalItems"
        :filtered="filters && filters.length > 0"
        :marked-item-config="markedItemConfig"
        :table-key="componentProps.tableKey"
        :header-icon="componentProps.headerIcon"
        :header-icon-color="componentProps.headerIconColor"
        :header-title="componentProps.headerTitle"
        :supports-grid-cards="componentProps.supportsGridCards"
        :disabled="componentProps.disabled"
      >
        <template #header>
          <v-text-field
            v-if="searchVisible && componentProps.disabled !== true"
            v-model="searchTerm"
            type="search"
            width="min(50vw, 250px)"
            class="flex-grow-0"
            :prepend-inner-icon="mdiMagnify"
            :placeholder="$t('inputPlaceholderSearch')"
            :append-inner-icon="mdiArrowRight"
            @click:append-inner="runSearch"
            @keyup.enter="runSearch"
            hide-details
            clearable
            density="compact"
          />
          <slot name="header" />
        </template>
      </TableToolbar>

      <slot name="card-text" />

      <v-card-text>
        <!-- @vue-ignore -->
        <DataGrid
          v-model="selected"
          v-model:items-per-page="itemsPerPage"
          v-model:sort-by="localSortByColumns"
          v-model:page="currentPage"
          :items="serverItems"
          :items-length="totalItems"
          :item-id="itemId"
          :item-key="itemKey"
          :loading="loading"
          :search="search"
          :item-value="componentProps.itemKey"
          :hide-footer="componentProps.hideFooter || (totalItems !== -1 && totalItems <= 12 && !$slots.footer && componentProps.download === undefined)"
          @update:options="loadItems"
        >
          <!-- Pass on all named slots -->
          <template v-for="slot in Object.keys($slots)" #[slot]="slotProps">
            <slot :name="slot" v-bind="slotProps" />
          </template>

          <template #footer.prepend>
            <v-btn-group density="compact" class="me-auto ms-2">
              <v-btn v-if="componentProps.download" size="small" @click="downloadTable" variant="tonal" v-tooltip:top="$t('buttonDownload')">
                <v-icon :icon="mdiDownload" />
              </v-btn>
              <slot name="footer" />
            </v-btn-group>
          </template>
        </DataGrid>
      </v-card-text>
    </div>

    <!-- @vue-ignore -->
    <v-data-table-server
      v-if="filters !== undefined && localDisplayType === 'table'"
      v-model="selected"
      v-model:items-per-page="itemsPerPage"
      v-model:sort-by="localSortByColumns"
      v-model:page="currentPage"
      class="base-table"
      fixed-header
      :header-props="{ class: 'bg-surface-light'}"
      :row-props="componentProps.getRowProps"
      :headers="allHeaders"
      :items="serverItems"
      :no-data-text="$t('headingNoData')"
      :items-length="totalItems"
      :loading="loading"
      :search="search"
      :hide-default-footer="componentProps.hideFooter || (totalItems !== -1 && totalItems <= 12 && !$slots.footer && componentProps.download === undefined)"
      :item-value="componentProps.itemId || componentProps.itemKey"
      :disable-sort="componentProps.disabled"
      striped="even"
      hover
      :show-select="componentProps.selectionType !== undefined"
      :select-strategy="componentProps.selectionType"
      @update:options="loadItems"
      :items-per-page-options="perPageOptions"
    >
      <template #top>
        <TableToolbar
          v-model="localDisplayType"
          :headers="componentProps.headers"
          :marked-item-type="componentProps.markedItemType"
          @clear-filter="clearFilter"
          @show-filter="tableFilterModal?.show()"
          @toggle-header="toggleHeader"
          @force-marked-item-filter="forceMarkedItemFilter"
          :filtered="filters !== undefined && filters.length > 0"
          :total-count="totalItems"
          :can-filter="canFilter"
          :marked-item-config="markedItemConfig"
          :table-key="componentProps.tableKey"
          :header-icon="componentProps.headerIcon"
          :header-icon-color="componentProps.headerIconColor"
          :header-title="componentProps.headerTitle"
          :supports-grid-cards="componentProps.supportsGridCards"
          :disabled="componentProps.disabled"
        >
          <template #header>
            <div class="d-flex flex-wrap ga-3">
              <v-text-field
                v-if="searchVisible && componentProps.disabled !== true"
                v-model="searchTerm"
                type="search"
                width="min(50vw, 250px)"
                class="flex-grow-0"
                :prepend-inner-icon="mdiMagnify"
                :placeholder="$t('inputPlaceholderSearch')"
                clearable
                :append-inner-icon="mdiArrowRight"
                @click:append-inner="runSearch"
                @keyup.enter="runSearch"
                hide-details
                density="compact"
              />
              <slot name="header" />
            </div>
          </template>
        </TableToolbar>

        <slot name="card-text" />
      </template>

      <!-- header.* slots: keep the consumer's content, re-add the sort icon -->
      <template
        v-for="name in headerSlotNames"
        :key="name"
        #[name]="slotProps"
      >
        <div
          v-if="slotProps.column.sortable"
          class="v-data-table-header__content"
        >
          <slot :name="name" v-bind="slotProps" />
          <v-icon
            class="v-data-table-header__sort-icon"
            :icon="slotProps.getSortIcon(slotProps.column)"
          />
          <span
            v-if="slotProps.isSorted(slotProps.column) && slotProps.sortBy.length > 1"
            class="v-data-table-header__sort-badge"
          >
            {{ slotProps.sortBy.findIndex((s: any) => s.key === slotProps.column.key) + 1 }}
          </span>
        </div>
        <slot v-else :name="name" v-bind="slotProps" />
      </template>

      <template #header.data-table-select="{ allSelected, someSelected }" v-if="componentProps.selectionType === 'all'">
        <v-checkbox-btn :indeterminate="!allSelected && someSelected" :model-value="allSelected" @update:model-value="manuallySelectAll(allSelected)" />
      </template>

      <template #header.marked-items>
        <v-menu location="start">
          <template #activator="{ props }">
            <v-btn
              variant="tonal"
              v-bind="props"
              :prepend-icon="mdiMenuLeft"
            >
              <v-icon :icon="mdiCheckboxMultipleOutline" />
            </v-btn>
          </template>
          <v-list>
            <v-list-item :title="$t('tableItemMarkingCreateGroup')" :prepend-icon="mdiGroup" @click="addGroup" v-if="store.storeUserIsAuthenticated" :disabled="!markedItemConfig || markedItemConfig.count === 0" />
            <v-list-item :title="$t('tableItemMarkingMarkAll')" :prepend-icon="mdiCheckboxMultipleMarked" @click="markAllItems(true)" />
            <v-list-item :title="$t('tableItemMarkingUnmarkAll')" :prepend-icon="mdiCheckboxMultipleBlankOutline" @click="markAllItems(false)" />
            <slot name="header.marking.append" />
          </v-list>
        </v-menu>
      </template>

      <template #item.item-selected="{ item }">
        <!-- @vue-ignore -->
        <div v-if="selected.includes(item[componentProps.itemKey])" class="indicator-flag" :style="{ backgroundColor: 'rgb(var(--v-theme-primary))' }" />
      </template>
      <template #item.marked-items="{ item }">
        <!-- @vue-ignore -->
        <v-chip
          :color="isMarked(item[componentProps.itemKey]) ? 'primary' : undefined"
          v-if="componentProps.markedItemType"
          v-tooltip:top="isMarked(item[componentProps.itemKey]) ? $t('widgetTableMarkingRemoveItemFromList') : $t('widgetTableMarkingAddItemToList')"
        >
          <!-- @vue-ignore -->
          <v-icon
            @click="toggleMarkedItem(item[componentProps.itemKey])"
            :icon="isMarked(item[componentProps.itemKey]) ? mdiBookmarkCheck : mdiBookmarkOutline"
          />

          <slot name="item.marking.append" :item="item" />
        </v-chip>
      </template>

      <!-- Pass on all named slots that aren't header items -->
      <template
        v-for="name in otherSlotNames"
        :key="name"
        #[name]="slotProps"
      >
        <slot :name="name" v-bind="slotProps ?? {}" />
      </template>

      <template #body.append v-if="componentProps.selectionType !== undefined">
        <tr>
          <td :colspan="allHeaders.length + 1" class="py-2">
            <v-icon class="ms-2 mb-3" color="primary" :icon="mdiArrowUpLeftBold" /> {{ $t(componentProps.selectionType === TableSelectionType.all ? 'widgetTableMultiSelectInfo' : 'widgetTableSingleSelectInfo') }}
          </td>
        </tr>
      </template>

      <template #footer.prepend>
        <v-btn-group density="compact" class="me-auto ms-2">
          <v-btn v-if="componentProps.download" size="small" @click="downloadTable" variant="tonal" v-tooltip:top="$t('buttonDownload')">
            <v-icon :icon="mdiDownload" />
          </v-btn>
          <slot name="footer" />
        </v-btn-group>
      </template>
    </v-data-table-server>

    <TableFilterModal :columns="filterColumns" :filter-on="componentProps.filterOn" :forced-filters="componentProps.forcedFilters" :ignore-url-filter="ignoreUrlFilter" :table-key="componentProps.tableKey" ref="tableFilterModal" @filter-changed="updateFilters" />

    <v-bottom-sheet
      v-model="bottomSheetVisible"
      inset
      :persistent="bottomSheetPersistent"
      max-height="75vh"
    >
      <v-card
        class="pb-10"
      >
        <template #title v-if="$slots.bottomSheetTitle">
          <slot name="bottom-sheet-title" />
        </template>
        <v-card-text>
          <slot name="bottom-sheet-content" />
        </v-card-text>
      </v-card>
    </v-bottom-sheet>

    <!-- @vue-generic {import('@/plugins/types/germinate').ViewTableGroups} -->
    <GenericAddEditFormModal
      title="modalTitleEditGroup"
      v-model="newGroup"
      :notify="onSendGroup"
      :fields="groupFields"
      @items-changed="redirectToGroup"
      ref="groupModal"
      v-if="newGroup && markedItemConfig"
    />
  </v-card>
</template>

<script setup lang="ts" generic="T">
  import { type ViewTableGroups, type FilterGroup, type PaginatedResult, type Grouptypes, FilterOperator, FilterComparator, type PaginatedRequest, AuthenticationMode } from '@/plugins/types/germinate'
  import type { AxiosResponse } from 'axios'
  import type { DataTableHeader, DataTableSortItem } from 'vuetify'
  import { getDateTimeString } from '@/plugins/util/formatting'
  import type { ExtendedDataTableHeader } from '@/plugins/types/client'
  import TableFilterModal from '@/components/modals/TableFilterModal.vue'

  import emitter from 'tiny-emitter/instance'
  import { downloadBlob } from '@/plugins/util'
  import type { BaseTableProps } from '@/plugins/types/BaseTableProps'
  import DataGrid from '@/components/tables/DataGrid.vue'
  import { apiGetGroupTypes, apiPatchGroupMembers, apiPutGroup } from '@/plugins/api/group'
  import { groupTypes } from '@/plugins/util/types'
  import { Pages } from '@/plugins/pages'
  import { MAX_JAVA_INTEGER } from '@/plugins/api/base'
  import { mdiArrowRight, mdiArrowUpLeftBold, mdiBookmarkCheck, mdiBookmarkOutline, mdiCheckboxMultipleBlankOutline, mdiCheckboxMultipleMarked, mdiCheckboxMultipleOutline, mdiDownload, mdiGroup, mdiMagnify, mdiMenuLeft } from '@mdi/js'
  import { validCompsForType } from '@/plugins/util/table-columns'
  import { TableSelectionType } from '@/plugins/types/TableSelectionType'
  import { useRouteUpdate } from '@/plugins/composables/useRouteUpdate'
  import { useHelpRegistration } from '@/plugins/composables/useHelp'

  export type DisplayType = 'table' | 'grid'

  export interface RefreshParams {
    readFilter?: boolean
    resetSelection?: boolean
  }

  export interface MarkedItemConfig {
    type: string
    count: number
    markedIds: Set<number>
  }

  useHelpRegistration({
    key: 'data-table',
    label: 'Germinate Tables',
    url: '/user/ui/#tables',
  })

  const componentProps = withDefaults(defineProps<BaseTableProps<T>>(), {
    storeUrlParameters: true,
    displayType: 'table',
    hideFooter: false,
    ignoreUrlFilter: false,
    disabled: false,
  })

  const slots = useSlots()

  const headerSlotNames = computed(() => Object.keys(slots).filter(name => name.startsWith('header.')))
  const otherSlotNames = computed(() => Object.keys(slots).filter(name => !name.startsWith('header.')))
  const hasPrependSlot = computed(() => Object.keys(slots).includes('item._prepend'))

  const emit = defineEmits(['data-changed', 'selection-changed', 'update:bottom-sheet-visible', 'filter-changed', 'filter-cleared'])

  const router = useRouter()
  const { updateRouter } = useRouteUpdate()
  const route = useRoute()
  const store = useCoreStore()
  const { t } = useI18n()

  const searchTerm = ref<string>()
  const newGroup = ref<ViewTableGroups>({})
  const urlPageToForce = ref()
  const currentPage = ref(1)
  const itemsPerPage = ref(store.storeTablePerPage || 12)
  const localSortByColumns = ref<DataTableSortItem[] | undefined>([])
  const selected = ref<number[]>([])
  const serverItems = ref<T[]>([])
  const filters = ref<FilterGroup[] | undefined>(undefined)
  const loading = ref(true)
  const totalItems = ref(-1)
  const search = ref('')
  const isResetCall = ref(true)
  const tableFilterModal = useTemplateRef('tableFilterModal')
  const groupModal = useTemplateRef('groupModal')
  const localDisplayType = ref<DisplayType>('table')
  const localGroupTypes = ref<Grouptypes[]>([])

  const bottomSheetVisible = defineModel<boolean>('bottomSheetVisible', {
    default: false,
  })
  const bottomSheetPersistent = defineModel<boolean>('bottomSheetPersistent', {
    default: false,
  })
  const currentRequest = ref<PaginatedRequest>()

  const groupFields = computed(() => {
    return [{
      key: 'groupTypeId',
      title: 'formLabelGroupType',
      hint: 'formDescriptionGroupTypeDisabled',
      type: 'select' as const,
      required: true,
      width: 2,
      disabled: true,
      selectOptions: localGroupTypes.value?.map(gt => {
        return {
          value: gt.id,
          title: t(groupTypes[gt.targetTable].text),
        }
      }),
    }, {
      key: 'groupName',
      title: 'formLabelGroupName',
      hint: 'formDescriptionGroupName',
      type: 'text' as const,
      required: true,
      width: 2,
      valid: (value: string) => value !== undefined && value !== null && value.trim().length > 0,
    }, {
      key: 'groupDescription',
      title: 'formLabelGroupDescription',
      hint: 'formDescriptionGroupDescription',
      type: 'textarea' as const,
      required: false,
      width: 2,
    }]
  })

  const canFilter = computed(() => filterColumns.value && filterColumns.value.length > 0)

  const perPageOptions = computed(() => {
    return [
      { value: 12, title: '12' },
      { value: 24, title: '24' },
      { value: 48, title: '48' },
      { value: 96, title: '96' },
    ]
  })

  const markedItemConfig: ComputedRef<MarkedItemConfig | undefined> = computed(() => {
    if (componentProps.markedItemType) {
      const ids = store.storeMarkedIds[componentProps.markedItemType]

      return {
        type: componentProps.markedItemType,
        markedIds: new Set(ids),
        count: ids.length,
      }
    } else {
      return undefined
    }
  })

  const searchVisible = computed(() => (componentProps.headers || []).some(h => h.quickSearchable === true))

  const filterColumns: ComputedRef<ExtendedDataTableHeader[]> = computed(() => {
    return ((componentProps.headers || []) as ExtendedDataTableHeader[]).concat().filter(h => h.title && h.visibleInFilter !== false && h.dataType !== undefined)
  })

  const allHeaders: ComputedRef<ExtendedDataTableHeader[]> = computed(() => {
    let headers = ((componentProps.headers || []) as ExtendedDataTableHeader[]).concat().filter(h => h.visibleInTable !== false)

    const hiddenColumns = store.storeHiddenColumns[componentProps.tableKey] || []

    if (hasPrependSlot.value) {
      headers.unshift({ title: '', key: '_prepend', width: '1em', sortable: false, dataType: 'string', visibleInFilter: false })
    }
    if (componentProps.selectionType !== undefined) {
      headers.unshift({ title: '', key: 'item-selected', width: '1em', cellProps: { class: 'ma-0 pa-0' }, sortable: false, headerProps: { class: 'ma-0 pa-0' }, dataType: 'boolean', visibleInFilter: false })
    }
    if (markedItemConfig.value) {
      headers.push({
        title: '',
        key: 'marked-items',
        width: '1em',
        dataType: 'boolean',
        sortable: false,
        visibleInFilter: false,
        align: 'end' as 'start' | 'end' | 'center',
        headerProps: {
          class: 'sticky-right-col',
        },
        cellProps: {
          class: 'sticky-right-col',
        },
      })
    }
    if (componentProps.showCustomActions) {
      headers.push({ title: '', key: 'custom-actions', width: '1em', dataType: 'string', sortable: false, visibleInFilter: false, align: 'end' as 'start' | 'end' | 'center' })
    }

    if (hiddenColumns) {
      headers = headers.filter(h => h.key ? !hiddenColumns.includes(h.key) : true)
    }

    return headers
  })

  watch(selected, async (newValue: number[]) => {
    emit('selection-changed', newValue)
  })

  function isMarked (id: number) {
    return markedItemConfig.value ? markedItemConfig.value.markedIds.has(id) : false
  }

  function setSelection (selection: number[]) {
    selected.value = selection
  }

  function getSelection () {
    return selected.value
  }

  function downloadTable () {
    if (componentProps.download) {
      // Warn user that it's a lot of data and it'll take a while
      if (totalItems.value > 100_000) {
        emitter.emit('show-confirm', {
          title: t('modalTitleWarning'),
          message: t('modalTextWarningLargeAmountOfData', { size: totalItems.value.toLocaleString() }),
          okTitle: t('genericYes'),
          cancelTitle: t('genericNo'),
          okVariant: 'primary',
          callback: (result: boolean) => {
            if (result === true) {
              requestDownload()
            }
          },
        })
      } else {
        requestDownload()
      }
    }
  }

  function runSearch () {
    const trimmed = searchTerm.value?.trim() || ''

    if (trimmed.length === 0) {
      tableFilterModal.value?.loadFilters()
    } else {
      const quickSearchable = componentProps.headers.filter(h => h.quickSearchable === true)
      const filters: FilterGroup[] = [{
        // @ts-ignore
        filters: quickSearchable.map(qs => {
          let comp: FilterComparator

          const validTypes = validCompsForType[qs.dataType || '']

          if (validTypes && componentProps.quickSearchComparator && validTypes.includes(componentProps.quickSearchComparator)) {
            comp = componentProps.quickSearchComparator
          } else {
            switch (qs.dataType) {
              case 'string':
              case 'integer':
              case 'float':
                comp = FilterComparator.contains
                break
              case 'json':
                comp = FilterComparator.jsonSearch
                break
              default:
                comp = FilterComparator.equals
                break
            }
          }

          return {
            column: qs.key || '',
            comparator: comp,
            values: [searchTerm.value],
          }
        }),
        operator: FilterOperator.or,
      }]

      tableFilterModal.value?.forceFilters(filters)
    }
  }

  function requestDownload () {
    if (!componentProps.download) {
      return
    }

    emitter.emit('show-loading', true)
    // Download the current table data
    componentProps.download({
      page: 1,
      limit: MAX_JAVA_INTEGER,
      prevCount: isResetCall.value ? -1 : totalItems.value,
      filters: filters.value || [],
    }).then((result: AxiosResponse<Blob>) => {
      downloadBlob({
        blob: result.data,
        filename: `${componentProps.tableKey}-table-${getDateTimeString()}`,
        extension: 'zip',
      })
    }).finally(() => emitter.emit('show-loading', false))
  }

  function toggleMarkedItem (id: number) {
    if (componentProps.markedItemType) {
      if (markedItemConfig.value?.markedIds.has(id)) {
        store.removeMarkedIds(componentProps.markedItemType, [id])
      } else {
        store.addMarkedIds(componentProps.markedItemType, [id])
      }
    }
  }

  function toggleHeader (header: DataTableHeader) {
    if (!header.key) {
      return
    }

    const hiddenColumns = store.storeHiddenColumns[componentProps.tableKey] || []

    const index = hiddenColumns.indexOf(header.key)
    if (index !== -1) {
      hiddenColumns.splice(index, 1)
    } else {
      hiddenColumns.push(header.key)
    }

    store.setHiddenColumnsType(componentProps.tableKey, hiddenColumns)
  }

  function clearFilter () {
    tableFilterModal.value?.clear()

    nextTick(() => emit('filter-cleared'))
  }

  function updateFilters (newFilters: FilterGroup[]) {
    filters.value = JSON.parse(JSON.stringify(newFilters))

    searchTerm.value = undefined

    refresh()

    emit('filter-changed', JSON.parse(JSON.stringify(newFilters)))
  }

  function forceMarkedItemFilter (items: string[]) {
    const columns = filterColumns.value.filter(c => c.markedItemSearchColumn === true)

    if (columns !== undefined && columns.length > 0 && componentProps.markedItemType !== undefined && (items ?? []).length > 0) {
      const filter: FilterGroup[] = [{
        operator: FilterOperator.or,
        filters: columns.map(c => {
          return {
            column: c.key || '',
            comparator: FilterComparator.inSet,
            values: items,
          }
        }),
      }]

      tableFilterModal.value?.forceFilters(filter)
    }
  }

  function refresh (params?: RefreshParams) {
    if (params?.readFilter) {
      tableFilterModal.value?.loadFilters(false)
    } else {
      isResetCall.value = true
      if (params?.resetSelection !== false) {
        selected.value = []
      }
      search.value = `${Date.now()}`
    }
  }

  function manuallySelectAll (allSelected: any) {
    if (!componentProps.getIds || !currentRequest.value) {
      return
    }

    if (allSelected) {
      selected.value = []
    } else {
      loading.value = true
      componentProps.getIds(currentRequest.value).then((result: AxiosResponse<PaginatedResult<number[]>>) => {
        isResetCall.value = false
        if (result && result.data) {
          selected.value = result.data.data || []
        } else {
          selected.value = []
        }
        loading.value = false
      })
    }
  }

  function markAllItems (mark: boolean) {
    if (!componentProps.getIds || !currentRequest.value) {
      return
    }

    if (componentProps.markedItemType) {
      emitter.emit('show-loading', true)
      componentProps.getIds(currentRequest.value)
        .then((result: AxiosResponse<PaginatedResult<number[]>>) => {
          if (mark) {
            store.addMarkedIds(componentProps.markedItemType, result.data.data)
          } else {
            store.removeMarkedIds(componentProps.markedItemType, result.data.data)
          }
        })
        .finally(() => emitter.emit('show-loading', false))
    }
  }

  function loadItems ({ page, itemsPerPage, sortBy }: { page: number, itemsPerPage: number, sortBy?: DataTableSortItem[] }) {
    currentRequest.value = {
      page: page,
      limit: itemsPerPage,
      prevCount: isResetCall.value ? -1 : totalItems.value,
      orderBy: (sortBy && sortBy.length > 0) ? sortBy[0].key : undefined,
      ascending: +((sortBy && sortBy.length > 0) ? sortBy[0].order === 'asc' : false),
      filters: filters.value || [],
    }

    loading.value = true
    componentProps.getData(currentRequest.value).then((result: AxiosResponse<PaginatedResult<T[]>>) => {
      isResetCall.value = false
      loading.value = false
      if (result && result.data) {
        serverItems.value = result.data.data
        totalItems.value = result.data.count
        if (currentRequest.value) {
          currentRequest.value.prevCount = result.data.count
        }

        emit('data-changed', currentRequest.value, result.data)

        if (urlPageToForce.value) {
          currentPage.value = urlPageToForce.value
          urlPageToForce.value = undefined
        }
      }
    })
  }

  async function updateUrlParameters () {
    if (componentProps.storeUrlParameters) {
      const query = Object.assign({}, route.query)
      query[`${componentProps.tableKey}-page`] = `${currentPage.value}`
      query[`${componentProps.tableKey}-per-page`] = `${itemsPerPage.value}`
      if (localSortByColumns.value && localSortByColumns.value.length > 0) {
        query[`${componentProps.tableKey}-sort`] = localSortByColumns.value[0].key
        query[`${componentProps.tableKey}-sort-desc`] = `${localSortByColumns.value[0].order === 'desc'}`
      } else {
        delete query[`${componentProps.tableKey}-sort`]
        delete query[`${componentProps.tableKey}-sort-desc`]
      }

      // TODO: ADD FILTERING!!!!

      updateRouter({ query })
    }
  }

  function readUrlParams () {
    if (route.query) {
      const p = route.query[`${componentProps.tableKey}-page`]
      const s = route.query[`${componentProps.tableKey}-sort`]
      const o = route.query[`${componentProps.tableKey}-sort-desc`]
      const pp = route.query[`${componentProps.tableKey}-per-page`]

      const sortItem: DataTableSortItem = {
        key: '',
      }
      if (p) {
        urlPageToForce.value = +p
      }
      if (pp) {
        itemsPerPage.value = +pp
      }
      if (s) {
        sortItem.key = `${s}`
      }
      if (o) {
        sortItem.order = o === 'true' ? 'desc' : 'asc'
      }

      if (sortItem.key && sortItem.order) {
        localSortByColumns.value = [sortItem]
      }
    }
  }

  function onSendGroup () {
    return new Promise<boolean>(resolve => {
      apiPutGroup({
        id: newGroup.value.groupId,
        grouptypeId: newGroup.value.groupTypeId,
        name: newGroup.value.groupName,
        description: newGroup.value.groupDescription,
        visibility: newGroup.value.groupVisibility,
        createdBy: store.storeToken?.id,
        createdOn: newGroup.value.createdOn,
        updatedOn: newGroup.value.updatedOn,
      }, (id: number) => {
        newGroup.value.groupId = id

        const data = {
          ids: store.storeMarkedGermplasm,
          addition: true,
        }

        // Now add the group members
        apiPatchGroupMembers(id, newGroup.value.groupType || '', data, () => {
          resolve(true)
        })
      })
    })
  }

  function addGroup () {
    newGroup.value = {}
    if (!localGroupTypes.value || localGroupTypes.value.length === 0) {
      apiGetGroupTypes(result => {
        localGroupTypes.value = result.data
        const tableGroupType = Object.values(groupTypes).find(gt => gt.itemType === componentProps.markedItemType)
        const match = localGroupTypes.value.find(gt => groupTypes[gt.targetTable].id === tableGroupType?.id)
        newGroup.value.groupTypeId = match?.id
        newGroup.value.groupType = tableGroupType?.apiName

        nextTick(() => groupModal.value?.show())
      })
    } else {
      const tableGroupType = Object.values(groupTypes).find(gt => gt.itemType === componentProps.markedItemType)
      const match = localGroupTypes.value.find(gt => groupTypes[gt.targetTable].id === tableGroupType?.id)
      newGroup.value.groupTypeId = match?.id
      newGroup.value.groupType = tableGroupType?.apiName

      nextTick(() => groupModal.value?.show())
    }
  }

  function redirectToGroup () {
    if (newGroup.value && newGroup.value.groupId) {
      router.push(Pages.getPath(Pages.groupDetails, `${newGroup.value.groupId}`))
    }
  }

  function setOverallOperator (operator: FilterOperator) {
    tableFilterModal.value?.setOverallOperator(operator)
  }

  watch(itemsPerPage, (newValue: number) => {
    updateUrlParameters()
    store.setTablePerPage(newValue)
  })
  watch(currentPage, async () => updateUrlParameters())
  watch(localSortByColumns, async () => updateUrlParameters())
  watch(() => componentProps.displayType, (newValue: DisplayType) => {
    localDisplayType.value = newValue
  })

  watch(localDisplayType, async newValue => {
    store.setTableDisplayType(componentProps.tableKey, newValue)
  })

  onBeforeMount(() => {
    readUrlParams()
  })

  onMounted(() => {
    localDisplayType.value = store.storeTableDisplayType?.[componentProps.tableKey] || componentProps.displayType
    if (!localSortByColumns.value || localSortByColumns.value.length === 0) {
      localSortByColumns.value = componentProps.sortBy || []
    }

    if (componentProps.markedItemType) {
      useHelpRegistration({
        label: 'Item marking',
        url: '/user/lists-groups/#table-marking',
      })
      useHelpRegistration({
        label: 'Working with Lists',
        url: '/user/lists-groups/#working-with-lists',
      })
    }
  })

  defineExpose({
    refresh,
    setSelection,
    getSelection,
    setOverallOperator,
    forceFilters: (filters: FilterGroup[]) => tableFilterModal.value?.forceFilters(filters),
    toggleMarkedItem,
    isMarked,
    currentRequest: readonly(currentRequest),
  })
</script>

<style scoped>
.indicator-flag {
  height: 100%;
  width: 1em;
}

.base-table:deep(.v-table__wrapper) {
  max-height: calc(100vh - 120px); /* Adjust offset based on layout header/padding */
  overflow-y: auto;
  container-type: inline-size;
}

.base-table:deep(.v-data-table__thead) {
  /* This is a copy of the content of .bg-surface-light */
  --v-theme-overlay-multiplier: var(--v-theme-surface-light-overlay-multiplier);
  background-color: rgb(var(--v-theme-surface-light));
  color: rgb(var(--v-theme-on-surface-light));
}
</style>

<style>
.base-table .v-toolbar__content {
  height: auto !important;
  display: flex;
  justify-content: space-between;
  flex-wrap: wrap;
}

.base-table .sticky-right-col {
  position: sticky;
  right: 0;
  z-index: 1;
  box-shadow: -4px 0 8px -4px rgba(0, 0, 0, 0.12);
  border-left: 1px solid rgba(var(--v-theme-primary));
}

/* Header with bg-surface-light */
.base-table th.sticky-right-col.bg-surface-light,
.base-table .bg-surface-light th.sticky-right-col {
  z-index: 2;
  background-color: rgb(var(--v-theme-surface-light));
}

/* Default body cell background */
.base-table td.sticky-right-col {
  background-color: rgb(var(--v-theme-surface));
}

/* Odd-striped rows (adjust selector if Vuetify's stripe class differs in your build) */
.base-table .v-table--striped-even tbody tr:nth-child(even) td.sticky-right-col {
  background-image: linear-gradient(0deg, rgba(var(--v-border-color), var(--v-hover-opacity)), rgba(var(--v-border-color), var(--v-hover-opacity)));
}

/* Keep hover consistent with Vuetify's row hover tint */
.base-table tbody tr:hover td.sticky-right-col {
  background-color: color-mix(in srgb, currentColor 4%, rgb(var(--v-theme-surface)));
}
</style>
