import { defineConfig } from 'vite'

// En GitHub Pages la app vive en https://USUARIO.github.io/NOMBRE-REPO/
// El workflow pasa BASE_PATH=/NOMBRE-REPO/ automáticamente.
export default defineConfig({
  base: process.env.BASE_PATH || '/',
})
