module.exports = {
  root: true,
  parser: '@typescript-eslint/parser',
  plugins: ['@typescript-eslint'],
  extends: [
    'eslint:recommended',
    'plugin:@typescript-eslint/recommended',
    'prettier'
  ],
  ignorePatterns: ['**/dist/**', '**/.next/**', '**/node_modules/**'],
  env: {
    es2021: true,
    node: true
  }
};
