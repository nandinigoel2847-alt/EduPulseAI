import dotenv from 'dotenv';
import express from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { initializeDatabase } from './server/db/connection.js';
import { seedDatabaseIfEmpty } from './server/db/seed.js';
import { runRiskPredictionPipeline } from './server/ml/riskEngine.js';
import adminRoutes from './server/routes/adminRoutes.js';
import aiRoutes from './server/routes/aiRoutes.js';
import attendanceRoutes from './server/routes/attendanceRoutes.js';
import authRoutes from './server/routes/authRoutes.js';
import dashboardRoutes from './server/routes/dashboardRoutes.js';
import mlRoutes from './server/routes/mlRoutes.js';
import studentRoutes from './server/routes/studentRoutes.js';
import { generateRecommendationsForAllStudents } from './server/services/recommendationService.js';

dotenv.config();

async function startServer() {
  // Initialize SQLite schema, demonstration dataset, ML risk pipeline, and recommendations
  initializeDatabase();
  seedDatabaseIfEmpty();
  runRiskPredictionPipeline();
  generateRecommendationsForAllStudents();

  const app = express();
  const PORT = 3000;

  app.set('trust proxy', 1);
  app.use(express.json({ limit: '2mb' }));

  // API routes
  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'EduPulse AI Backend' });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/dashboard', dashboardRoutes);
  app.use('/api/students', studentRoutes);
  app.use('/api/attendance', attendanceRoutes);
  app.use('/api/ml', mlRoutes);
  app.use('/api/ai', aiRoutes);
  app.use('/api', adminRoutes);

  if (process.env.NODE_ENV === 'production') {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`EduPulse AI running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start EduPulse AI server:', err);
  process.exit(1);
});
