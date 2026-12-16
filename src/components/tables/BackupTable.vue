<template>
  <div>
    <!-- @vue-generic {import('@/plugins/types/germinate').BackupResult} -->
    <BaseTable
      ref="baseTable"
      :headers="headers"
      :sort-by="[{ key: 'timestamp', order: 'desc' }]"
      supports-grid-cards
      item-key="id"
      table-key="backups"
      :header-icon="mdiDatabaseImport"
      :header-title="$t('pageBackupTitle')"
      v-bind="{ ...$attrs, ...compProps }"
    >
      <template #item.filesize="{ item }">
        <v-chip label :prepend-icon="mdiFileCabinet" :text="getNumberWithSuffix(item.filesize, 2, 1024)" />
      </template>

      <template #item.germinateVersion="{ item }">
        <v-chip :prepend-icon="mdiTag" label :text="`v${item.germinateVersion}`" />
      </template>

      <template #item.type="{ item }">
        <v-chip label :color="backupTypes[item.type].color" :text="backupTypes[item.type].title" :prepend-icon="backupTypes[item.type].icon" />
      </template>

      <template #item.actions="{ item }">
        <v-btn class="mx-1" color="primary" :prepend-icon="mdiDownload" variant="tonal" :text="$t('buttonDownload')" href="#" @click.prevent="downloadBackup(item)" />

        <v-btn class="mx-1" color="error" :prepend-icon="mdiDelete" variant="tonal" :text="$t('buttonDelete')" @click="deleteBackup(item)" />
      </template>

      <template #card-item="{ item }">
        <v-card class="flex-grow-1 d-flex justify-space-between flex-column text-wrap" :title="backupTypes[item.type].title" :subtitle="backupTypes[item.type].text">
          <template #prepend>
            <v-icon :icon="backupTypes[item.type].icon" :color="backupTypes[item.type].color" />
          </template>
          <div class="d-flex flex-column">
            <v-list slim>
              <v-list-item :prepend-icon="mdiCalendar" :title="new Date(item.timestamp).toLocaleDateString()" v-if="item.timestamp" />
              <v-list-item :prepend-icon="mdiTag" :title="`v${item.germinateVersion}`" />
              <v-list-item :prepend-icon="mdiFileCabinet" :title="getNumberWithSuffix(item.filesize, 2, 1024)" />
            </v-list>
          </div>

          <template #actions>
            <v-btn
              color="primary"
              href="#"
              @click.prevent="downloadBackup(item)"
              :prepend-icon="mdiDownload"
              :text="$t('buttonDownload')"
            />
            <v-spacer />
            <v-btn
              color="error"
              :prepend-icon="mdiDelete"
              @click="deleteBackup(item)"
              :text="$t('buttonDelete')"
            />
          </template>
        </v-card>
      </template>

      <!-- Pass on all named slots -->
      <template v-for="slot in Object.keys($slots)" #[slot]="slotProps">
        <slot :name="slot" v-bind="slotProps" />
      </template>
    </BaseTable>
  </div>
</template>

<script setup lang="ts">
  import BaseTable from '@/components/tables/BaseTable.vue'

  import type { ExtendedDataTableHeader } from '@/plugins/types/client'
  import type { BackupResult } from '@/plugins/types/germinate'
  import { getNumberWithSuffix } from '@/plugins/util/formatting'
  import { getTemplateColor } from '@/plugins/util/colors'

  import emitter from 'tiny-emitter/instance'
  import { mdiCalendar, mdiDatabaseClock, mdiDatabaseEdit, mdiDatabaseImport, mdiDatabaseSync, mdiDelete, mdiDownload, mdiFileCabinet, mdiTag } from '@mdi/js'
  import { apiDeleteBackup, apiGetBackupDownloadToken } from '@/plugins/api/backup'
  import type { BaseTableProps } from '@/plugins/types/BaseTableProps'

  const compProps = defineProps<Pick<BaseTableProps<BackupResult>, 'getData' | 'getIds' | 'download' | 'filterOn' | 'selectionType' | 'displayType' | 'headerIconColor'>>()

  const baseTable = useTemplateRef('baseTable')
  const { t } = useI18n()
  const store = useCoreStore()

  interface BackupType {
    title: string
    text: string
    icon: string
    color: string
  }

  const backupTypes: ComputedRef<{ [key: string]: BackupType }> = computed(() => {
    return {
      PERIODICAL: {
        title: t('pageBackupTypePeriodicalTitle'),
        text: t('pageBackupTypePeriodicalText'),
        icon: mdiDatabaseClock,
        color: getTemplateColor(0),
      },
      UPDATE: {
        title: t('pageBackupTypeUpdateTitle'),
        text: t('pageBackupTypeUpdateText'),
        icon: mdiDatabaseSync,
        color: getTemplateColor(1),
      },
      MANUAL: {
        title: t('pageBackupTypeManualTitle'),
        text: t('pageBackupTypeManualText'),
        icon: mdiDatabaseEdit,
        color: getTemplateColor(2),
      },
    }
  })

  // @ts-ignore
  const headers: ComputedRef<ExtendedDataTableHeader[]> = computed(() => {
    const headers = [{
      key: 'filename',
      title: t('tableColumnBackupFilename'),
      dataType: 'string',
    }, {
      key: 'germinateVersion',
      title: t('tableColumnBackupGerminateVersion'),
      dataType: 'string',
    }, {
      key: 'type',
      title: t('tableColumnBackupType'),
      dataType: 'string',
    }, {
      key: 'filesize',
      title: t('tableColumnBackupFilesize'),
      dataType: 'float',
    }, {
      key: 'timestamp',
      dataType: 'date',
      title: t('tableColumnBackupCreatedOn'),
      value: (value: BackupResult) => value.timestamp ? new Date(value.timestamp).toLocaleDateString() : undefined,
    }, {
      key: 'actions',
      visibleInFilter: false,
      title: '',
      dataType: undefined,
    }]

    return headers
  })

  function downloadBackup (backup: BackupResult) {
    apiGetBackupDownloadToken(backup.filename, result => {
      const link = document.createElement('a')
      link.href = `${store.storeBaseUrl}download/?token=${result}`
      link.download = backup.filename
      document.body.appendChild(link)
      link.click()
      link.remove()
    })
  }

  function deleteBackup (item: BackupResult) {
    emitter.emit('show-confirm', {
      title: t('modalTitleConfirm'),
      message: t('modalTitleSure'),
      okTitle: t('genericYes'),
      cancelTitle: t('genericNo'),
      okVariant: 'error',
      callback: (result: boolean) => {
        if (result === true) {
          apiDeleteBackup(item, () => {
            baseTable.value?.refresh()
          }, {
            codes: [404],
            callback: () => {
              // Do nothing here, it just means there is nothing to delete
            },
          })
        }
      },
    })
  }

  defineExpose({
    refresh: (readFilter?: boolean) => baseTable.value?.refresh({ readFilter }),
    getSelection: () => baseTable.value?.getSelection(),
  })
</script>

<style scoped>
</style>
