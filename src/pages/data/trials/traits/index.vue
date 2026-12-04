<template>
  <v-container fluid>
    <p v-html="$t('pageTraitsText')" />

    <v-row>
      <v-col>
        <TraitClassSelector v-model="selectedTraitClasses" />
      </v-col>
      <v-col>
        <MethodClassSelector v-model="selectedMethodClasses" />
      </v-col>
      <v-col>
        <ScaleDataTypeSelector v-model="selectedScaleDataTypes" />
      </v-col>
    </v-row>

    <TraitTable class="mt-5" :get-data="getData" :filter-on="localFilterOn" @filter-changed="updateLocalSelection" />
  </v-container>
</template>

<route lang="yaml">
name: traits
</route>

<script setup lang="ts">
  import TraitTable from '@/components/tables/TraitTable.vue'
  import { apiPostTraitTable } from '@/plugins/api/trait'
  import { useHelpRegistration } from '@/plugins/composables/useHelp'
  import { FilterComparator, FilterOperator, type FilterGroup, type PaginatedRequest } from '@/plugins/types/germinate'

  const selectedMethodClasses = ref<string[]>([])
  const selectedScaleDataTypes = ref<string[]>([])
  const selectedTraitClasses = ref<string[]>([])

  useHelpRegistration({
    label: 'Trait-based exploration',
    url: '/user/phenotypes/#trait-based-exploration',
  })

  const localFilterOn: ComputedRef<FilterGroup[]> = computed(() => {
    const result: FilterGroup[] = [{
      filters: [],
      operator: FilterOperator.and,
    }]

    if (selectedMethodClasses.value && selectedMethodClasses.value.length > 0) {
      result[0].filters?.push({
        column: 'methodClass',
        comparator: FilterComparator.inSet,
        values: selectedMethodClasses.value.concat(),
      })
    }

    if (selectedScaleDataTypes.value && selectedScaleDataTypes.value.length > 0) {
      result[0].filters?.push({
        column: 'scaleDatatype',
        comparator: FilterComparator.inSet,
        values: selectedScaleDataTypes.value.concat(),
      })
    }

    if (selectedTraitClasses.value && selectedTraitClasses.value.length > 0) {
      result[0].filters?.push({
        column: 'traitClass',
        comparator: FilterComparator.inSet,
        values: selectedTraitClasses.value.concat(),
      })
    }

    if (result.length === 1 && result[0].filters?.length === 0) {
      return []
    } else {
      return result
    }
  })

  function updateLocalSelection (filters: FilterGroup[] | undefined) {
    if (!filters || filters.length === 0) {
      if (selectedMethodClasses.value.length > 0) {
        selectedMethodClasses.value = []
      }
      if (selectedTraitClasses.value.length > 0) {
        selectedTraitClasses.value = []
      }
      if (selectedScaleDataTypes.value.length > 0) {
        selectedScaleDataTypes.value = []
      }
    }
  }

  function getData (data: PaginatedRequest) {
    return apiPostTraitTable(data)
  }
</script>
