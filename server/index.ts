import express from 'express';
import cors from 'cors';
import fs from 'node:fs';
import path from 'node:path';
import { initSchema } from './db.ts';
import { seedDatabaseIfEmpty } from './seed.ts';
import apiRouter from './routes.ts';

initSchema();
seedDatabaseIfEmpty();

const app = express();
const PORT = parseInt(process.env.PORT || '3456', 10);

app.use(cors());
app.use(express.json({ limit: '10mb' }));

app.use('/api', apiRouter);

// Serve built frontend in production (or when dist/ exists)
const distDir = path.resolve(process.cwd(), 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('/{*splat}', (_req, res) => {
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

app.listen(PORT, () => {
  console.log(`\n✅ ระบบบัญชีคุมยอดและตัดงบประมาณ พร้อมใช้งานแล้ว!`);
  console.log(`   👉 เปิดเว็บไซต์ได้ที่: http://localhost:${PORT}\n`);
});
