module.exports = {
  apps: [
    {
      name: 'lovory',
      script: './backend/dist/index.js',
      cwd: '/www/wwwroot/lovory/current',
      instances: 1,
      exec_mode: 'fork',
      autorestart: true,
      max_memory_restart: '512M',
      env: {
        NODE_ENV: 'production',
        HOST: '127.0.0.1',
        PORT: '32959',
        ENV_FILE: '/www/wwwroot/lovory/shared/.env',
        DATA_DIR: '/www/wwwroot/lovory/shared/data',
        STATIC_DIR: '/www/wwwroot/lovory/current/frontend/dist',
      },
    },
  ],
};
