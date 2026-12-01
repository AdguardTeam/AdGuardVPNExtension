module.exports = {
    extends: '../.eslintrc.js',
    parserOptions: {
        project: [require.resolve('../tsconfig.eslint.json')],
    },
    ignorePatterns: ['.eslintrc.js'],
    rules: {
        '@typescript-eslint/explicit-function-return-type': [
            'error',
            {
                // to not enforce it for cases like this -> useEffect(() => {})
                allowHigherOrderFunctions: true,
            },
        ],
        "jsdoc/require-returns": ['error', {
            checkGetters: false,
            // Added react components to exclusions
            contexts: [
                'ArrowFunctionExpression:not(:has(TSTypeAnnotation TSTypeReference Identifier[name="ReactElement"]))',
                'FunctionDeclaration:not(:has(TSTypeAnnotation TSTypeReference Identifier[name="ReactElement"]))',
            ]
        }]
    },
    overrides: [
        {
            files: ['content-scripts/geoSpoofing/**/*.ts'],
            rules: {
                'no-restricted-imports': ['error', {
                    patterns: [
                        {
                            group: [
                                '**/common/*',
                                '!**/common/geoSpoofing',
                                '**/common/geoSpoofing/*',
                                '!**/common/geoSpoofing/types',
                            ],
                            message: 'Geo-spoofing scripts are injected into pages and must stay tiny: only imports from common/geoSpoofing/types are allowed.',
                        },
                        {
                            group: ['**/background/**', '**/popup/**', '**/options/**'],
                            message: 'Geo-spoofing scripts are injected into pages and must not pull extension-context code into the page bundle.',
                        },
                    ],
                }],
            },
        },
    ],
};
