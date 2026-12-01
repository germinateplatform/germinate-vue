<template>
  <v-navigation-drawer
    class="main-nav"
    permanent
    theme="dark"
    :width="navbarWidth"
    v-model:rail="railVisible"
    :expand-on-hover="$vuetify.display.mdAndDown || forcedRail"
  >
    <v-list slim density="comfortable" color="primary">
      <v-list-item
        class="crop-image"
        :prepend-avatar="`${store.storeBaseUrl}image/src-svg/crop.svg`"
        :title="logoVisible ? $t('germinateTitle') : undefined"
        :subtitle="logoVisible ? $t('pageFooterVersion', { version: germinateVersion }) : undefined"
      >
        <template #subtitle="{ subtitle }">
          <a class="text-white" href="#" @click.prevent="emitter.emit('show-changelog')">{{ subtitle }}</a>
        </template>
      </v-list-item>
      <v-list-item to="/" link :prepend-icon="mdiHome" :title="$t('menuHome')" />
      <div class="px-1 py-05 search-input-wrapper" v-if="searchVisible">
        <v-text-field
          v-model="searchTerm"
          ref="searchBox"
          density="compact"
          variant="outlined"
          :placeholder="$t('menuSearch')"
          :prepend-inner-icon="mdiMagnify"
          hide-details="auto"
          :append-inner-icon="mdiArrowRight"
          autofocus
          autocomplete="off"
          @blur="toggleSearch(false)"
          @click:clear="toggleSearch(false)"
          @click:append-inner="triggerSearch()"
          @keydown.escape="toggleSearch(false)"
          @keydown.enter="triggerSearch()"
        />
      </div>
      <v-list-item link :to="Pages.search.path" :prepend-icon="mdiMagnify" :title="$t('menuSearch')" @click="e => toggleSearch(true, e)" v-else />
      <v-list-item link :active="isActive(Pages.projects.path)" :to="Pages.projects.path" :prepend-icon="mdiClipboardList" v-if="Pages.isAvailable(Pages.projects) && ((badgeCounts?.projects || 0) > 0 || store.storeUserIsDataCurator)" :title="$t('menuProjects')"><template #append><v-chip :disabled="badgeCounts?.projects === 0" size="small">{{ `${(store.storeSelectedProjects && store.storeSelectedProjects.length > 0) ? (store.storeSelectedProjects.length + '/') : ''}${formatBadge(badgeCounts?.projects)}` }}</v-chip></template></v-list-item>

      <v-list-group value="data">
        <template #activator="{ props }">
          <v-list-item v-bind="props" link :prepend-icon="mdiDatabaseSearch" :title="$t('menuExplore')" />
        </template>

        <v-list-item link :active="isActive(Pages.germplasm.path)" :to="Pages.germplasm.path" :prepend-icon="mdiSprout" v-if="Pages.isAvailable(Pages.germplasm)" :title="$t('menuGermplasm')"><template #append><v-chip :disabled="badgeCounts?.germplasm === 0" size="small">{{ formatBadge(badgeCounts?.germplasm) }}</v-chip></template></v-list-item>
        <v-list-item link :active="isActive(Pages.taxonomies.path)" :to="Pages.taxonomies.path" :prepend-icon="mdiLan" v-if="Pages.isAvailable(Pages.taxonomies)" :title="$t('menuTaxonomies')"><template #append><v-chip :disabled="badgeCounts?.taxonomies === 0" size="small">{{ formatBadge(badgeCounts?.taxonomies) }}</v-chip></template></v-list-item>

        <v-list-group value="pedigrees">
          <template #activator="{ props }">
            <v-list-item v-bind="props" link :prepend-icon="mdiGraph" :title="$t('menuPedigreeData')" />
          </template>

          <v-list-item link :to="Pages.pedigrees.path" v-if="Pages.isAvailable(Pages.pedigrees)" :title="$t('menuPedigrees')">
            <template #prepend><v-icon :icon="mdiPeriodicTable" class="mdi-rotate-90" /></template>
            <template #append><v-chip :disabled="badgeCounts?.pedigreeDefinitions === 0" size="small">{{ formatBadge(badgeCounts?.pedigreeDefinitions) }}</v-chip></template>
          </v-list-item>
          <v-list-item link :active="route.path === Pages.getPath(Pages.exportType, 'pedigree') || route.meta.navGroup === 'pedigree'" :to="Pages.getPath(Pages.exportType, 'pedigree')" :prepend-icon="mdiFamilyTree" v-if="Pages.isAvailable(Pages.exportPedigrees)" :title="$t('menuPedigreeDataExport')"><template #append><v-chip :disabled="badgeCounts?.datasetsPedigree === 0" size="small">{{ formatBadge(badgeCounts?.datasetsPedigree) }}</v-chip></template></v-list-item>
        </v-list-group>

        <v-list-group value="trials">
          <template #activator="{ props }">
            <v-list-item v-bind="props" link :prepend-icon="mdiTagMultiple" :title="$t('menuTrialsData')" />
          </template>

          <v-list-item link :to="Pages.trialsOverview.path" :prepend-icon="mdiLandFields" v-if="Pages.isAvailable(Pages.trialsOverview)" :title="$t('menuTrialsOverview')" />
          <v-list-item link :to="Pages.traits.path" :prepend-icon="mdiTagTextOutline" v-if="Pages.isAvailable(Pages.traits)" :title="$t('menuTrialsTraits')"><template #append><v-chip :disabled="badgeCounts?.traits === 0" size="small">{{ formatBadge(badgeCounts?.traits) }}</v-chip></template></v-list-item>
          <v-list-item link :active="route.path === Pages.getPath(Pages.exportType, 'trials') || route.meta.navGroup === 'trials'" :to="Pages.getPath(Pages.exportType, 'trials')" :prepend-icon="mdiShovel" v-if="Pages.isAvailable(Pages.exportTraits)" :title="$t('menuTrialsDataExport')"><template #append><v-chip :disabled="badgeCounts?.datasetsTrials === 0" size="small">{{ formatBadge(badgeCounts?.datasetsTrials) }}</v-chip></template></v-list-item>
        </v-list-group>

        <v-list-group value="genotypes">
          <template #activator="{ props }">
            <v-list-item v-bind="props" link :prepend-icon="mdiDna" :title="$t('menuGenotypicData')" />
          </template>

          <v-list-item link :to="Pages.genotypeOverview.path" :prepend-icon="mdiViewDashboard" v-if="Pages.isAvailable(Pages.genotypeOverview)" :title="$t('menuGenotypicOverview')" />
          <v-list-item link :to="Pages.markers.path" v-if="Pages.isAvailable(Pages.markers)" :title="$t('menuGenotypicMarkers')">
            <template #prepend><v-icon :icon="mdiFormatIndentIncrease" class="mdi-rotate-90" /></template>
            <template #append><v-chip :disabled="badgeCounts?.markers === 0" size="small">{{ formatBadge(badgeCounts?.markers) }}</v-chip></template>
          </v-list-item>
          <v-list-item link :to="Pages.maps.path" v-if="Pages.isAvailable(Pages.maps)" :title="$t('menuGenotypicMaps')">
            <template #prepend><v-icon :icon="mdiReorderVertical" /></template>
            <template #append><v-chip :disabled="badgeCounts?.maps === 0" size="small">{{ formatBadge(badgeCounts?.maps) }}</v-chip></template>
          </v-list-item>
          <v-list-item link :active="route.path === Pages.getPath(Pages.exportType, 'genotype') || route.meta.navGroup === 'genotype'" :to="Pages.getPath(Pages.exportType, 'genotype')" :prepend-icon="mdiDna" v-if="Pages.isAvailable(Pages.exportGenotypes)" :title="$t('menuGenotypicDataExport')"><template #append><v-chip :disabled="badgeCounts?.datasetsGenotype === 0" size="small">{{ formatBadge(badgeCounts?.datasetsGenotype) }}</v-chip></template></v-list-item>
        </v-list-group>

        <v-list-group value="geography">
          <template #activator="{ props }">
            <v-list-item v-bind="props" link :prepend-icon="mdiEarth" :title="$t('menuGeography')" />
          </template>

          <v-list-item link :to="Pages.locations.path" :prepend-icon="mdiMap" v-if="Pages.isAvailable(Pages.locations)" :title="$t('menuLocations')"><template #append><v-chip :disabled="badgeCounts?.locations === 0" size="small">{{ formatBadge(badgeCounts?.locations) }}</v-chip></template></v-list-item>
          <v-list-item link :to="Pages.geographicSearch.path" :prepend-icon="mdiMapSearch" v-if="Pages.isAvailable(Pages.geographicSearch)" :title="$t('menuGeographicSearch')" />
        </v-list-group>

        <v-list-group value="climate">
          <template #activator="{ props }">
            <v-list-item v-bind="props" link :prepend-icon="mdiWeatherSnowyRainy" :title="$t('menuClimateData')" />
          </template>

          <v-list-item link :to="Pages.climateOverview.path" :prepend-icon="mdiEarth" v-if="Pages.isAvailable(Pages.climateOverview)" :title="$t('menuClimateOverview')" />
          <v-list-item link :to="Pages.climates.path" :prepend-icon="mdiWeatherSnowyRainy" v-if="Pages.isAvailable(Pages.climates)" :title="$t('menuClimateClimates')"><template #append><v-chip :disabled="badgeCounts?.climates === 0" size="small">{{ formatBadge(badgeCounts?.climates) }}</v-chip></template></v-list-item>
          <v-list-item link :active="route.path === Pages.getPath(Pages.exportType, 'climate') || route.meta.navGroup === 'climate'" :to="Pages.getPath(Pages.exportType, 'climate')" :prepend-icon="mdiChartSankey" v-if="Pages.isAvailable(Pages.exportClimates)" :title="$t('menuClimateDataExport')"><template #append><v-chip :disabled="badgeCounts?.datasetsClimate === 0" size="small">{{ formatBadge(badgeCounts?.datasetsClimate) }}</v-chip></template></v-list-item>
        </v-list-group>

        <v-list-item link :to="Pages.datasets.path" :prepend-icon="mdiDatabase" v-if="Pages.isAvailable(Pages.datasets)" :title="$t('menuDatasets')"><template #append><v-chip :disabled="badgeCounts?.datasets === 0" size="small">{{ formatBadge(badgeCounts?.datasets) }}</v-chip></template></v-list-item>
        <v-list-item link :to="Pages.experiments.path" :prepend-icon="mdiFolderTable" v-if="Pages.isAvailable(Pages.experiments)" :title="$t('menuExperiments')"><template #append><v-chip :disabled="badgeCounts?.experiments === 0" size="small">{{ formatBadge(badgeCounts?.experiments) }}</v-chip></template></v-list-item>
        <v-list-item link :to="Pages.dataResources.path" :prepend-icon="mdiFileDownload" v-if="Pages.isAvailable(Pages.dataResources)" :title="$t('menuDataResources')"><template #append><v-chip :disabled="badgeCounts?.fileresources === 0" size="small">{{ formatBadge(badgeCounts?.fileresources) }}</v-chip></template></v-list-item>
        <v-list-item link :to="Pages.stories.path" :prepend-icon="mdiBookOpenPageVariant" v-if="Pages.isAvailable(Pages.stories)" :title="$t('menuDataStories')"><template #append><v-chip :disabled="badgeCounts?.dataStories === 0" size="small">{{ formatBadge(badgeCounts?.dataStories) }}</v-chip></template></v-list-item>
        <v-list-item link :to="Pages.statistics.path" :prepend-icon="mdiChartAreaspline" v-if="Pages.isAvailable(Pages.statistics)" :title="$t('menuDataStatistics')" />
      </v-list-group>

      <v-list-item link :to="Pages.publications.path" :prepend-icon="mdiNewspaperVariant" v-if="Pages.isAvailable(Pages.publications)" :title="$t('menuPublications')"><template #append><v-chip :disabled="badgeCounts?.publications === 0" size="small">{{ formatBadge(badgeCounts?.publications) }}</v-chip></template></v-list-item>
      <v-list-item link :to="Pages.images.path" :prepend-icon="mdiImageMultiple" v-if="Pages.isAvailable(Pages.images)" :title="$t('menuImages')"><template #append><v-chip :disabled="badgeCounts?.images === 0" size="small">{{ formatBadge(badgeCounts?.images) }}</v-chip></template></v-list-item>
      <v-list-item link :to="Pages.groups.path" :prepend-icon="mdiGroup" v-if="Pages.isAvailable(Pages.groups)" :title="$t('menuGroups')"><template #append><v-chip :disabled="badgeCounts?.groups === 0" size="small">{{ formatBadge(badgeCounts?.groups) }}</v-chip></template></v-list-item>

      <v-list-group value="about">
        <template #activator="{ props }">
          <v-list-item v-bind="props" link :prepend-icon="mdiInformation" :title="$t('menuAbout')" />
        </template>

        <v-list-item link :to="Pages.aboutProject.path" :prepend-icon="mdiInformationOutline" v-if="Pages.isAvailable(Pages.aboutProject)" :title="$t('menuAboutProject')" />
        <v-list-item link :to="Pages.aboutGerminate.path" prepend-icon="$germinate" :title="$t('menuAboutGerminate')" />
        <v-list-item link :to="Pages.aboutExportFormats.path" :prepend-icon="mdiApplicationBrackets" v-if="Pages.isAvailable(Pages.aboutExportFormats)" :title="$t('menuAboutExportFormat')" />
        <v-list-item link :to="Pages.aboutCookies.path" :prepend-icon="mdiCookie" v-if="Pages.isAvailable(Pages.aboutCookies)" :title="$t('menuAboutCookies')" />
      </v-list-group>

      <v-list-group value="admin" v-if="store.storeUserIsDataCurator">
        <template #activator="{ props }">
          <v-list-item v-bind="props" base-color="warning" link :prepend-icon="mdiTune" :title="$t('dropdownUserSettingsAdvancedSettings')" />
        </template>

        <template v-if="store.storeUserIsAdmin">
          <v-list-item link :to="Pages.germinateSettings.path" :prepend-icon="mdiCog" v-if="Pages.isAvailable(Pages.germinateSettings)" :title="$t('dropdownUserSettingsGerminateSettings')" />
          <v-list-item link :to="Pages.backup.path" :prepend-icon="mdiBackupRestore" v-if="Pages.isAvailable(Pages.backup)" :title="$t('dropdownUserSettingsBackup')" />
          <v-list-item link :to="Pages.userPermissions.path" :prepend-icon="mdiAccountKey" v-if="Pages.isAvailable(Pages.userPermissions)" :title="$t('dropdownUserSettingsUserPermissions')" />
        </template>

        <v-list-item link :to="Pages.importUpload.path" :prepend-icon="mdiUpload" v-if="Pages.isAvailable(Pages.importUpload)" :title="$t('dropdownUserSettingsDataUpload')" />

        <v-list-group value="cleaning">
          <template #activator="{ props }">
            <v-list-item v-bind="props" link :prepend-icon="mdiMonitorShimmer" :title="$t('dropdownUserSettingsDataCleaning')" />
          </template>

          <v-list-item link :to="Pages.germplasmUnifier.path" :prepend-icon="mdiSetMerge" v-if="Pages.isAvailable(Pages.germplasmUnifier)" :title="$t('dropdownUserSettingsGermplasmUnifier')" />
          <v-list-item link :to="Pages.traitUnifier.path" :prepend-icon="mdiSetMerge" v-if="Pages.isAvailable(Pages.traitUnifier)" :title="$t('dropdownUserSettingsTraitUnifier')" />
          <v-list-item link :to="Pages.germplasmMatch.path" :prepend-icon="mdiTextSearch" v-if="Pages.isAvailable(Pages.germplasmMatch)" :title="$t('dropdownUserSettingsGermplasmMatchSearch')" />
        </v-list-group>
      </v-list-group>

      <v-list-item class="pa-5" v-if="logoVisible">
        <v-img :src="store.storeBaseUrl + 'image/src-svg/logo.svg'" alt="Project logo" />
      </v-list-item>
    </v-list>

    <template #append v-if="$vuetify.display.lgAndUp">
      <v-list-item base-color="muted" active @click="toggleRail()" :prepend-icon="logoVisible ? undefined : forceRailIcon">
        <div class="d-flex justify-center align-center" v-if="logoVisible">
          <v-icon :icon="forceRailIcon" />
        </div>
      </v-list-item>
    </template>
  </v-navigation-drawer>
</template>

<script setup lang="ts">
  import { Pages } from '@/plugins/pages'
  import { apiGetOverviewStats } from '@/plugins/api/stats'
  import { getNumberWithSuffix } from '@/plugins/util/formatting'
  import { germinateVersion } from '@/plugins/util'
  import { useDisplay } from 'vuetify'
  import type { OverviewStats } from '@/plugins/types/germinate'

  import emitter from 'tiny-emitter/instance'
  import { mdiApplicationBrackets, mdiArrowCollapseLeft, mdiArrowCollapseRight, mdiBookOpenPageVariant, mdiChartAreaspline, mdiChartSankey, mdiClipboardList, mdiDatabase, mdiDna, mdiEarth, mdiFamilyTree, mdiFileDownload, mdiFolderTable, mdiFormatIndentIncrease, mdiGraph, mdiGroup, mdiDatabaseSearch, mdiHome, mdiImageMultiple, mdiInformation, mdiInformationOutline, mdiLan, mdiLandFields, mdiMap, mdiMapSearch, mdiNewspaperVariant, mdiPeriodicTable, mdiReorderVertical, mdiMagnify, mdiShovel, mdiSprout, mdiTagMultiple, mdiTagTextOutline, mdiViewDashboard, mdiWeatherSnowyRainy, mdiCookie, mdiArrowRight, mdiCog, mdiTune, mdiUpload, mdiAccountKey, mdiBackupRestore, mdiMonitorShimmer, mdiSetMerge, mdiTextSearch } from '@mdi/js'

  const { name, lgAndUp, mdAndDown } = useDisplay()
  const store = useCoreStore()
  const railVisible = ref(true)
  const forcedRail = ref(false)
  const searchVisible = ref(false)
  const searchTerm = ref()
  const badgeCounts = ref<OverviewStats>()

  const route = useRoute()
  const router = useRouter()

  const searchBox = useTemplateRef('searchBox')

  watch(searchVisible, async newValue => {
    if (!newValue) {
      searchTerm.value = undefined
    }
  })

  function triggerSearch () {
    const search = (searchTerm.value ?? '').trim()
    console.log('search', search)
    if (search.length > 0) {
      router.push(Pages.getPath(Pages.searchQuery, search))

      searchBox.value?.blur()
    }
  }

  function isActive (item: string) {
    return route.path === item || route.path.startsWith(item + '/')
  }

  function formatBadge (value: number | undefined) {
    if (value === undefined || value === null) {
      return '0'
    } else {
      return getNumberWithSuffix(value, 1)
    }
  }

  const forceRailIcon = computed(() => {
    return forcedRail.value ? mdiArrowCollapseRight : mdiArrowCollapseLeft
  })

  const logoVisible = computed(() => {
    if (forcedRail.value) {
      return !railVisible.value
    } else {
      return lgAndUp.value || !railVisible.value
    }
  })

  const navbarWidth = computed(() => {
    switch (name.value) {
      case 'xs': return 250
      case 'sm':
      case 'md':
      case 'lg':
        return 300
      default:
        return 350
    }
  })

  onBeforeMount(() => updateStats())

  function toggleSearch (value: boolean, e?: Event) {
    // Prevent default behavior of the event
    e?.preventDefault()
    e?.stopPropagation()
    searchVisible.value = value
  }

  function updateStats () {
    apiGetOverviewStats(store.storeSelectedProjects, (result: OverviewStats) => {
      badgeCounts.value = result
    })
  }

  function toggleRail () {
    forcedRail.value = !forcedRail.value
    store.setMainNavHidden(forcedRail.value)
  }

  watch(() => store.storeSelectedProjects, async () => updateStats())

  onMounted(() => {
    emitter.on('update-sidebar-menu', updateStats)
    railVisible.value = store.storeMainNavHidden === true ? true : mdAndDown.value || forcedRail.value
    forcedRail.value = store.storeMainNavHidden === true
    // console.log(store.storeMainNavHidden)
    // forcedRail.value = store.storeMainNavHidden === true ? false : (mdAndDown.value || forcedRail.value)
    // console.log(forcedRail.value)
  })
  onBeforeUnmount(() => emitter.off('update-sidebar-menu', updateStats))
</script>

<style>
/* Hide empty groups due to hidden pagess */
.main-nav .v-list-group--prepend:has(> .v-list-group__items:empty) {
  display: none;
}

.main-nav .v-list-group__items .v-list-item {
  padding-inline-start: calc(0px + var(--indent-padding)) !important;
}

.crop-image .v-avatar {
  border-radius: 0;
}
</style>

<style scoped>
/* Target the internal input and placeholder elements */
.search-input-wrapper :deep(.v-field__input),
.search-input-wrapper :deep(.v-field__input::placeholder) {
  font-size: 1rem;
  font-weight: 400;
  letter-spacing: 0.03125em;
  line-height: 1.5;
  opacity: 1; /* Ensures placeholder matches text color opacity */
}

/* Deep selector to match Vuetify's compact list item inner text padding */
.search-input-wrapper :deep(.v-field__field) {
  padding-inline-start: 26px;
}

.py-05 {
  padding-top: 2px;
  padding-bottom: 2px;
}
</style>
