// Gráfico de barras: ingresos vs gastos por mes
import { Chart, BarController, BarElement, CategoryScale, LinearScale, Tooltip, Legend } from 'chart.js'
import { fmt, fmtCorto } from './util.js'

Chart.register(BarController, BarElement, CategoryScale, LinearScale, Tooltip, Legend)

let actual
const css = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim()

export function graficoTendencia(canvas, etiquetas, ingresos, gastos) {
  actual?.destroy()
  if (!canvas) return
  const texto = css('--muted')
  const barra = { borderRadius: { topLeft: 4, topRight: 4 }, borderSkipped: 'bottom', maxBarThickness: 22 }
  actual = new Chart(canvas, {
    type: 'bar',
    data: {
      labels: etiquetas,
      datasets: [
        { label: 'Ingresos', data: ingresos, backgroundColor: css('--serie-1'), ...barra },
        { label: 'Gastos', data: gastos, backgroundColor: css('--serie-2'), ...barra },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: 300 },
      interaction: { mode: 'index', intersect: false },
      datasets: { bar: { categoryPercentage: 0.7, barPercentage: 0.85 } },
      plugins: {
        legend: {
          position: 'top',
          align: 'start',
          labels: { color: css('--text'), boxWidth: 10, boxHeight: 10, useBorderRadius: true, borderRadius: 2, padding: 14 },
        },
        tooltip: {
          backgroundColor: css('--card'),
          titleColor: css('--text'),
          bodyColor: css('--text'),
          footerColor: css('--text'),
          borderColor: css('--border'),
          borderWidth: 1,
          padding: 10,
          boxPadding: 4,
          callbacks: {
            label: (c) => ` ${c.dataset.label}: ${fmt.format(c.parsed.y)}`,
            footer: (items) => {
              const i = items[0].dataIndex
              return `Balance: ${fmt.format(ingresos[i] - gastos[i])}`
            },
          },
        },
      },
      scales: {
        x: { grid: { display: false }, border: { color: css('--border') }, ticks: { color: texto } },
        y: {
          beginAtZero: true,
          grid: { color: css('--border') },
          border: { display: false },
          ticks: { color: texto, maxTicksLimit: 5, callback: (v) => fmtCorto.format(v) },
        },
      },
    },
  })
}
