// Utilidades: formato, fechas, escape y avisos

export const MONEDA = import.meta.env.VITE_MONEDA || 'COP'
export const fmt = new Intl.NumberFormat('es', { style: 'currency', currency: MONEDA })
export const fmtCorto = new Intl.NumberFormat('es', {
  style: 'currency',
  currency: MONEDA,
  notation: 'compact',
  maximumFractionDigits: 1,
})
export const pct = (v) => `${Math.round(v * 100)}%`

export const PALETA = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647']
export const colorSeguro = (c) => (/^#[0-9a-f]{6}$/i.test(c || '') ? c : '#8a8f98')

export function esc(t = '') {
  return String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
}

// ---- Fechas (siempre como texto YYYY-MM-DD en hora local) ----
export const hoy = () => new Date().toLocaleDateString('en-CA')
export const mesActual = () => hoy().slice(0, 7)

export function sumarMeses(ym, n) {
  const [a, m] = ym.split('-').map(Number)
  const d = new Date(a, m - 1 + n, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}
export const inicioMes = (ym) => `${ym}-01`
export const finMesExclusivo = (ym) => inicioMes(sumarMeses(ym, 1))
export function diasDelMes(ym) {
  const [a, m] = ym.split('-').map(Number)
  return new Date(a, m, 0).getDate()
}
export const fechaConDia = (ym, dia) => `${ym}-${String(Math.min(dia, diasDelMes(ym))).padStart(2, '0')}`

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
const MESES_LARGOS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
export const nombreMesCorto = (ym) => `${MESES[+ym.slice(5, 7) - 1]} ${ym.slice(2, 4)}`
export const nombreMes = (ym) => `${MESES_LARGOS[+ym.slice(5, 7) - 1]} ${ym.slice(0, 4)}`
export const fechaCorta = (f) => `${+f.slice(8, 10)} ${MESES[+f.slice(5, 7) - 1]}`
export const fechaLarga = (f) => `${+f.slice(8, 10)} ${MESES[+f.slice(5, 7) - 1]} ${f.slice(0, 4)}`

export function mesesEntre(desde, hasta) {
  const [a1, m1] = desde.split('-').map(Number)
  const [a2, m2] = hasta.split('-').map(Number)
  return (a2 - a1) * 12 + (m2 - m1)
}

// ---- Avisos ----
let toastTimer
export function toast(msg, error = false) {
  const t = document.getElementById('toast')
  t.textContent = msg
  t.className = error ? 'error' : ''
  t.hidden = false
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => (t.hidden = true), error ? 5000 : 2500)
}

// Botón de borrar en dos pasos (sin confirm() del navegador)
export function confirmarClick(btn, accion) {
  if (btn.dataset.armado) {
    btn.disabled = true
    return Promise.resolve()
      .then(accion)
      .catch((e) => {
        btn.disabled = false
        toast(e.message, true)
      })
  }
  const original = btn.textContent
  btn.dataset.armado = '1'
  btn.textContent = '¿Seguro?'
  btn.classList.add('peligro')
  setTimeout(() => {
    delete btn.dataset.armado
    btn.textContent = original
    btn.classList.remove('peligro')
  }, 3000)
}

export function descargarCSV(nombre, filas) {
  const celda = (v) => {
    const s = String(v ?? '')
    return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  const csv = '﻿' + filas.map((f) => f.map(celda).join(';')).join('\r\n')
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
  const a = Object.assign(document.createElement('a'), { href: url, download: nombre })
  a.click()
  URL.revokeObjectURL(url)
}
