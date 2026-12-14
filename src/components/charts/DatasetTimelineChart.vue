<template>
  <BaseChart
    title="modalTitleDatasetTimeline"
    :header-icon="mdiCalendarExpandHorizontal"
    :chart-id="id"
    v-model:interactive="interactive"
    :can-download="canDownload"
    @force-redraw="redraw"
    filename="dataset-timeline"
    ref="baseChart"
  >
    <template #chart-content>
      <div :id="id" ref="timeframeChart" />
    </template>
  </BaseChart>
</template>

<script setup lang="ts">
  import { mdiCalendarExpandHorizontal } from '@mdi/js'
  import { useI18n } from 'vue-i18n'

  import Plotly from 'plotly.js/lib/core'
  import scatter from 'plotly.js/lib/scatter'
  import type { ViewTableDatasets } from '@/plugins/types/germinate'
  import { DEFAULT_PLOTLY_CONFIG, getId } from '@/plugins/util'
  import { toLocalDateString, truncateAfterChars } from '@/plugins/util/formatting'
  import { getColor } from '@/plugins/util/colors'
  import bar from 'plotly.js/lib/bar'

  // Only register the chart types we're actually using to reduce the final bundle size
  Plotly.register([
    scatter,
  ])

  const compProps = defineProps<{
    datasets: ViewTableDatasets[]
  }>()

  const store = useCoreStore()
  const { t } = useI18n()

  const id = ref('trait-timeline' + getId())
  const interactive = ref(false)
  const canDownload = ref(false)
  const timeframeChart = useTemplateRef('timeframeChart')
  const baseChart = useTemplateRef('baseChart')

  function redraw () {
    canDownload.value = false

    if (timeframeChart.value) {
      try {
        Plotly.purge(timeframeChart.value)
      } catch {
        // Do nothing here, this might fail on first run
      }

      const startValues = compProps.datasets.map(d => d.startDate)
      const endValues = compProps.datasets.map(d => d.endDate)

      const start = {
        x: startValues,
        y: compProps.datasets.map((d, i) => i),
        mode: 'markers',
        type: 'scatter',
        name: '',
        marker: {
          color: '#079992',
          symbol: 'circle',
          size: 16,
        },
      }

      const end = {
        x: endValues,
        y: compProps.datasets.map((d, i) => i),
        mode: 'markers',
        type: 'scatter',
        name: '',
        marker: {
          color: '#eb2f06',
          symbol: 'circle',
          size: 16,
        },
      }

      const data = [start, end]

      const layout = {
        hovermode: 'y unified',
        showlegend: false,
        dragmode: false as const,
        margin: { autoexpand: true, l: 150 },
        autosize: true,
        height: (25 * compProps.datasets.length) + 200,
        paper_bgcolor: 'transparent',
        plot_bgcolor: 'transparent',
        hoverlabel: {
          bgcolor: store.storeIsDarkMode ? '#ecf0f1' : '#2c3e50',
          font: {
            color: store.storeIsDarkMode ? '#2c3e50' : '#ecf0f1',
          },
        },
        xaxis: {
          title: { text: t('widgetChartDatasetTimelineAxisTitleTime'), font: { color: store.storeIsDarkMode ? 'white' : 'black' } },
          tickfont: { color: store.storeIsDarkMode ? 'white' : 'black' },
          fixedrange: !interactive.value,
        },
        yaxis: {
          // title: { text: t('widgetChartDatasetTimelineAxisTitleDataset'), font: { color: store.storeIsDarkMode ? 'white' : 'black' } },
          tickfont: { color: store.storeIsDarkMode ? 'white' : 'black' },
          zeroline: false,
          tickmode: 'array',
          ticktext: compProps.datasets.map(t => truncateAfterChars(t.datasetName ?? '', 30)),
          tickvals: compProps.datasets.map((d, i) => i),
          fixedrange: !interactive.value,
        },
        shapes: [{
          type: 'line' as const,
          yref: 'paper' as const,
          x0: toLocalDateString(new Date()),
          y0: 0,
          x1: toLocalDateString(new Date()),
          y1: 1,
          line: {
            color: store.storeIsDarkMode ? '#ecf0f1' : '#2c3e50',
            width: 1.5,
            dash: 'dot' as const,
          },
        }, ...compProps.datasets.map((d, i) => {
          if (startValues[i] && endValues[i]) {
            return {
              layer: 'between',
              type: 'line',
              x0: startValues[i],
              x1: endValues[i],
              y0: i,
              y1: i,
              line: {
                color: getColor(i),
                width: 6,
              },
            }
          } else {
            return undefined
          }
        })],
        annotations: [{
          type: 'line' as const,
          yref: 'paper' as const,
          x: toLocalDateString(new Date()),
          y: 1.2,
          showarrow: false,
          text: t('widgetChartDatasetTimelineToday'),
          font: {
            color: store.storeIsDarkMode ? '#ecf0f1' : '#2c3e50',
          },
          arrowcolor: store.storeIsDarkMode ? '#ecf0f1' : '#2c3e50',
        }],
      }

      // @ts-ignore
      Plotly.react(timeframeChart.value, data, layout, DEFAULT_PLOTLY_CONFIG).then(() => {
        canDownload.value = true
      })
    }
  }

  onMounted(() => {
    // Only register the chart types we're actually using to reduce the final bundle size
    baseChart.value?.register([
      bar,
    ])

    redraw()
  })
</script>
