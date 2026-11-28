# Finanzas personales

App web privada para controlar tus ingresos, gastos, presupuestos y metas de ahorro, con los datos en Supabase.

**En línea:** https://estebansalcedo13.github.io/finanzas-personales/

## Funciones

- **Resumen:** ingresos, gastos, balance y tasa de ahorro del mes; comparación con el mes anterior; gráfico de ingresos vs gastos de los últimos 12 meses (con vista de tabla); gastos por categoría con el avance del presupuesto.
- **Movimientos:** registrar, editar y borrar; filtrar por período (mes, año o todo), tipo, categoría y texto; exportar a CSV para Excel.
- **Presupuestos:** límite mensual por categoría con aviso al 80 % y al pasarte.
- **Recurrentes:** salario, arriendo, servicios o suscripciones que se registran solos cada mes cuando llega su fecha (se pueden pausar).
- **Metas de ahorro:** objetivo, avance, fecha límite y cuánto ahorrar al mes para llegar; los aportes pueden registrarse como gasto en "Ahorro".
- **Categorías:** crea, renombra (actualiza todo lo que la usa), cambia el color o borra.

## Base de datos

En Supabase > **SQL Editor** ejecuta, en orden:

1. `supabase/schema.sql` — tabla de movimientos.
2. `supabase/002_robusta.sql` — categorías, presupuestos, recurrentes y metas.

Todas las tablas tienen Row Level Security: cada usuario solo ve lo suyo y los visitantes sin sesión no tienen acceso.

## Desarrollo local

1. Copia `.env.example` a `.env` con tu `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY` (Project Settings > API Keys).
2. `npm install` y `npm run dev`, luego abre http://localhost:5173.

## Publicación (GitHub Pages)

Cada push a `main` compila y publica con `.github/workflows/deploy.yml`. Las variables del repo (**Settings > Secrets and variables > Actions > Variables**) son:

- `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (obligatorias)
- `VITE_MONEDA` (opcional, por defecto COP)
- `VITE_PERMITIR_REGISTRO` (pon `false` para ocultar "Crear cuenta")

La anon/publishable key es pública por diseño; lo que protege los datos es el login + RLS.

## Privacidad (solo tú)

1. Crea tu cuenta en la app.
2. En Supabase > **Authentication > Sign In / Providers**, desactiva **"Allow new users to sign up"** y guarda.
3. Opcional: `VITE_PERMITIR_REGISTRO=false` en las variables del repo.

Nunca uses ni publiques la `service_role` key.
