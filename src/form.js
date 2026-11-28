// Formulario genérico en un <dialog>
import { esc } from './util.js'

const dlg = document.getElementById('dlg')

function opcionesCategoria(categorias, tipo, actual) {
  const lista = categorias.filter((c) => c.tipo === tipo).map((c) => c.nombre)
  if (actual && !lista.includes(actual)) lista.unshift(actual)
  return lista.map((n) => `<option ${n === actual ? 'selected' : ''}>${esc(n)}</option>`).join('')
}

function campoHTML(c) {
  const req = c.required ? 'required' : ''
  const ayuda = c.ayuda ? `<small class="muted">${esc(c.ayuda)}</small>` : ''
  switch (c.type) {
    case 'tipo':
      return `<div class="segmentado" role="radiogroup" aria-label="Tipo">
        <label><input type="radio" name="${c.name}" value="gasto" /> <span>Gasto</span></label>
        <label><input type="radio" name="${c.name}" value="ingreso" /> <span>Ingreso</span></label>
      </div>`
    case 'select':
      return `<label>${esc(c.label)}<select name="${c.name}" ${req}>${c.opciones
        .map((o) => `<option value="${esc(o.value)}">${esc(o.label)}</option>`)
        .join('')}</select>${ayuda}</label>`
    case 'categoria':
      return `<label>${esc(c.label)}<select name="${c.name}" ${req}></select>${ayuda}</label>`
    case 'checkbox':
      return `<label class="check"><input type="checkbox" name="${c.name}" /> ${esc(c.label)}</label>`
    case 'color':
      return `<label>${esc(c.label)}<input type="color" name="${c.name}" /></label>`
    default: {
      const extra = c.type === 'number' ? `step="any" min="${c.min ?? '0.01'}" inputmode="decimal"` : ''
      const max = c.max != null ? `max="${c.max}"` : ''
      return `<label>${esc(c.label)}<input type="${c.type || 'text'}" name="${c.name}" ${req} ${extra} ${max} ${
        c.maxlength ? `maxlength="${c.maxlength}"` : ''
      } placeholder="${esc(c.placeholder || '')}" />${ayuda}</label>`
    }
  }
}

/**
 * abrirForm({ titulo, campos, valores, categorias, onGuardar })
 * Devuelve una promesa que se resuelve cuando se guarda o cancela.
 */
export function abrirForm({ titulo, campos, valores = {}, categorias = [], tipoFijo, onGuardar, textoBoton = 'Guardar' }) {
  dlg.innerHTML = `<form class="form-dlg" novalidate>
    <h2>${esc(titulo)}</h2>
    ${campos.map(campoHTML).join('')}
    <p class="msg error-text"></p>
    <div class="row end">
      <button type="button" class="secundario" data-cerrar>Cancelar</button>
      <button type="submit">${esc(textoBoton)}</button>
    </div>
  </form>`
  const form = dlg.querySelector('form')

  const tipoActual = () => form.elements.tipo?.value || tipoFijo || 'gasto'
  const refrescarCategorias = (actual) => {
    for (const c of campos.filter((c) => c.type === 'categoria')) {
      form.elements[c.name].innerHTML = opcionesCategoria(categorias, tipoActual(), actual)
    }
  }

  // Valores iniciales
  for (const c of campos) {
    const v = valores[c.name]
    const el = form.elements[c.name]
    if (!el || c.type === 'categoria') continue
    if (c.type === 'tipo') {
      const valor = v || 'gasto'
      form.querySelectorAll(`input[name=${c.name}]`).forEach((r) => (r.checked = r.value === valor))
    } else if (c.type === 'checkbox') el.checked = !!v
    else if (v != null) el.value = v
  }
  refrescarCategorias(valores.categoria)
  form.querySelectorAll('input[name=tipo]').forEach((r) => r.addEventListener('change', () => refrescarCategorias()))

  return new Promise((resolve) => {
    const cerrar = (res) => {
      dlg.close()
      resolve(res)
    }
    form.querySelector('[data-cerrar]').onclick = () => cerrar(null)
    dlg.oncancel = () => resolve(null)
    form.onsubmit = async (e) => {
      e.preventDefault()
      const msg = form.querySelector('.msg')
      if (!form.checkValidity()) {
        form.reportValidity()
        return
      }
      const datos = {}
      for (const c of campos) {
        const el = form.elements[c.name]
        if (c.type === 'checkbox') datos[c.name] = el.checked
        else if (c.type === 'number') datos[c.name] = el.value === '' ? null : Number(el.value)
        else if (c.type === 'tipo') datos[c.name] = tipoActual()
        else datos[c.name] = el.value.trim() === '' ? null : el.value.trim()
      }
      const btn = form.querySelector('button[type=submit]')
      btn.disabled = true
      msg.textContent = ''
      try {
        await onGuardar(datos)
        cerrar(datos)
      } catch (err) {
        msg.textContent = err.message
        btn.disabled = false
      }
    }
    dlg.showModal()
    form.querySelector('input:not([type=radio]):not([type=hidden]), select')?.focus()
  })
}

/** Diálogo de elección: elegir({ titulo, texto, opciones: [{ valor, label, clase }] }) -> valor | null */
export function elegir({ titulo, texto, opciones }) {
  dlg.innerHTML = `<div class="form-dlg elegir">
    <h2>${esc(titulo)}</h2>
    <p class="muted">${esc(texto)}</p>
    <div class="opciones">
      ${opciones.map((o, i) => `<button type="button" class="${o.clase || ''}" data-i="${i}">${esc(o.label)}</button>`).join('')}
      <button type="button" class="secundario" data-cancelar>Cancelar</button>
    </div>
  </div>`
  return new Promise((resolve) => {
    const fin = (v) => {
      dlg.close()
      resolve(v)
    }
    dlg.oncancel = () => resolve(null)
    dlg.querySelector('[data-cancelar]').onclick = () => fin(null)
    dlg.querySelectorAll('[data-i]').forEach((b) => (b.onclick = () => fin(opciones[+b.dataset.i].valor)))
    dlg.showModal()
    dlg.querySelector('[data-cancelar]').focus()
  })
}
