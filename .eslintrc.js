module.exports = {
    parser: '@typescript-eslint/parser',
    extends: [
        'airbnb',
        'airbnb-typescript',
        'plugin:react/recommended',
    ],
    parserOptions: {
        project: ['tsconfig.eslint.json'],
        ecmaFeatures: {
            jsx: true,
        },
    },
    plugins: [
        'react',
        'import',
        'import-newlines',
        'jsdoc',
        '@adguard/logger-context',
    ],
    env: {
        browser: true,
        node: true,
    },
    globals: {
        adguard: 'readonly',
    },
    settings: {
        react: {
            pragma: 'React',
            version: 'detect',
        },
        'import/resolver': {
            node: {
                extensions: ['.js', '.jsx', '.ts', '.tsx', '.json'],
            },
        },
    },
    rules: {
        'import/order': [
            'error',
            {
                groups: [
                    'builtin',
                    'external',
                    'internal',
                    'parent',
                    'sibling',
                    'index',
                    'object',
                ],
                pathGroups: [
                    // Place all react libraries after external
                    {
                        pattern: '*react*',
                        group: 'external',
                        position: 'before',
                    },
                    // Place all our libraries after react-like
                    {
                        pattern: '@adguard/*',
                        group: 'external',
                        position: 'after',
                    },
                    // Separate group for all .pcss styles
                    {
                        pattern: '*.pcss',
                        group: 'object',
                        patternOptions: { matchBase: true },
                        position: 'after',
                    },
                ],
                pathGroupsExcludedImportTypes: ['builtin', 'react'],
                'newlines-between': 'always',
                // To include "side effect imports" in plugin checks
                // (like "import 'styles.pcss';")
                warnOnUnassignedImports: true,
            },
        ],
        'max-len': ['error', 120, 2, {
            ignoreUrls: true,
            ignoreComments: false,
            ignoreRegExpLiterals: true,
            ignoreStrings: true,
            ignoreTemplateLiterals: true,
        }],
        'no-shadow': 0,
        '@typescript-eslint/no-shadow': 0,
        '@typescript-eslint/explicit-function-return-type': 'off',
        '@typescript-eslint/consistent-type-imports': [
            'error',
            {
                prefer: 'type-imports',
                fixStyle: 'inline-type-imports',
            },
        ],
        'react/jsx-filename-extension': [1, { extensions: ['.js', '.jsx', '.ts', '.tsx'] }],
        'import/no-extraneous-dependencies': 0,
        'import/no-unassigned-import': ['error', {
            allow: ['**/*.pcss'],
        }],
        // TODO: remove rule
        'import/no-cycle': 0,
        indent: ['error', 4, {
            SwitchCase: 1,
            ignoredNodes: [
                'PropertyDefinition[decorators]',
                'PropertyDefinition[decorators] > .value',
            ],
        }],
        'react/jsx-indent': 'off',
        'react/jsx-indent-props': 'off',
        '@typescript-eslint/indent': ['error', 4, {
            SwitchCase: 1,
            ignoredNodes: [
                'PropertyDefinition[decorators]',
                'PropertyDefinition[decorators] > .value',
            ],
        }],
        'no-underscore-dangle': 'off',
        'react/destructuring-assignment': [
            'error',
            'always',
            {
                ignoreClassFields: true,
            },
        ],
        'react/function-component-definition': 0,
        'jsx-a11y/label-has-associated-control': [2, {
            labelComponents: ['label'],
            labelAttributes: ['htmlFor'],
            controlComponents: ['input'],
        }],
        'jsx-a11y/control-has-associated-label': [2, {
            ignoreElements: [
                'button',
                'input',
            ],
        }],
        'jsx-a11y/label-has-for': 'off',
        'jsx-a11y/click-events-have-key-events': 'off',
        'jsx-a11y/no-noninteractive-element-interactions': 'off',
        'jsx-a11y/anchor-is-valid': 'off',
        'jsx-a11y/no-static-element-interactions': 'off',
        // Since we do not use prop-types
        'react/prop-types': 'off',
        'react/require-default-props': 'off',
        'class-methods-use-this': 'off',
        'import/prefer-default-export': 'off',
        'arrow-body-style': 'off',
        'react/display-name': 'off',
        'import-newlines/enforce': ['error', { items: 3, 'max-len': 120 }],
        'import/extensions': [
            'error',
            'ignorePackages',
            {
                js: 'never',
                jsx: 'never',
                ts: 'never',
                tsx: 'never',
            },
        ],
        'no-console': 'error',
        '@typescript-eslint/explicit-member-accessibility': [
            'error',
            {
                accessibility: 'explicit',
                overrides: {
                    accessors: 'explicit',
                    constructors: 'no-public',
                    methods: 'explicit',
                    properties: 'explicit',
                    parameterProperties: 'explicit',
                },
            },
        ],
        'jsdoc/require-hyphen-before-param-description': ['error', 'never', {
            tags: {
                param: 'never',
                returns: 'never',
                throws: 'never',
                property: 'never',
            },
        }],
        '@typescript-eslint/lines-around-comment': ['error', {
            beforeBlockComment: true,
            allowArrayStart: true,
            allowBlockStart: true,
            allowClassStart: true,
            allowEnumStart: true,
            allowInterfaceStart: true,
            allowModuleStart: true,
            allowObjectStart: true,
            allowTypeStart: true,
            ignorePattern: '^(?!\\*)',
        }],
        // Check that every logger call has a context tag.
        '@adguard/logger-context/require-logger-context': ['error', {
            contextModuleName: 'vpn',
            loggerVariableName: 'log',
        }],
    },
    overrides: [
        {
            // The CI scripts run in Node.js and send their GitHub API requests
            // one after another. The rules that keep `for...of`, `await` in a
            // loop and `continue` out of the browser bundles do not apply.
            files: ['scripts/**/*.mjs'],
            rules: {
                'no-restricted-syntax': [
                    'error',
                    {
                        selector: 'ForInStatement',
                        message: 'Use Object.keys(), Object.values() or Object.entries() instead of for...in.',
                    },
                    {
                        selector: 'LabeledStatement',
                        message: 'Labels make the code hard to follow.',
                    },
                    {
                        selector: 'WithStatement',
                        message: 'The with statement is not allowed in strict mode.',
                    },
                ],
                'no-await-in-loop': 'off',
                'no-continue': 'off',
            },
        },
        {
            // An export without a description usually means its JSDoc block
            // was left above another declaration.
            files: ['tests/e2e-nightly/**/*.ts', 'scripts/**/*.mjs'],
            rules: {
                'jsdoc/require-jsdoc': ['error', {
                    publicOnly: { esm: true, cjs: false },
                    require: {
                        ArrowFunctionExpression: true,
                        ClassDeclaration: true,
                        FunctionDeclaration: true,
                        FunctionExpression: true,
                        MethodDefinition: false,
                    },
                }],
            },
        },
    ],
};
