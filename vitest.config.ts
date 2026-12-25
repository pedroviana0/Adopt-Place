import { defineConfig } from 'vitest/config'

export default defineConfig({
  resolve: {
    tsconfigPaths: true,
  },
  test: {
    environment: 'node',
    setupFiles: ['__tests__/setup.ts'],
    include: ['__tests__/**/*.test.ts'],
    // O next-auth importa `next/server` sem extensao, que o Node sozinho nao resolve.
    server: { deps: { inline: ['next-auth'] } },
  },
})