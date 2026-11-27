import { supabase } from './supabase.js'

const MONEDA = import.meta.env.VITE_MONEDA || 'COP'
const fmt = new Intl.NumberFormat('es', { style: 'currency', currency: MONEDA, maximumFractionDigits: 2 })

const CATEGORIAS = {
  ingreso: ['Salario', 'Bonificación', 'Freelance', 'Inversiones', 'Otro ingreso'],
  gasto: ['Vivienda', 'Comida', 'Transporte', 'Servicios', 'Salud', 'Educación', 'Entretenimiento', 'Ropa', 'Deudas', 'Ahorro', 'Otro gasto'],
}

const $ = (s) => document.querySelector(s)
const vistaAuth = $('#vista-auth')
const vistaApp = $('#vista-app')
const formAuth = $('#form-auth')
const formMov = $('#form-mov')
const filtroMes = $('#filtro-mes')
const selCategoria = $('#sel-categoria')

const hoy = () => new Date().toLocaleDateString('en-CA') // YYYY-MM-DD en hora local

// ---------- Autenticación ----------
if (import.meta.env.VITE_PERMITIR_REGISTRO === 'false') formAuth.querySelector('[data-accion=registrar]').remove()
let accionAuth = 'entrar'
formAuth.querySelectorAll('button').forEach((b) =>
  b.addEventListener('click', () => (accionAuth = b.dataset.accion))
)

formAuth.addEventListener('submit', async (e) => {
  e.preventDefault()
  const { email, password } = Object.fromEntries(new FormData(formAuth))
  const msg = $('#auth-msg')
  msg.textContent = 'Procesando…'
  const { data, error } =
    accionAuth === 'registrar'
      ? await supabase.auth.signUp({ email, password })
      : await supabase.auth.signInWithPassword({ email, password })
  if (error) return (msg.textContent = error.message)
  msg.textContent =
    accionAuth === 'registrar' && !data.session
      ? 'Cuenta creada. Revisa tu correo para confirmarla y luego entra.'
      : ''
})

$('#btn-salir').addEventListener('click', () => supabase.auth.signOut())

supabase.auth.onAuthStateChange((_evento, session) => {
  const logueado = !!session
  vistaAuth.hidden = logueado
  vistaApp.hidden = !logueado
  if (logueado) cargar()
})

// ---------- Formulario de movimientos ----------
function llenarCategorias() {
  const tipo = formMov.tipo.value
  selCategoria.innerHTML = CATEGORIAS[tipo].map((c) => `<option>${c}</option>`).join('')
}
formMov.querySelectorAll('input[name=tipo]').forEach((r) => r.addEventListener('change', llenarCategorias))

formMov.addEventListener('submit', async (e) => {
  e.preventDefault()
  const datos = Object.fromEntries(new FormData(formMov))
  const msg = $('#mov-msg')
  const btn = formMov.querySelector('button')
  btn.disabled = true
  const { error } = await supabase.from('movimientos').insert({
    tipo: datos.tipo,
    categoria: datos.categoria,
    descripcion: datos.descripcion || null,
    monto: Number(datos.monto),
    fecha: datos.fecha,
  })
  btn.disabled = false
  if (error) return (msg.textContent = 'Error: ' + error.message)
  msg.textContent = 'Guardado ✓'
  setTimeout(() => (msg.textContent = ''), 2000)
  formMov.monto.value = ''
  formMov.descripcion.value = ''
  // Si la fecha guardada es de otro mes, cambia el filtro a ese mes
  filtroMes.value = datos.fecha.slice(0, 7)
  cargar()
})

// ---------- Carga y render ----------
filtroMes.addEventListener('change', cargar)

async function cargar() {
  const [anio, mes] = filtroMes.value.split('-').map(Number)
  const desde = `${filtroMes.value}-01`
  const fin = new Date(anio, mes, 1).toLocaleDateString('en-CA') // primer día del mes siguiente
  const { data, error } = await supabase
    .from('movimientos')
    .select('*')
    .gte('fecha', desde)
    .lt('fecha', fin)
    .order('fecha', { ascending: false })
    .order('created_at', { ascending: false })
  if (error) {
    $('#vacio').hidden = false
    $('#vacio').textContent = 'Error al cargar: ' + error.message
    return
  }
  render(data)
}

function escapar(t = '') {
  return String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
}

function render(movs) {
  const ingresos = movs.filter((m) => m.tipo === 'ingreso').reduce((s, m) => s + Number(m.monto), 0)
  const gastos = movs.filter((m) => m.tipo === 'gasto').reduce((s, m) => s + Number(m.monto), 0)
  const balance = ingresos - gastos
  $('#kpi-ingresos').textContent = fmt.format(ingresos)
  $('#kpi-gastos').textContent = fmt.format(gastos)
  const kb = $('#kpi-balance')
  kb.textContent = fmt.format(balance)
  kb.className = balance >= 0 ? 'pos' : 'neg'

  // Tabla
  $('#vacio').hidden = movs.length > 0
  $('#vacio').textContent = 'No hay movimientos este mes.'
  $('#tabla-mov').innerHTML = movs
    .map(
      (m) => `<tr>
        <td>${m.fecha}</td>
        <td>${escapar(m.categoria)}</td>
        <td>${escapar(m.descripcion || '')}</td>
        <td class="num ${m.tipo === 'ingreso' ? 'pos' : 'neg'}">${m.tipo === 'ingreso' ? '+' : '−'}${fmt.format(m.monto)}</td>
        <td><button class="borrar" data-id="${m.id}" title="Eliminar">✕</button></td>
      </tr>`
    )
    .join('')

  // Gastos por categoría
  const porCat = {}
  movs.filter((m) => m.tipo === 'gasto').forEach((m) => (porCat[m.categoria] = (porCat[m.categoria] || 0) + Number(m.monto)))
  const filas = Object.entries(porCat).sort((a, b) => b[1] - a[1])
  $('#lista-categorias').innerHTML = filas.length
    ? filas
        .map(([cat, total]) => {
          const pct = gastos ? (total / gastos) * 100 : 0
          return `<li>
            <div class="row between"><span>${escapar(cat)}</span><span>${fmt.format(total)} · ${pct.toFixed(0)}%</span></div>
            <div class="barra"><div style="width:${pct}%"></div></div>
          </li>`
        })
        .join('')
    : '<li class="muted">Sin gastos este mes.</li>'
}

$('#tabla-mov').addEventListener('click', async (e) => {
  const btn = e.target.closest('.borrar')
  if (!btn) return
  btn.disabled = true
  const { error } = await supabase.from('movimientos').delete().eq('id', btn.dataset.id)
  if (error) {
    btn.disabled = false
    return console.error(error)
  }
  cargar()
})

// ---------- Inicio ----------
filtroMes.value = hoy().slice(0, 7)
formMov.fecha.value = hoy()
llenarCategorias()
supabase.auth.getSession().then(({ data }) => {
  vistaAuth.hidden = !!data.session
  vistaApp.hidden = !data.session
})
