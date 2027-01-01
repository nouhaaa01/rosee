// Kill process on port 3000
const { exec } = require('child_process');
exec('kill $(lsof -t -i:3000) 2>/dev/null || true', (err) => {
  console.log('Port kill attempted');
});
setTimeout(() => process.exit(), 100);