module.exports = {
  apps: [
    {
      name: 'imci',
      script: 'server.js',
      args: '8099',
      cwd: '/home/kenjesryl/Projects/imci-app',
      instances: 1,
      autorestart: true,
      max_memory_restart: '200M',
      env: { NODE_ENV: 'production' },
    },
  ],
};
