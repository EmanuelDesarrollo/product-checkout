/** @type {import('jest').Config} */
module.exports = {
  rootDir: 'src',
  testEnvironment: 'node',
  testRegex: '.*\\.spec\\.ts$',
  transform: { '^.+\\.ts$': ['ts-jest', { tsconfig: '<rootDir>/../tsconfig.json' }] },
  moduleFileExtensions: ['ts', 'js', 'json'],
  collectCoverageFrom: [
    '**/*.ts',
    // Solo arranque y wiring (exclusiones permitidas por las reglas del proyecto): aquí no hay lógica.
    '!main.ts',
    '!lambda.ts',
    // Entry points de scripts (solo wiring); su lógica se testea en infrastructure.
    '!scripts/**',
    '!**/*.module.ts',
    '!**/index.ts',
    '!**/*.d.ts',
  ],
  coverageDirectory: '../coverage',
  coverageReporters: ['text', 'lcov', 'json-summary'],
  coverageThreshold: {
    global: { statements: 80, branches: 80, functions: 80, lines: 80 },
  },
};
