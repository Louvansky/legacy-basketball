# Testing

## Automated checks

Run `npm ci` and `npm test` with Node.js 22. The tests start Express on an ephemeral loopback port and exercise the homepage, static assets, health response, invalid query, unsupported method and missing routes. They also check empty storage, save round-tripping, ordering, duplicate IDs, malformed JSON and unsupported versions.

## Browser smoke check

1. Start the app with `npm start` and open http://localhost:3000 in a clean browser profile.
2. Check that all three cards say “In development” and that the hero link moves to Game modes.
3. Check that the page has no horizontal overflow at desktop, tablet and narrow mobile sizes. The cards should stack on mobile.
4. With fresh storage, verify that Continue Game reports no saved games.
5. In the browser console, use the save module to create a temporary test record in the clean profile.

   ```js
   const { writeSaves } = await import('/js/saves.js');
   writeSaves(localStorage, [{
     id: 'smoke-check', name: 'Smoke check', mode: 'mygm',
     updatedAt: new Date().toISOString(), state: {},
   }]);
   ```

6. Reload and verify that the record appears. In the test profile, change `legacy-basketball:saves` to malformed JSON and reload to verify the error message. Clear the test profile when finished.

## Foundation results

- `npm test` passed both tests on Node.js 22.22.0.
- Headless Chrome passed at 1440, 768 and 320 CSS pixels with no horizontal overflow or JavaScript page errors. The checks covered card layout, hero navigation, an empty browser, a persisted save, malformed data and blocked storage.
- GitHub's repository API reported public visibility.
- Live Vercel verification is pending. Once deployed, repeat the browser checks and confirm that `GET /api/health` returns HTTP 200 with `{"status":"ok"}`.
