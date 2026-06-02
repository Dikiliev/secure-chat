/** @type {import('ts-jest').JestConfigWithTsJest} */
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  testMatch: ['**/src/**/*.test.ts'],
  // libsodium инициализируется асинхронно — даём запас по времени
  testTimeout: 30000,
};
