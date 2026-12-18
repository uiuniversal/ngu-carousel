import { defineConfig } from 'eslint/config';
import angular from 'angular-eslint';
import nx from '@nx/eslint-plugin';
import storybook from 'eslint-plugin-storybook';

export default defineConfig([
  { ignores: ['**/dist', '**/node_modules', '**/reports', '**/tmp'] },
  ...storybook.configs['flat/recommended'],
  {
    files: ['**/.storybook/main.@(js|cjs|mjs|ts)'],
    rules: {
      'storybook/no-uninstalled-addons': [
        'error',
        { packageJsonLocation: new URL('./package.json', import.meta.url).pathname }
      ]
    }
  },
  ...nx.configs['flat/base'],
  {
    files: ['**/*.ts'],
    extends: [...angular.configs.tsRecommended],
    processor: angular.processInlineTemplates,
    rules: {
      '@angular-eslint/component-selector': [
        'error',
        { prefix: 'app', style: 'kebab-case', type: 'element' }
      ],
      '@angular-eslint/directive-selector': [
        'error',
        { prefix: 'app', style: 'camelCase', type: 'attribute' }
      ]
    }
  },
  {
    files: ['**/*.html'],
    extends: [...angular.configs.templateRecommended]
  },
  {
    files: ['**/*.ts', '**/*.tsx', '**/*.js', '**/*.jsx'],
    rules: {
      '@nx/enforce-module-boundaries': [
        'error',
        {
          enforceBuildableLibDependency: true,
          allow: [],
          depConstraints: [{ sourceTag: '*', onlyDependOnLibsWithTags: ['*'] }]
        }
      ]
    }
  }
]);
