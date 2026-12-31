// Simple script to clear Vite cache
const fs = require('fs');
const path = require('path');
const cacheDir = path.join('C:\\Users\\Hanae\\Desktop\\rosee', 'node_modules\\.vite');
try {
  if (fs.existsSync(cacheDir)) {
    fs.rmSync(cacheDir, { recursive: true, force: true });
    console.log('Vite cache cleared');
  } else {
    console.log('No Vite cache found');
  }
} catch (e) {
  console.error('Error clearing cache:', e.message);
}