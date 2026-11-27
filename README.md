# Finanzas personales

App web para registrar tu salario/ingresos y tus gastos, guardados en Supabase.

## Configuración

1. Crea un proyecto en https://supabase.com.
2. En **SQL Editor**, pega y ejecuta `supabase/schema.sql` (crea la tabla `movimientos` con seguridad por usuario).
3. En **Project Settings > API** copia la *Project URL* y la *anon public key*.
4. Copia `.env.example` a `.env` y pon esos valores (y tu moneda en `VITE_MONEDA`).
5. Instala y arranca:

   ```bash
   npm install
   npm run dev
   ```

6. Abre http://localhost:5173, crea tu cuenta y entra.

> Si no quieres confirmar el correo al registrarte: Supabase > Authentication > Providers > Email > desactiva "Confirm email".

## Qué hace

- Registrar ingresos (salario, bonos, freelance…) y gastos por categoría.
- Resumen del mes: ingresos, gastos y balance.
- Gastos por categoría con porcentaje.
- Filtro por mes y eliminar movimientos.
- Cada usuario solo ve sus propios datos (Row Level Security).

## Hacerla privada (solo tú)

Los datos ya son privados: hay que iniciar sesión y la base de datos (RLS) solo deja ver a cada usuario sus propios movimientos. Para que **nadie más pueda crear una cuenta**:

1. Crea tu cuenta desde la app.
2. En Supabase > **Authentication > Sign In / Providers**, desactiva **"Allow new users to sign up"**. Esto bloquea registros nuevos desde el servidor, aunque alguien conozca la URL.
3. En `.env` pon `VITE_PERMITIR_REGISTRO=false` para ocultar el botón "Crear cuenta".

Nunca uses ni publiques la `service_role` key; la app solo necesita la `anon` key.

## Publicar en GitHub Pages

1. Crea un repositorio en GitHub (por ejemplo `finanzas-personales`) y sube este proyecto a la rama `main`.
2. En el repo: **Settings > Pages > Source: GitHub Actions**.
3. En **Settings > Secrets and variables > Actions > Variables**, crea:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
   - `VITE_MONEDA` (opcional, por defecto COP)
   - `VITE_PERMITIR_REGISTRO` (pon `false` cuando ya tengas tu cuenta)
4. Ve a **Actions > Publicar en GitHub Pages > Run workflow** (o haz push). Quedará en `https://TU-USUARIO.github.io/finanzas-personales/`.
5. En Supabase > **Authentication > URL Configuration**, pon esa URL en *Site URL* para que el correo de confirmación te devuelva a la app.

La anon key es pública por diseño (va dentro del JavaScript); lo que protege tus datos es el login + RLS.
