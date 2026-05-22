export default {
    apps: [{
        name: 'itta-api',
        script: './dist/server.js',
        env: {
            NODE_ENV: 'development',
        },
        env_production: {
            NODE_ENV: 'production',
        }
    }]
}