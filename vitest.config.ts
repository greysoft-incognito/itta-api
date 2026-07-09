import { URL, fileURLToPath } from 'node:url'

import { defineConfig } from 'vitest/config'
import swc from 'unplugin-swc'

const resolvePath = (path: string) => fileURLToPath(new URL(path, import.meta.url))

export default defineConfig({
    plugins: [
        swc.vite({
            jsc: {
                parser: {
                    syntax: 'typescript',
                    decorators: true,
                },
                transform: {
                    decoratorMetadata: true,
                    legacyDecorator: true,
                },
                target: 'es2021',
            },
        }) as never,
    ],
    resolve: {
        alias: {
            '@': resolvePath('./src'),
            'src': resolvePath('./src'),
            '@app': resolvePath('./src/app'),
            '@core': resolvePath('./src/core'),
            '@controllers': resolvePath('./src/app/http/controllers'),
            '@models': resolvePath('./src/app/models'),
        },
    },
    test: {
        environment: 'node',
        include: ['tests/**/*.{test,spec}.?(c|m)[jt]s?(x)'],
        // Seed the demo population once, in isolation, before any worker starts.
        globalSetup: ['./tests/setup/global-seed.ts'],
        // Tests share one Postgres DB; run files serially so concurrent creates/
        // deletes in different files can't interfere (the suite was flaky otherwise).
        fileParallelism: false,
        env: {
            NODE_ENV: 'test',
            VERBOSITY: '0',
            // Jobs run inline in tests (no worker); keep this regardless of the
            // local .env, which may point QUEUE_CONNECTION at database/redis.
            QUEUE_CONNECTION: 'sync',
        },
    },
})
