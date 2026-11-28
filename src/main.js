import { supabase } from './supabase.js'
import { db, asegurarCategorias, generarRecurrentes } from './db.js'
import { abrirForm, elegir } from './form.js'
import { abrirRapido } from './rapido.js'
import { graficoTendencia } from './grafico.js'
import {
  fmt, pct, esc, colorSeguro, PALETA, hoy, mesActual, sumarMeses, inicioMes, finMesExclusivo,
  nombreMes, nombreMesCorto, fechaCorta, fechaLarga, mesesEntre, toast, confirmarClick, descargarCSV,
} from './util.js'

const $ = (s) => document.querySelector(s)
const contenido = $('#contenido')
const filtroMes = $('#filtro-mes')

const S = {
  usuario: null,
  mes: mesActual(),
  categorias: [],
  presupuestos: [],
  recurrentes: [],
  metas: [],
  filtros: { periodo: 'mes', tipo: '', categoria: '', texto: '' },
}

const colorCat = (nombre, tipo) =>
  colorSeguro(S.categorias.find((c) => c.nombre === nombre && (!tipo || c.tipo === tipo))?.color)
const punto = (nombre, tipo) => `<span class="punto" style="background:${colorCat(nombre, tipo)}"></span>`
const suma = (movs, tipo) => movs.filter((m) => m.tipo === tipo).reduce((s, m) => s + Number(m.monto), 0)

// ======================= Autenticación =======================
const formAuth = $('#form-auth')
if (import.meta.env.VITE_PERMITIR_REGISTRO === 'false') formAuth.querySelector('[data-accion=registrar]').remove()
let accionAuth = 'entrar'
formAuth.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => (accionAuth = b.dataset.accion)))

formAuth.addEventListener('submit', async (e) => {
  e.preventDefault()
  const { email, password } = Object.fromEntries(new FormData(formAuth))
  const msg = $('#auth-msg')
  msg.textContent = 'Procesando…'
  const { data, error } =
    accionAuth === 'registrar'
      ? await supabase.auth.signUp({ email, password, options: { emailRedirectTo: location.origin + location.pathname } })
      : await supabase.auth.signInWithPassword({ email, password })
  if (error) return (msg.textContent = traducirError(error.message))
  msg.textContent = accionAuth === 'registrar' && !data.session ? 'Cuenta creada. Revisa tu correo para confirmarla.' : ''
})

function traducirError(m) {
  if (/invalid login/i.test(m)) return 'Correo o contraseña incorrectos.'
  if (/signups not allowed/i.test(m)) return 'El registro de cuentas nuevas está desactivado.'
  if (/email not confirmed/i.test(m)) return 'Confirma tu correo antes de entrar.'
  if (/rate limit|security purposes/i.test(m)) return 'Demasiados intentos. Espera unos minutos y vuelve a intentarlo.'
  if (/should be different/i.test(m)) return 'La nueva contraseña debe ser distinta de la anterior.'
  if (/at least/i.test(m)) return 'La contraseña debe tener al menos 6 caracteres.'
  return m
}

// Recuperar contraseña: envía un enlace al correo
$('#btn-olvide').addEventListener('click', async () => {
  const email = formAuth.email.value.trim()
  const msg = $('#auth-msg')
  if (!formAuth.email.checkValidity() || !email) {
    msg.textContent = 'Escribe tu correo arriba y vuelve a pulsar “¿Olvidaste tu contraseña?”.'
    return formAuth.email.focus()
  }
  msg.textContent = 'Enviando…'
  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname })
  msg.textContent = error
    ? traducirError(error.message)
    : 'Si el correo está registrado, te llegará un enlace para crear una nueva contraseña. Revisa también spam.'
})

function formNuevaClave(titulo = 'Cambiar contraseña') {
  return abrirForm({
    titulo,
    textoBoton: 'Guardar contraseña',
    campos: [
      { name: 'clave', label: 'Nueva contraseña', type: 'password', required: true },
      { name: 'clave2', label: 'Repite la contraseña', type: 'password', required: true },
    ],
    onGuardar: async ({ clave, clave2 }) => {
      if (!clave || clave.length < 6) throw new Error('La contraseña debe tener al menos 6 caracteres.')
      if (clave !== clave2) throw new Error('Las contraseñas no coinciden.')
      const { error } = await supabase.auth.updateUser({ password: clave })
      if (error) throw new Error(traducirError(error.message))
      toast('Contraseña actualizada')
    },
  })
}

$('#btn-clave').addEventListener('click', () => formNuevaClave())
$('#btn-salir').addEventListener('click', () => supabase.auth.signOut())

supabase.auth.onAuthStateChange((evento, session) => {
  if (evento === 'PASSWORD_RECOVERY') setTimeout(() => formNuevaClave('Crea tu nueva contraseña'), 300)
  const id = session?.user?.id || null
  $('#vista-auth').hidden = !!id
  $('#vista-app').hidden = !id
  if (id === S.usuario) return
  S.usuario = id
  if (id) iniciar()
  else contenido.innerHTML = ''
})

async function iniciar() {
  contenido.innerHTML = '<p class="muted cargando">Cargando…</p>'
  try {
    const [categorias, presupuestos, recurrentes, metas] = await Promise.all([
      asegurarCategorias(),
      db.listar('presupuestos', 'categoria'),
      db.listar('recurrentes', 'dia'),
      db.listar('metas'),
    ])
    Object.assign(S, { categorias, presupuestos, recurrentes, metas })
    const n = await generarRecurrentes(S.recurrentes)
    if (n) toast(`Se registraron ${n} movimiento(s) recurrente(s).`)
  } catch (err) {
    contenido.innerHTML = `<div class="card"><p class="error-text">No se pudo cargar: ${esc(err.message)}</p>
      <p class="muted">¿Ejecutaste <code>supabase/002_robusta.sql</code> en el SQL Editor de Supabase?</p></div>`
    return
  }
  render()
}

// ======================= Navegación =======================
const VISTAS = { resumen, movimientos, presupuestos, recurrentes, metas, categorias }
const vistaActual = () => (location.hash.slice(1) in VISTAS ? location.hash.slice(1) : 'resumen')

function render() {
  if (!S.usuario) return
  const v = vistaActual()
  document.querySelectorAll('.tabs-nav a').forEach((a) => a.classList.toggle('activo', a.dataset.vista === v))
  document.body.dataset.vista = v
  contenido.onclick = null
  contenido.onkeydown = null
  if (v !== 'movimientos') S.seleccion = null
  return VISTAS[v]().catch((err) => {
    contenido.innerHTML = `<div class="card"><p class="error-text">Error: ${esc(err.message)}</p></div>`
  })
}
window.addEventListener('hashchange', render)

filtroMes.value = S.mes
filtroMes.addEventListener('change', () => {
  if (!filtroMes.value) return (filtroMes.value = S.mes)
  S.mes = filtroMes.value
  render()
})
$('#mes-prev').onclick = () => cambiarMes(-1)
$('#mes-next').onclick = () => cambiarMes(1)
function cambiarMes(n) {
  S.mes = filtroMes.value = sumarMeses(S.mes, n)
  render()
}

$('#btn-nuevo').onclick = () => formMovimiento()
$('#btn-fab').onclick = () => formMovimiento()

// ======================= Movimientos: formulario =======================
// Historial reciente para sugerencias (se cachea unos minutos)
let historialCache = { t: 0, datos: [] }
async function historialReciente() {
  if (Date.now() - historialCache.t < 120000) return historialCache.datos
  const d = new Date()
  d.setDate(d.getDate() - 150)
  try {
    const datos = await db.movimientos({ desde: d.toLocaleDateString('en-CA'), columnas: 'tipo,categoria,descripcion,monto,fecha' })
    historialCache = { t: Date.now(), datos }
  } catch {
    /* sin sugerencias si falla */
  }
  return historialCache.datos
}

let abriendo = false
async function formMovimiento(mov) {
  if (abriendo || dlgAbierto()) return
  abriendo = true
  let ultimaFecha = null
  try {
    const historial = await historialReciente()
    const n = await abrirRapido({
      categorias: S.categorias,
      historial,
      mov,
      fechaPorDefecto: S.mes === mesActual() ? hoy() : inicioMes(S.mes),
      onGuardar: async (d) => {
        if (mov) await db.actualizar('movimientos', mov.id, d)
        else await db.crear('movimientos', d)
        historialCache.t = 0
        ultimaFecha = d.fecha
      },
      onBorrar: mov
        ? async () => {
            await db.borrar('movimientos', mov.id)
            historialCache.t = 0
          }
        : null,
    })
    if (n) {
      if (ultimaFecha && ultimaFecha.slice(0, 7) !== S.mes && S.filtros.periodo === 'mes') S.mes = filtroMes.value = ultimaFecha.slice(0, 7)
      render()
    }
  } finally {
    abriendo = false
  }
}
const dlgAbierto = () => document.getElementById('dlg').open

// Atajo de teclado: "n" para nuevo movimiento
document.addEventListener('keydown', (e) => {
  if (e.key.toLowerCase() !== 'n' || e.ctrlKey || e.metaKey || e.altKey || !S.usuario) return
  if (/^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement?.tagName) || dlgAbierto()) return
  e.preventDefault()
  formMovimiento()
})

// ======================= Vista: Resumen =======================
async function resumen() {
  const desde = inicioMes(sumarMeses(S.mes, -11))
  const movs = await db.movimientos({ desde, hasta: finMesExclusivo(S.mes) })
  const delMes = movs.filter((m) => m.fecha.startsWith(S.mes))
  const mesAnt = sumarMeses(S.mes, -1)
  const delAnt = movs.filter((m) => m.fecha.startsWith(mesAnt))

  const ing = suma(delMes, 'ingreso')
  const gas = suma(delMes, 'gasto')
  const bal = ing - gas
  const gasAnt = suma(delAnt, 'gasto')
  const tasa = ing > 0 ? bal / ing : null

  const variacion = gasAnt > 0 ? (gas - gasAnt) / gasAnt : null
  const textoVar =
    variacion == null
      ? '<span class="muted">Sin datos del mes anterior</span>'
      : `<span class="${variacion > 0 ? 'neg' : 'pos'}">${variacion > 0 ? '▲' : '▼'} ${pct(Math.abs(variacion))}</span> <span class="muted">vs ${nombreMesCorto(mesAnt)}</span>`

  // Últimos 12 meses
  const meses = Array.from({ length: 12 }, (_, i) => sumarMeses(S.mes, i - 11))
  const serie = meses.map((ym) => {
    const ms = movs.filter((m) => m.fecha.startsWith(ym))
    return { ym, ingresos: suma(ms, 'ingreso'), gastos: suma(ms, 'gasto') }
  })
  const conDatos = serie.filter((s) => s.ingresos || s.gastos)
  const promGasto = conDatos.length ? conDatos.reduce((s, x) => s + x.gastos, 0) / conDatos.length : 0

  // Gastos por categoría con presupuesto
  const porCat = {}
  delMes.filter((m) => m.tipo === 'gasto').forEach((m) => (porCat[m.categoria] = (porCat[m.categoria] || 0) + Number(m.monto)))
  for (const p of S.presupuestos) porCat[p.categoria] ??= 0
  const filasCat = Object.entries(porCat).sort((a, b) => b[1] - a[1])
  const maxCat = Math.max(1, ...filasCat.map(([c, v]) => Math.max(v, presupuestoDe(c) || 0)))

  const totalPres = S.presupuestos.reduce((s, p) => s + Number(p.monto), 0)

  contenido.innerHTML = `
    <h2 class="titulo-vista">${esc(nombreMes(S.mes))}</h2>
    <section class="kpis">
      <div class="card kpi"><span class="muted">Ingresos</span><strong>${fmt.format(ing)}</strong>
        <small class="muted">${delMes.filter((m) => m.tipo === 'ingreso').length} movimiento(s)</small></div>
      <div class="card kpi"><span class="muted">Gastos</span><strong>${fmt.format(gas)}</strong><small>${textoVar}</small></div>
      <div class="card kpi"><span class="muted">Balance</span><strong class="${bal >= 0 ? 'pos' : 'neg'}">${fmt.format(bal)}</strong>
        <small class="muted">${bal >= 0 ? 'Te sobra' : 'Gastaste más de lo que ganaste'}</small></div>
      <div class="card kpi"><span class="muted">Tasa de ahorro</span><strong>${tasa == null ? '—' : pct(tasa)}</strong>
        <small class="muted">del ingreso del mes</small></div>
    </section>

    <section class="card">
      <div class="row between wrap"><h3>Ingresos vs gastos · últimos 12 meses</h3>
        <small class="muted">Gasto promedio: ${fmt.format(promGasto)}/mes</small></div>
      <div class="grafico"><canvas id="graf-tendencia" aria-label="Ingresos y gastos de los últimos 12 meses" role="img"></canvas></div>
      <details class="tabla-alt"><summary>Ver como tabla</summary>
        <table><thead><tr><th>Mes</th><th class="num">Ingresos</th><th class="num">Gastos</th><th class="num">Balance</th></tr></thead>
        <tbody>${serie.map((s) => `<tr><td>${nombreMesCorto(s.ym)}</td><td class="num">${fmt.format(s.ingresos)}</td><td class="num">${fmt.format(s.gastos)}</td><td class="num">${fmt.format(s.ingresos - s.gastos)}</td></tr>`).join('')}</tbody></table>
      </details>
    </section>

    <section class="grid-2">
      <div class="card">
        <div class="row between"><h3>Gastos por categoría</h3>
          ${totalPres ? `<small class="muted">Presupuesto total: ${fmt.format(totalPres)}</small>` : ''}</div>
        ${filasCat.length ? `<ul class="barras">${filasCat.map(([c, v]) => filaCategoria(c, v, maxCat, gas)).join('')}</ul>` : '<p class="muted">Sin gastos este mes.</p>'}
        <a href="#presupuestos" class="enlace">Configurar presupuestos →</a>
      </div>
      <div class="card">
        <h3>Últimos movimientos</h3>
        ${delMes.length ? `<ul class="lista-mov">${delMes.slice(0, 6).map(itemMov).join('')}</ul>` : '<p class="muted">Aún no hay movimientos este mes.</p>'}
        <a href="#movimientos" class="enlace">Ver todos →</a>
        ${S.metas.length ? `<h3 class="sep">Metas de ahorro</h3>${S.metas.slice(0, 3).map(miniMeta).join('')}<a href="#metas" class="enlace">Ver metas →</a>` : ''}
      </div>
    </section>`

  const abrirItem = (e) => {
    const li = e.target.closest('.lista-mov li[data-id]')
    if (li) formMovimiento(delMes.find((m) => m.id === li.dataset.id))
  }
  contenido.onclick = abrirItem
  contenido.onkeydown = (e) => { if (e.key === 'Enter') abrirItem(e) }

  const visibles = matchMedia('(max-width: 700px)').matches ? serie.slice(-6) : serie
  contenido.querySelector('.card h3').textContent = `Ingresos vs gastos · últimos ${visibles.length} meses`
  graficoTendencia($('#graf-tendencia'), visibles.map((s) => nombreMesCorto(s.ym)), visibles.map((s) => s.ingresos), visibles.map((s) => s.gastos))
}

const presupuestoDe = (cat) => Number(S.presupuestos.find((p) => p.categoria === cat)?.monto || 0)

function estadoPresupuesto(gastado, pres) {
  const r = gastado / pres
  if (r > 1) return { clase: 'critico', icono: '⛔', texto: `Excedido por ${fmt.format(gastado - pres)}` }
  if (r >= 0.8) return { clase: 'alerta', icono: '⚠️', texto: `${pct(r)} usado · quedan ${fmt.format(pres - gastado)}` }
  return { clase: 'bien', icono: '✓', texto: `${pct(r)} usado · quedan ${fmt.format(pres - gastado)}` }
}

function filaCategoria(cat, gastado, max, totalGastos) {
  const pres = presupuestoDe(cat)
  const ancho = (gastado / max) * 100
  const est = pres ? estadoPresupuesto(gastado, pres) : null
  return `<li>
    <div class="row between"><span>${punto(cat, 'gasto')}${esc(cat)}</span>
      <span class="num">${fmt.format(gastado)} <span class="muted">${totalGastos ? pct(gastado / totalGastos) : ''}</span></span></div>
    <div class="barra" title="${esc(cat)}: ${fmt.format(gastado)}${pres ? ` de ${fmt.format(pres)}` : ''}">
      <div class="relleno ${est?.clase || ''}" style="width:${ancho}%"></div>
      ${pres ? `<div class="marca-pres" style="left:${(pres / max) * 100}%"></div>` : ''}
    </div>
    ${est ? `<small class="estado ${est.clase}">${est.icono} ${est.texto}</small>` : ''}
  </li>`
}

function itemMov(m) {
  return `<li data-id="${m.id}" class="tocable" tabindex="0" role="button" aria-label="Editar ${esc(m.descripcion || m.categoria)}"><span>${punto(m.categoria, m.tipo)}<span><strong>${esc(m.descripcion || m.categoria)}</strong>
    <small class="muted">${esc(m.categoria)} · ${fechaCorta(m.fecha)}${m.recurrente_id ? ' · ↻' : ''}</small></span></span>
    <span class="num ${m.tipo === 'ingreso' ? 'pos' : ''}">${m.tipo === 'ingreso' ? '+' : '−'}${fmt.format(m.monto)}</span></li>`
}

function miniMeta(m) {
  const r = Math.min(1, m.ahorrado / m.objetivo)
  return `<div class="mini-meta"><div class="row between"><span>${esc(m.nombre)}</span><small class="muted">${pct(r)}</small></div>
    <div class="barra"><div class="relleno meta" style="width:${r * 100}%"></div></div></div>`
}

// ======================= Vista: Movimientos =======================
async function movimientos() {
  const f = S.filtros
  const rango =
    f.periodo === 'mes' ? { desde: inicioMes(S.mes), hasta: finMesExclusivo(S.mes) }
    : f.periodo === 'anio' ? { desde: `${S.mes.slice(0, 4)}-01-01`, hasta: `${+S.mes.slice(0, 4) + 1}-01-01` }
    : {}
  const todos = await db.movimientos(rango)
  const texto = f.texto.toLowerCase()
  const movs = todos.filter(
    (m) =>
      (!f.tipo || m.tipo === f.tipo) &&
      (!f.categoria || m.categoria === f.categoria) &&
      (!texto || `${m.descripcion || ''} ${m.categoria}`.toLowerCase().includes(texto))
  )
  const ing = suma(movs, 'ingreso')
  const gas = suma(movs, 'gasto')
  const nombresCat = [...new Set(S.categorias.filter((c) => !f.tipo || c.tipo === f.tipo).map((c) => c.nombre))].sort()
  const etiquetaPeriodo = f.periodo === 'mes' ? nombreMes(S.mes) : f.periodo === 'anio' ? `Año ${S.mes.slice(0, 4)}` : 'Todo el historial'
  // Conserva solo los seleccionados que siguen visibles
  const sel = S.seleccion
  if (sel) for (const id of [...sel]) if (!movs.some((m) => m.id === id)) sel.delete(id)

  contenido.innerHTML = `
    <div class="card filtros">
      <select id="f-periodo" aria-label="Período">
        <option value="mes">Mes seleccionado</option><option value="anio">Año completo</option><option value="todo">Todo</option>
      </select>
      <select id="f-tipo" aria-label="Tipo"><option value="">Ingresos y gastos</option><option value="ingreso">Solo ingresos</option><option value="gasto">Solo gastos</option></select>
      <select id="f-cat" aria-label="Categoría"><option value="">Todas las categorías</option>${nombresCat.map((n) => `<option>${esc(n)}</option>`).join('')}</select>
      <input type="search" id="f-texto" placeholder="Buscar…" aria-label="Buscar" value="${esc(f.texto)}" />
      <button class="secundario" id="btn-csv">Exportar CSV</button>
    </div>
    <section class="card">
      <div class="row between wrap">
        <h3>${esc(etiquetaPeriodo)} · ${movs.length} movimiento(s)</h3>
        <div class="row wrap totales"><span>Ingresos <strong class="pos">${fmt.format(ing)}</strong></span>
          <span>Gastos <strong class="neg">${fmt.format(gas)}</strong></span>
          <span>Balance <strong>${fmt.format(ing - gas)}</strong></span></div>
      </div>
      ${movs.length ? `<div class="row between wrap barra-sel ${sel ? 'activa' : ''}">
        ${sel
          ? `<label class="check"><input type="checkbox" id="sel-todo" /> Todos</label>
             <span id="sel-n" class="muted">0 seleccionados</span>
             <span class="row"><button class="secundario" id="btn-sel">Cancelar</button>
             <button class="btn-peligro" id="btn-borrar-sel" disabled>Eliminar</button></span>`
          : `<small class="muted">Toca un movimiento para editarlo o eliminarlo.</small>
             <button class="secundario" id="btn-sel">☑ Seleccionar varios</button>`}
      </div>` : ''}
      ${movs.length ? `<div class="tabla-scroll"><table class="tabla-resp tabla-mov ${sel ? 'seleccionando' : ''}">
        <thead><tr>${sel ? '<th class="c-check"></th>' : ''}<th>Fecha</th><th>Categoría</th><th>Descripción</th><th class="num">Monto</th><th></th></tr></thead>
        <tbody>${movs.map((m) => `<tr data-id="${m.id}" class="${sel?.has(m.id) ? 'marcada' : ''}">
          ${sel ? `<td class="c-check"><input type="checkbox" data-sel="${m.id}" ${sel.has(m.id) ? 'checked' : ''} aria-label="Seleccionar" /></td>` : ''}
          <td class="nowrap c-oculta">${fechaLarga(m.fecha)}</td>
          <td class="nowrap c-sub">${punto(m.categoria, m.tipo)}${esc(m.categoria)}<span class="solo-movil"> · ${fechaCorta(m.fecha)}</span></td>
          <td class="c-titulo">${esc(m.descripcion || '')}${m.descripcion ? '' : `<span class="solo-movil">${esc(m.categoria)}</span>`}${m.recurrente_id ? ' <span class="chip" title="Generado por un recurrente">↻ fijo</span>' : ''}</td>
          <td class="num c-monto ${m.tipo === 'ingreso' ? 'pos' : ''}">${m.tipo === 'ingreso' ? '+' : '−'}${fmt.format(m.monto)}</td>
          <td class="acciones c-acc"><button class="icono" data-editar="${m.id}" title="Editar" aria-label="Editar">✎</button><button class="icono" data-borrar="${m.id}" title="Eliminar" aria-label="Eliminar">✕</button></td>
        </tr>`).join('')}</tbody></table></div>`
      : '<p class="muted">No hay movimientos con estos filtros.</p>'}
    </section>`

  $('#f-periodo').value = f.periodo
  $('#f-tipo').value = f.tipo
  $('#f-cat').value = f.categoria
  $('#f-periodo').onchange = (e) => { f.periodo = e.target.value; render() }
  $('#f-tipo').onchange = (e) => { f.tipo = e.target.value; f.categoria = ''; render() }
  $('#f-cat').onchange = (e) => { f.categoria = e.target.value; render() }
  let t
  $('#f-texto').oninput = (e) => {
    clearTimeout(t)
    t = setTimeout(() => {
      f.texto = e.target.value
      render().then(() => {
        const el = $('#f-texto')
        el?.focus()
        el?.setSelectionRange(el.value.length, el.value.length)
      })
    }, 300)
  }
  $('#btn-csv').onclick = () =>
    descargarCSV(`movimientos-${f.periodo === 'mes' ? S.mes : f.periodo === 'anio' ? S.mes.slice(0, 4) : 'todo'}.csv`, [
      ['Fecha', 'Tipo', 'Categoría', 'Descripción', 'Monto'],
      ...movs.map((m) => [m.fecha, m.tipo, m.categoria, m.descripcion || '', String(m.tipo === 'gasto' ? -m.monto : m.monto).replace('.', ',')]),
    ])

  // ---- Selección múltiple ----
  const actualizarSel = () => {
    if (!sel) return
    const n = sel.size
    $('#sel-n').textContent = `${n} seleccionado${n === 1 ? '' : 's'}`
    $('#btn-borrar-sel').disabled = !n
    $('#btn-borrar-sel').textContent = n ? `Eliminar (${n})` : 'Eliminar'
    $('#sel-todo').checked = n > 0 && n === movs.length
    $('#sel-todo').indeterminate = n > 0 && n < movs.length
    contenido.querySelectorAll('tbody tr').forEach((tr) => tr.classList.toggle('marcada', sel.has(tr.dataset.id)))
    contenido.querySelectorAll('[data-sel]').forEach((cb) => (cb.checked = sel.has(cb.dataset.sel)))
  }
  $('#btn-sel')?.addEventListener('click', () => {
    S.seleccion = S.seleccion ? null : new Set()
    render()
  })
  $('#sel-todo')?.addEventListener('change', (e) => {
    movs.forEach((m) => (e.target.checked ? sel.add(m.id) : sel.delete(m.id)))
    actualizarSel()
  })
  $('#btn-borrar-sel')?.addEventListener('click', (e) =>
    confirmarClick(e.currentTarget, async () => {
      const ids = [...sel]
      await db.borrarVarios('movimientos', ids)
      toast(`${ids.length} movimiento${ids.length === 1 ? '' : 's'} eliminado${ids.length === 1 ? '' : 's'}`)
      S.seleccion = null
      render()
    })
  )
  actualizarSel()

  contenido.querySelector('tbody')?.addEventListener('click', (e) => {
    const tr = e.target.closest('tr[data-id]')
    if (!tr) return
    if (sel) {
      sel.has(tr.dataset.id) ? sel.delete(tr.dataset.id) : sel.add(tr.dataset.id)
      if (e.target.matches('[data-sel]')) e.target.checked = sel.has(tr.dataset.id)
      return actualizarSel()
    }
    const bo = e.target.closest('[data-borrar]')
    if (bo) return confirmarClick(bo, async () => {
      await db.borrar('movimientos', bo.dataset.borrar)
      toast('Movimiento eliminado')
      render()
    })
    formMovimiento(movs.find((m) => m.id === tr.dataset.id))
  })
}

// ======================= Vista: Presupuestos =======================
async function presupuestos() {
  const movs = await db.movimientos({ desde: inicioMes(S.mes), hasta: finMesExclusivo(S.mes), columnas: 'tipo,categoria,monto' })
  const gastado = {}
  movs.filter((m) => m.tipo === 'gasto').forEach((m) => (gastado[m.categoria] = (gastado[m.categoria] || 0) + Number(m.monto)))
  const cats = S.categorias.filter((c) => c.tipo === 'gasto')
  const totalPres = S.presupuestos.reduce((s, p) => s + Number(p.monto), 0)
  const totalGastado = cats.reduce((s, c) => s + (presupuestoDe(c.nombre) ? gastado[c.nombre] || 0 : 0), 0)

  contenido.innerHTML = `
    <section class="card">
      <h3>Presupuesto mensual por categoría</h3>
      <p class="muted">Define cuánto quieres gastar como máximo cada mes. El avance se calcula con ${esc(nombreMes(S.mes))}. Deja vacío para no tener límite.</p>
      ${totalPres ? `<p>Total presupuestado: <strong>${fmt.format(totalPres)}</strong> · gastado en esas categorías: <strong>${fmt.format(totalGastado)}</strong></p>` : ''}
      <div class="tabla-scroll"><table class="tabla-pres tabla-resp">
        <thead><tr><th>Categoría</th><th class="num">Gastado</th><th>Presupuesto</th><th>Estado</th></tr></thead>
        <tbody>${cats.map((c) => {
          const pres = presupuestoDe(c.nombre)
          const g = gastado[c.nombre] || 0
          const est = pres ? estadoPresupuesto(g, pres) : null
          return `<tr>
            <td class="nowrap c-titulo">${punto(c.nombre, 'gasto')}${esc(c.nombre)}</td>
            <td class="num c-sub"><span class="solo-movil">Gastado: </span>${fmt.format(g)}</td>
            <td class="c-monto"><input type="number" min="0" step="any" inputmode="decimal" class="input-pres" data-cat="${esc(c.nombre)}" value="${pres || ''}" placeholder="Sin límite" aria-label="Presupuesto de ${esc(c.nombre)}" /></td>
            <td class="c-acc">${est ? `<span class="estado ${est.clase}">${est.icono} ${est.texto}</span>` : '<span class="muted c-oculta">—</span>'}</td>
          </tr>`
        }).join('')}</tbody></table></div>
    </section>`

  contenido.querySelectorAll('.input-pres').forEach((inp) =>
    inp.addEventListener('change', async () => {
      const cat = inp.dataset.cat
      const v = Number(inp.value)
      try {
        if (!inp.value || v <= 0) await db.borrarPresupuesto(cat)
        else await db.guardarPresupuesto(cat, v)
        S.presupuestos = await db.listar('presupuestos', 'categoria')
        toast('Presupuesto guardado')
        render()
      } catch (err) {
        toast(err.message, true)
      }
    })
  )
}

// ======================= Vista: Recurrentes =======================
function formRecurrente(r) {
  return abrirForm({
    titulo: r ? 'Editar recurrente' : 'Nuevo ingreso o gasto fijo',
    categorias: S.categorias,
    valores: r || { tipo: 'gasto', dia: 1, desde: hoy(), activo: true },
    campos: [
      { name: 'tipo', type: 'tipo' },
      { name: 'descripcion', label: 'Nombre', maxlength: 120, required: true, placeholder: 'Ej: Salario, Arriendo, Netflix' },
      { name: 'monto', label: 'Monto', type: 'number', required: true },
      { name: 'categoria', label: 'Categoría', type: 'categoria', required: true },
      { name: 'dia', label: 'Día del mes', type: 'number', min: 1, max: 31, required: true, ayuda: 'Si el mes tiene menos días, se usa el último día.' },
      { name: 'desde', label: 'Empieza desde', type: 'date', required: true },
      { name: 'activo', label: 'Activo', type: 'checkbox' },
    ],
    onGuardar: async (d) => {
      if (!(d.monto > 0)) throw new Error('El monto debe ser mayor que 0.')
      if (!Number.isInteger(d.dia) || d.dia < 1 || d.dia > 31) throw new Error('El día debe estar entre 1 y 31.')
      if (r) await db.actualizar('recurrentes', r.id, d)
      else await db.crear('recurrentes', d)
      S.recurrentes = await db.listar('recurrentes', 'dia')
      const n = await generarRecurrentes(S.recurrentes)
      toast(n ? `Guardado. Se registraron ${n} movimiento(s).` : 'Guardado')
      render()
    },
  })
}

async function recurrentes() {
  const ing = S.recurrentes.filter((r) => r.activo && r.tipo === 'ingreso').reduce((s, r) => s + Number(r.monto), 0)
  const gas = S.recurrentes.filter((r) => r.activo && r.tipo === 'gasto').reduce((s, r) => s + Number(r.monto), 0)
  const proxima = (r) => {
    const base = r.ultimo_generado ? sumarMeses(r.ultimo_generado.slice(0, 7), 1) : r.desde.slice(0, 7)
    let ym = base
    for (let i = 0; i < 24; i++, ym = sumarMeses(ym, 1)) {
      const d = `${ym}-${String(Math.min(r.dia, new Date(+ym.slice(0, 4), +ym.slice(5, 7), 0).getDate())).padStart(2, '0')}`
      if (d >= r.desde) return d
    }
    return null
  }
  contenido.innerHTML = `
    <section class="card">
      <div class="row between wrap">
        <div><h3>Ingresos y gastos fijos</h3>
          <p class="muted">Se registran solos cada mes cuando llega su fecha (al abrir la app).</p></div>
        <button id="btn-nuevo-rec">+ Nuevo fijo</button>
      </div>
      <div class="row wrap totales"><span>Ingresos fijos <strong class="pos">${fmt.format(ing)}</strong>/mes</span>
        <span>Gastos fijos <strong class="neg">${fmt.format(gas)}</strong>/mes</span>
        <span>Te queda libre <strong>${fmt.format(ing - gas)}</strong>/mes</span></div>
      ${S.recurrentes.length ? `<div class="tabla-scroll"><table class="tabla-resp">
        <thead><tr><th>Nombre</th><th>Categoría</th><th>Día</th><th>Próximo</th><th class="num">Monto</th><th></th></tr></thead>
        <tbody>${S.recurrentes.map((r) => `<tr class="${r.activo ? '' : 'inactivo'}">
          <td class="c-titulo">${esc(r.descripcion || r.categoria)}${r.activo ? '' : ' <span class="chip">pausado</span>'}</td>
          <td class="nowrap c-sub">${punto(r.categoria, r.tipo)}${esc(r.categoria)}<span class="solo-movil"> · día ${r.dia}${r.activo ? ` · próximo ${fechaCorta(proxima(r) || r.desde)}` : ''}</span></td>
          <td class="c-oculta">${r.dia}</td>
          <td class="nowrap c-oculta">${r.activo ? fechaLarga(proxima(r) || r.desde) : '—'}</td>
          <td class="num c-monto ${r.tipo === 'ingreso' ? 'pos' : ''}">${r.tipo === 'ingreso' ? '+' : '−'}${fmt.format(r.monto)}</td>
          <td class="acciones c-acc">
            <button class="icono" data-pausar="${r.id}" title="${r.activo ? 'Pausar' : 'Reactivar'}">${r.activo ? '⏸' : '▶'}</button>
            <button class="icono" data-editar="${r.id}" title="Editar">✎</button>
            <button class="icono" data-borrar="${r.id}" title="Eliminar">✕</button></td>
        </tr>`).join('')}</tbody></table></div>`
      : '<p class="muted vacio">Agrega tu salario, arriendo, servicios o suscripciones para no tener que registrarlos cada mes.</p>'}
    </section>`

  $('#btn-nuevo-rec').onclick = () => formRecurrente()
  contenido.querySelector('tbody')?.addEventListener('click', async (e) => {
    const b = e.target.closest('button')
    if (!b) return
    const r = S.recurrentes.find((x) => x.id === (b.dataset.editar || b.dataset.borrar || b.dataset.pausar))
    if (b.dataset.editar) formRecurrente(r)
    if (b.dataset.pausar) {
      await db.actualizar('recurrentes', r.id, { activo: !r.activo })
      S.recurrentes = await db.listar('recurrentes', 'dia')
      render()
    }
    if (b.dataset.borrar) borrarRecurrente(r)
  })
}

async function borrarRecurrente(r) {
  const generados = await db.movimientosDeRecurrente(r.id)
  const total = generados.reduce((s, m) => s + Number(m.monto), 0)
  const nombre = r.descripcion || r.categoria
  const opciones = generados.length
    ? [
        { valor: 'todo', label: `Eliminar el fijo y sus ${generados.length} movimiento(s)`, clase: 'btn-peligro' },
        { valor: 'solo', label: 'Eliminar solo el fijo (conservar movimientos)', clase: 'secundario' },
      ]
    : [{ valor: 'solo', label: 'Eliminar', clase: 'btn-peligro' }]
  const eleccion = await elegir({
    titulo: `¿Eliminar “${nombre}”?`,
    texto: generados.length
      ? `Este fijo ya registró ${generados.length} movimiento(s) por ${fmt.format(total)} en total (${generados
          .map((m) => fechaCorta(m.fecha))
          .slice(0, 6)
          .join(', ')}${generados.length > 6 ? '…' : ''}). ¿Quieres borrarlos también?`
      : 'Todavía no ha registrado ningún movimiento.',
    opciones,
  })
  if (!eleccion) return
  try {
    if (eleccion === 'todo') await db.borrarMovimientosDeRecurrente(r.id)
    await db.borrar('recurrentes', r.id)
    S.recurrentes = S.recurrentes.filter((x) => x.id !== r.id)
    toast(eleccion === 'todo' ? `Fijo y ${generados.length} movimiento(s) eliminados` : 'Fijo eliminado')
    render()
  } catch (err) {
    toast(err.message, true)
  }
}

// ======================= Vista: Metas =======================
function formMeta(m) {
  return abrirForm({
    titulo: m ? 'Editar meta' : 'Nueva meta de ahorro',
    valores: m || { ahorrado: 0 },
    campos: [
      { name: 'nombre', label: 'Nombre', maxlength: 60, required: true, placeholder: 'Ej: Fondo de emergencia, Viaje' },
      { name: 'objetivo', label: 'Monto objetivo', type: 'number', required: true },
      { name: 'ahorrado', label: 'Ya ahorrado', type: 'number', min: 0 },
      { name: 'fecha_limite', label: 'Fecha límite (opcional)', type: 'date' },
    ],
    onGuardar: async (d) => {
      if (!(d.objetivo > 0)) throw new Error('El objetivo debe ser mayor que 0.')
      d.ahorrado = d.ahorrado || 0
      if (m) await db.actualizar('metas', m.id, d)
      else await db.crear('metas', d)
      S.metas = await db.listar('metas')
      toast('Meta guardada')
      render()
    },
  })
}

function formAporte(m) {
  return abrirForm({
    titulo: `Aportar a “${m.nombre}”`,
    textoBoton: 'Aportar',
    valores: { fecha: hoy(), registrar: true },
    campos: [
      { name: 'monto', label: 'Monto', type: 'number', required: true },
      { name: 'fecha', label: 'Fecha', type: 'date', required: true },
      { name: 'registrar', label: 'Registrarlo también como gasto en “Ahorro”', type: 'checkbox' },
    ],
    onGuardar: async (d) => {
      if (!(d.monto > 0)) throw new Error('El monto debe ser mayor que 0.')
      await db.actualizar('metas', m.id, { ahorrado: Number(m.ahorrado) + d.monto })
      if (d.registrar)
        await db.crear('movimientos', { tipo: 'gasto', categoria: 'Ahorro', descripcion: `Meta: ${m.nombre}`, monto: d.monto, fecha: d.fecha })
      S.metas = await db.listar('metas')
      toast('Aporte registrado')
      render()
    },
  })
}

async function metas() {
  contenido.innerHTML = `
    <section class="card">
      <div class="row between wrap"><div><h3>Metas de ahorro</h3><p class="muted">Define para qué estás ahorrando y sigue tu avance.</p></div>
        <button id="btn-nueva-meta">+ Nueva meta</button></div>
    </section>
    ${S.metas.length ? `<section class="grid-metas">${S.metas.map((m) => {
      const r = Math.min(1, m.ahorrado / m.objetivo)
      const falta = Math.max(0, m.objetivo - m.ahorrado)
      let plan = ''
      if (falta > 0 && m.fecha_limite) {
        const meses = mesesEntre(mesActual(), m.fecha_limite.slice(0, 7))
        plan = meses > 0
          ? `Ahorra <strong>${fmt.format(falta / meses)}</strong>/mes para llegar el ${fechaLarga(m.fecha_limite)}`
          : `<span class="estado critico">⛔ La fecha límite ya llegó</span>`
      }
      return `<article class="card meta">
        <div class="row between"><h3>${esc(m.nombre)}</h3><strong>${pct(r)}</strong></div>
        <div class="barra gruesa"><div class="relleno meta" style="width:${r * 100}%"></div></div>
        <p><strong>${fmt.format(m.ahorrado)}</strong> <span class="muted">de ${fmt.format(m.objetivo)}</span></p>
        ${falta > 0 ? `<p class="muted">Faltan ${fmt.format(falta)}</p>` : '<p class="estado bien">✓ ¡Meta cumplida!</p>'}
        ${plan ? `<p class="plan">${plan}</p>` : ''}
        <div class="row botones">
          <button data-aportar="${m.id}">Aportar</button>
          <button class="secundario" data-editar="${m.id}">Editar</button>
          <button class="secundario" data-borrar="${m.id}">Eliminar</button>
        </div>
      </article>`
    }).join('')}</section>` : '<div class="card"><p class="muted vacio">Aún no tienes metas. Crea una, por ejemplo un fondo de emergencia de 3 a 6 meses de gastos.</p></div>'}`

  $('#btn-nueva-meta').onclick = () => formMeta()
  contenido.onclick = (e) => {
    const b = e.target.closest('.meta button')
    if (!b) return
    const m = S.metas.find((x) => x.id === (b.dataset.aportar || b.dataset.editar || b.dataset.borrar))
    if (b.dataset.aportar) formAporte(m)
    if (b.dataset.editar) formMeta(m)
    if (b.dataset.borrar) confirmarClick(b, async () => {
      await db.borrar('metas', m.id)
      S.metas = S.metas.filter((x) => x.id !== m.id)
      toast('Meta eliminada')
      render()
    })
  }
}

// ======================= Vista: Categorías =======================
function formCategoria(cat, tipo) {
  return abrirForm({
    titulo: cat ? 'Editar categoría' : `Nueva categoría de ${tipo}`,
    valores: cat || { color: PALETA[S.categorias.filter((c) => c.tipo === tipo).length % PALETA.length] },
    campos: [
      { name: 'nombre', label: 'Nombre', maxlength: 40, required: true },
      { name: 'color', label: 'Color', type: 'color' },
    ],
    onGuardar: async (d) => {
      const t = cat?.tipo || tipo
      if (S.categorias.some((c) => c.tipo === t && c.nombre.toLowerCase() === d.nombre.toLowerCase() && c.id !== cat?.id))
        throw new Error('Ya existe una categoría con ese nombre.')
      if (cat) await db.renombrarCategoria(cat, d.nombre, d.color)
      else await db.crear('categorias', { ...d, tipo: t })
      S.categorias = await db.listar('categorias', 'nombre')
      S.presupuestos = await db.listar('presupuestos', 'categoria')
      S.recurrentes = await db.listar('recurrentes', 'dia')
      toast('Categoría guardada')
      render()
    },
  })
}

async function categorias() {
  const bloque = (tipo, titulo) => `
    <div class="card">
      <div class="row between"><h3>${titulo}</h3><button class="secundario" data-nueva="${tipo}">+ Agregar</button></div>
      <ul class="lista-cat">${S.categorias.filter((c) => c.tipo === tipo).map((c) => `
        <li><span>${punto(c.nombre, c.tipo)}${esc(c.nombre)}</span>
          <span class="acciones"><button class="icono" data-editar="${c.id}" title="Editar">✎</button>
          <button class="icono" data-borrar="${c.id}" title="Eliminar">✕</button></span></li>`).join('')}</ul>
    </div>`
  contenido.innerHTML = `<section class="grid-2">${bloque('gasto', 'Categorías de gasto')}${bloque('ingreso', 'Categorías de ingreso')}</section>
    <p class="muted nota">Al borrar una categoría, los movimientos que la usan se conservan con su nombre.</p>`

  contenido.querySelector('.grid-2').addEventListener('click', (e) => {
    const b = e.target.closest('button')
    if (!b) return
    if (b.dataset.nueva) return formCategoria(null, b.dataset.nueva)
    const cat = S.categorias.find((c) => c.id === (b.dataset.editar || b.dataset.borrar))
    if (b.dataset.editar) formCategoria(cat)
    if (b.dataset.borrar) confirmarClick(b, async () => {
      await db.borrar('categorias', cat.id)
      S.categorias = S.categorias.filter((c) => c.id !== cat.id)
      toast('Categoría eliminada')
      render()
    })
  })
}

// ======================= Inicio =======================
supabase.auth.getSession().then(({ data }) => {
  $('#vista-auth').hidden = !!data.session
  $('#vista-app').hidden = !data.session
})
