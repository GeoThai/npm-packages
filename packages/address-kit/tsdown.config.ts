import { defineConfig, type UserConfig } from 'tsdown';

const config: UserConfig = defineConfig({
  entry: ['src/index.ts', 'src/abolished.ts', 'src/element.ts', 'src/react.tsx', 'src/types.ts'],
  platform: 'neutral',
  deps: {
    neverBundle: [
      '@geothai/core',
      '@geothai/core/abolished',
      '@geothai/core/types',
      'react',
      'react/jsx-runtime',
    ],
  },
  exports: true,
  publint: { level: 'suggestion' },
  attw: { profile: 'esm-only', level: 'error' },
});

export default config;
