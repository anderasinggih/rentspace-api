module.exports = {
  apps: [
    {
      name: "rentalplus-web",
      cwd: __dirname,
      script: "npm",
      args: "run start",
      instances: 1,
      autorestart: true,
      max_memory_restart: "768M",
      env: {
        NODE_ENV: "production",
        PORT: 3000,
      },
    },
    {
      name: "rentalplus-wa-bot",
      cwd: `${__dirname}/wa-bot`,
      script: "index.js",
      instances: 1,
      autorestart: true,
      max_memory_restart: "512M",
      env: {
        NODE_ENV: "production",
      },
    },
  ],
};
