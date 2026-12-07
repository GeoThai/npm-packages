import { defineConfig, type UserConfig } from 'tsdown';

const config: UserConfig = defineConfig({
  entry: ['src/index.ts', 'src/abolished.ts', 'src/types.ts'],
  platform: 'neutral',
  exports: true,
  publint: { level: 'suggestion' },
  attw: { profile: 'esm-only', level: 'error' },
});

export default config;
