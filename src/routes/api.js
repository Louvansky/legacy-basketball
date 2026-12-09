import { Router } from 'express';

const api = Router();

api.route('/health')
  .get((request, response) => {
    response.set('Cache-Control', 'no-store');
    if (Object.keys(request.query).length) {
      return response.status(400).json({ error: 'The health endpoint does not accept query parameters.' });
    }
    response.json({ status: 'ok' });
  })
  .all((_request, response) => {
    response.set('Allow', 'GET, HEAD').status(405).json({ error: 'Use GET to check service health.' });
  });

api.use((_request, response) => {
  response.status(404).json({ error: 'API endpoint not found.' });
});

export default api;
