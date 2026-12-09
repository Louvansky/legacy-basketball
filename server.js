import { fileURLToPath, pathToFileURL } from 'node:url';
import express from 'express';
import api from './src/routes/api.js';

const publicDirectory = fileURLToPath(new URL('./public/', import.meta.url));
const app = express();

app.disable('x-powered-by');
app.use('/api', api);
app.get('/', (_request, response) => {
  response.sendFile('index.html', { root: publicDirectory });
});
app.use(express.static(publicDirectory));
app.use((_request, response) => {
  response.status(404).type('text').send('Page not found. Visit / to return to LEGACY Basketball.');
});
app.use((error, request, response, next) => {
  if (response.headersSent) return next(error);
  console.error(error);
  if (request.originalUrl.split('?')[0].startsWith('/api/')) {
    return response.status(500).json({ error: 'An unexpected server error occurred.' });
  }
  response.status(500).type('text').send('An unexpected server error occurred. Please try again.');
});

if (!process.env.VERCEL && process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = process.env.PORT || 3000;
  app.listen(port, () => console.log(`LEGACY Basketball is running on http://localhost:${port}`));
}

export default app;
