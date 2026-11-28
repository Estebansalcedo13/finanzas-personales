// Registro rápido de movimientos: monto grande, categorías en un toque,
// frecuentes de un toque, autocompletado y "guardar y otro".
import { esc, colorSeguro, fmt, hoy, toast } from './util.js'

const dlg = document.getElementById('dlg')
const fmtNum = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 2, useGrouping: 'always' })

function ayer() {
  const d = new Date()
  d.setDate(d.getDate() - 1)
  return d.toLocaleDateString('en-CA')
}

// "85.000,5" -> 85000.5
export function leerMonto(texto) {
  const limpio = String(texto).replace(/[^\d,]/g, '')
  const [ent, dec] = limpio.split(',')
  return Number(`${ent || 0}${dec != null ? '.' + dec.slice(0, 2) : ''}`) || 0
}
function formatearEntrada(texto) {
  const limpio = texto.replace(/[^\d,]/g, '')
  const [ent, ...resto] = limpio.split(',')
  const dec = resto.length ? ',' + resto.join('').slice(0, 2) : ''
  return (ent ? fmtNum.format(Number(ent)) : resto.length ? '0' : '') + dec
}
const montoATexto = (n) => (n ? fmtNum.format(Number(n)).replace(/\./g, '.') : '')

/**
 * Analiza el historial para ordenar categorías por uso, sugerir frecuentes
 * y adivinar la categoría a partir de la descripción.
 */
function analizar(historial) {
  const usoCat = {}
  const combos = {}
  const porDesc = {}
  for (const m of historial) {
    usoCat[`${m.tipo}|${m.categoria}`] = (usoCat[`${m.tipo}|${m.categoria}`] || 0) + 1
    if (!m.descripcion) continue
    const clave = `${m.tipo}|${m.categoria}|${m.descripcion.trim().toLowerCase()}`
    const c = (combos[clave] ??= { tipo: m.tipo, categoria: m.categoria, descripcion: m.descripcion.trim(), monto: m.monto, n: 0, fecha: m.fecha })
    c.n++
    if (m.fecha >= c.fecha) { c.monto = m.monto; c.fecha = m.fecha }
    porDesc[m.descripcion.trim().toLowerCase()] ??= { tipo: m.tipo, categoria: m.categoria }
  }
  const frecuentes = Object.values(combos)
    .filter((c) => c.n >= 1)
    .sort((a, b) => b.n - a.n || (b.fecha > a.fecha ? 1 : -1))
    .slice(0, 8)
  const descripciones = Object.keys(combos).map((k) => combos[k].descripcion)
  return { usoCat, frecuentes, porDesc, descripciones: [...new Set(descripciones)].slice(0, 200) }
}

export function abrirRapido({ categorias, historial = [], mov, fechaPorDefecto, onGuardar, onBorrar }) {
  const { usoCat, frecuentes, porDesc, descripciones } = analizar(historial)
  const editando = !!mov
  const st = {
    tipo: mov?.tipo || 'gasto',
    categoria: mov?.categoria || null,
    fecha: mov?.fecha || fechaPorDefecto || hoy(),
    catElegidaAMano: !!mov,
  }
  let guardados = 0

  dlg.innerHTML = `<form class="rapido" novalidate>
    <div class="row between rapido-cab">
      <h2>${editando ? 'Editar movimiento' : 'Nuevo movimiento'}</h2>
      <button type="button" class="icono cerrar" data-cerrar aria-label="Cerrar">✕</button>
    </div>
    <div class="segmentado" role="radiogroup" aria-label="Tipo">
      <label><input type="radio" name="tipo" value="gasto" /> <span>Gasto</span></label>
      <label><input type="radio" name="tipo" value="ingreso" /> <span>Ingreso</span></label>
    </div>
    <label class="monto-wrap"><span class="sr">Monto</span>
      <input name="monto" class="monto-grande" inputmode="decimal" autocomplete="off" placeholder="0" value="${montoATexto(mov?.monto)}" />
    </label>
    ${!editando && frecuentes.length ? `<div class="bloque"><small class="muted">Frecuentes · un toque y listo</small><div class="chips desliza" data-frecuentes></div></div>` : ''}
    <div class="bloque"><small class="muted">Categoría</small><div class="chips" data-cats></div></div>
    <input name="descripcion" list="lista-desc" maxlength="120" placeholder="Descripción (opcional)" value="${esc(mov?.descripcion || '')}" autocomplete="off" />
    <datalist id="lista-desc">${descripciones.map((d) => `<option value="${esc(d)}"></option>`).join('')}</datalist>
    <div class="chips fechas">
      <button type="button" class="chip-btn" data-fecha="hoy">Hoy</button>
      <button type="button" class="chip-btn" data-fecha="ayer">Ayer</button>
      <input type="date" name="fecha" aria-label="Fecha" />
    </div>
    <p class="msg error-text"></p>
    <div class="row acciones-rapido">
      ${editando
        ? (onBorrar ? '<button type="button" class="btn-peligro-suave" data-eliminar>🗑 Eliminar</button>' : '')
        : '<button type="button" class="secundario" data-otro>Guardar y otro</button>'}
      <button type="submit">Guardar</button>
    </div>
  </form>`

  const form = dlg.querySelector('form')
  const monto = form.elements.monto
  const desc = form.elements.descripcion
  const msg = form.querySelector('.msg')

  const pintarTipo = () => {
    form.querySelectorAll('input[name=tipo]').forEach((r) => (r.checked = r.value === st.tipo))
    form.classList.toggle('es-ingreso', st.tipo === 'ingreso')
  }
  const pintarCats = () => {
    const lista = categorias
      .filter((c) => c.tipo === st.tipo)
      .sort((a, b) => (usoCat[`${st.tipo}|${b.nombre}`] || 0) - (usoCat[`${st.tipo}|${a.nombre}`] || 0) || a.nombre.localeCompare(b.nombre))
    if (st.categoria && !lista.some((c) => c.nombre === st.categoria)) lista.unshift({ nombre: st.categoria, color: '#8a8f98' })
    form.querySelector('[data-cats]').innerHTML = lista
      .map((c) => `<button type="button" class="chip-btn ${c.nombre === st.categoria ? 'sel' : ''}" data-cat="${esc(c.nombre)}" aria-pressed="${c.nombre === st.categoria}">
        <span class="punto" style="background:${colorSeguro(c.color)}"></span>${esc(c.nombre)}</button>`)
      .join('')
  }
  const pintarFrecuentes = () => {
    const cont = form.querySelector('[data-frecuentes]')
    if (!cont) return
    const lista = frecuentes.filter((f) => f.tipo === st.tipo)
    cont.closest('.bloque').hidden = !lista.length
    cont.innerHTML = lista
      .map((f, i) => `<button type="button" class="chip-btn frecuente" data-frec="${frecuentes.indexOf(f)}">
        <strong>${esc(f.descripcion)}</strong><span>${fmt.format(f.monto)}</span></button>`)
      .join('')
  }
  const pintarFecha = () => {
    form.elements.fecha.value = st.fecha
    form.querySelector('[data-fecha=hoy]').classList.toggle('sel', st.fecha === hoy())
    form.querySelector('[data-fecha=ayer]').classList.toggle('sel', st.fecha === ayer())
  }
  const pintar = () => { pintarTipo(); pintarCats(); pintarFrecuentes(); pintarFecha() }
  pintar()

  // ---- Interacciones ----
  form.querySelectorAll('input[name=tipo]').forEach((r) =>
    r.addEventListener('change', () => {
      st.tipo = r.value
      st.categoria = null
      st.catElegidaAMano = false
      pintar()
      monto.focus()
    })
  )
  monto.addEventListener('input', () => {
    monto.value = formatearEntrada(monto.value)
    msg.textContent = ''
  })
  desc.addEventListener('input', () => {
    const s = porDesc[desc.value.trim().toLowerCase()]
    if (s && !st.catElegidaAMano) {
      if (s.tipo !== st.tipo) { st.tipo = s.tipo; pintarTipo(); pintarFrecuentes() }
      st.categoria = s.categoria
      pintarCats()
    }
  })
  form.addEventListener('click', (e) => {
    const b = e.target.closest('button')
    if (!b) return
    if (b.dataset.cat) {
      st.categoria = b.dataset.cat
      st.catElegidaAMano = true
      msg.textContent = ''
      pintarCats()
      if (!monto.value) monto.focus()
    } else if (b.dataset.frec) {
      const f = frecuentes[+b.dataset.frec]
      Object.assign(st, { tipo: f.tipo, categoria: f.categoria, catElegidaAMano: true })
      desc.value = f.descripcion
      monto.value = montoATexto(f.monto)
      pintar()
      monto.focus()
      monto.select()
    } else if (b.dataset.fecha) {
      st.fecha = b.dataset.fecha === 'hoy' ? hoy() : ayer()
      pintarFecha()
    }
  })
  form.elements.fecha.addEventListener('change', (e) => {
    if (e.target.value) st.fecha = e.target.value
    pintarFecha()
  })

  return new Promise((resolve) => {
    const cerrar = () => {
      dlg.close()
      resolve(guardados)
    }
    form.querySelector('[data-cerrar]').onclick = cerrar
    dlg.oncancel = (e) => { e.preventDefault(); cerrar() }

    const guardar = async (otro) => {
      const datos = {
        tipo: st.tipo,
        monto: leerMonto(monto.value),
        categoria: st.categoria,
        descripcion: desc.value.trim() || null,
        fecha: st.fecha,
      }
      msg.className = 'msg error-text'
      if (!(datos.monto > 0)) { msg.textContent = 'Escribe un monto.'; return monto.focus() }
      if (!datos.categoria) { msg.textContent = 'Elige una categoría.'; return }
      const botones = form.querySelectorAll('.acciones-rapido button')
      botones.forEach((b) => (b.disabled = true))
      try {
        await onGuardar(datos)
        guardados++
        if (otro) {
          msg.className = 'msg ok-text'
          msg.textContent = `✓ Guardado ${fmt.format(datos.monto)} en ${datos.categoria}${guardados > 1 ? ` · ${guardados} en total` : ''}`
          monto.value = ''
          desc.value = ''
          st.catElegidaAMano = false
          monto.focus()
        } else {
          toast(editando ? 'Movimiento actualizado' : 'Movimiento guardado')
          cerrar()
        }
      } catch (err) {
        msg.textContent = err.message
      } finally {
        botones.forEach((b) => (b.disabled = false))
      }
    }
    form.onsubmit = (e) => { e.preventDefault(); guardar(false) }
    form.querySelector('[data-otro]')?.addEventListener('click', () => guardar(true))
    form.querySelector('[data-eliminar]')?.addEventListener('click', (e) => {
      const b = e.currentTarget
      if (!b.dataset.armado) {
        b.dataset.armado = '1'
        b.textContent = '¿Eliminar? Toca otra vez'
        b.classList.add('armado')
        setTimeout(() => {
          delete b.dataset.armado
          b.textContent = '🗑 Eliminar'
          b.classList.remove('armado')
        }, 3500)
        return
      }
      b.disabled = true
      Promise.resolve(onBorrar())
        .then(() => {
          guardados++
          toast('Movimiento eliminado')
          cerrar()
        })
        .catch((err) => {
          b.disabled = false
          msg.className = 'msg error-text'
          msg.textContent = err.message
        })
    })

    dlg.showModal()
    if (!editando) monto.focus()
  })
}
