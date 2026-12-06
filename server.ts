import 'dotenv/config';
import express from 'express';
import path from 'path';
import aiDiagnosisHandler from './api/ai-diagnosis.ts';

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.disable('x-powered-by');
  app.use(express.json({ limit: '64kb' }));

  // 보안 및 검색엔진 색인 방지 헤더 (임베드 허용을 위해 X-Frame-Options 미설정)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    next();
  });

  // Serverless AI API와 동일한 엔드포인트
  app.post('/api/ai-diagnosis', async (req, res) => {
    await aiDiagnosisHandler(req, res);
  });

  app.all('/api/ai-diagnosis', (_req, res) => {
    res.status(405).json({ error: '허용되지 않은 요청 방식입니다.' });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
