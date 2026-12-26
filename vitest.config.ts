import { defineConfig } from 'vitest/config';
// Keep the season simulations and exhaustive raster/camera checks from competing for every CPU.
export default defineConfig({ test: { include: ['tests/**/*.test.ts'], maxWorkers: 2 } });
