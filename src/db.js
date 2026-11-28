// Acceso a datos en Supabase
import { supabase } from './supabase.js'
import { PALETA, hoy, sumarMeses, fechaConDia } from './util.js'

const ok = ({ data, error }) => {
  if (error) throw new Error(error.message)
  return data
}

export const db = {
  listar: (tabla, orden = 'created_at', asc = true) =>
    supabase.from(tabla).select('*').order(orden, { ascending: asc }).then(ok),
  crear: (tabla, fila) => supabase.from(tabla).insert(fila).select().then(ok),
  actualizar: (tabla, id, cambios) => supabase.from(tabla).update(cambios).eq('id', id).select().single().then(ok),
  borrar: (tabla, id) => supabase.from(tabla).delete().eq('id', id).then(ok),
  borrarVarios: (tabla, ids) => supabase.from(tabla).delete().in('id', ids).then(ok),
  movimientosDeRecurrente: (id) =>
    supabase.from('movimientos').select('id,fecha,monto').eq('recurrente_id', id).order('fecha', { ascending: true }).then(ok),
  borrarMovimientosDeRecurrente: (id) => supabase.from('movimientos').delete().eq('recurrente_id', id).then(ok),

  movimientos: ({ desde, hasta, columnas = '*' } = {}) => {
    let q = supabase.from('movimientos').select(columnas)
    if (desde) q = q.gte('fecha', desde)
    if (hasta) q = q.lt('fecha', hasta)
    return q.order('fecha', { ascending: false }).order('created_at', { ascending: false }).then(ok)
  },

  guardarPresupuesto: (categoria, monto) =>
    supabase.from('presupuestos').upsert({ categoria, monto }, { onConflict: 'user_id,categoria' }).then(ok),
  borrarPresupuesto: (categoria) => supabase.from('presupuestos').delete().eq('categoria', categoria).then(ok),

  // Renombra una categoría y actualiza todo lo que la usa
  async renombrarCategoria(cat, nuevoNombre, color) {
    await db.actualizar('categorias', cat.id, { nombre: nuevoNombre, color })
    if (nuevoNombre !== cat.nombre) {
      for (const tabla of ['movimientos', 'recurrentes', 'presupuestos']) {
        let q = supabase.from(tabla).update({ categoria: nuevoNombre }).eq('categoria', cat.nombre)
        if (tabla !== 'presupuestos') q = q.eq('tipo', cat.tipo)
        ok(await q)
      }
    }
  },
}

const POR_DEFECTO = {
  ingreso: ['Salario', 'Bonificación', 'Freelance', 'Inversiones', 'Otro ingreso'],
  gasto: ['Vivienda', 'Comida', 'Transporte', 'Servicios', 'Salud', 'Educación', 'Entretenimiento', 'Ropa', 'Deudas', 'Ahorro', 'Otro gasto'],
}

export async function asegurarCategorias() {
  const actuales = await db.listar('categorias', 'nombre')
  if (actuales.length) return actuales
  const filas = Object.entries(POR_DEFECTO).flatMap(([tipo, nombres]) =>
    nombres.map((nombre, i) => ({ tipo, nombre, color: PALETA[i % PALETA.length] }))
  )
  await db.crear('categorias', filas)
  return db.listar('categorias', 'nombre')
}

// Registra los movimientos recurrentes cuya fecha ya llegó y no se han generado
export async function generarRecurrentes(recurrentes) {
  const hoyStr = hoy()
  let creados = 0
  for (const r of recurrentes.filter((r) => r.activo)) {
    let ym = r.ultimo_generado ? sumarMeses(r.ultimo_generado.slice(0, 7), 1) : r.desde.slice(0, 7)
    const filas = []
    for (let i = 0; i < 36; i++, ym = sumarMeses(ym, 1)) {
      const fecha = fechaConDia(ym, r.dia)
      if (fecha > hoyStr) break
      if (fecha < r.desde) continue
      filas.push({ tipo: r.tipo, categoria: r.categoria, descripcion: r.descripcion, monto: r.monto, fecha, recurrente_id: r.id })
    }
    if (!filas.length) continue
    await db.crear('movimientos', filas)
    const ultimo = filas[filas.length - 1].fecha
    await db.actualizar('recurrentes', r.id, { ultimo_generado: ultimo })
    r.ultimo_generado = ultimo
    creados += filas.length
  }
  return creados
}
