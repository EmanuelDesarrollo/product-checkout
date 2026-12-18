/** @type {import('jest').Config} */
module.exports = {
  rootDir: '.',
  roots: ['<rootDir>/src'],
  testEnvironment: '<rootDir>/test/jsdom-environment.cjs',
  setupFilesAfterEnv: ['<rootDir>/jest.setup.ts'],
  transform: {
    // Jest corre en CommonJS, así que en tests se sobrescriben los ajustes de módulos pensados para Vite.
    '^.+\\.tsx?$': [
      'ts-jest',
      {
        tsconfig: {
          jsx: 'react-jsx',
          module: 'CommonJS',
          moduleResolution: 'Node',
          esModuleInterop: true,
          isolatedModules: true,
        },
      },
    ],
  },
  moduleNameMapper: {
    // import.meta.env (Vite) no existe en CommonJS: en tests se usa un stub de la config.
    '(^|/)config/env$': '<rootDir>/test/env-stub.cjs',
    '\\.module\\.css$': 'identity-obj-proxy',
    '\\.css$': '<rootDir>/test/style-stub.cjs',
    '\\.(webp|png|jpg|svg)$': '<rootDir>/test/file-stub.cjs',
  },
  collectCoverageFrom: [
    'src/**/*.{ts,tsx}',
    '!src/main.tsx',
    '!src/**/index.ts',
    '!src/**/*.d.ts',
    // Solo lee import.meta.env (config); en tests se reemplaza por un stub.
    '!src/shared/config/env.ts',
  ],
  coverageDirectory: 'coverage',
  coverageReporters: ['text', 'lcov', 'json-summary'],
  coverageThreshold: {
    global: { statements: 80, branches: 80, functions: 80, lines: 80 },
  },
};
