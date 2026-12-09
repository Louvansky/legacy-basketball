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

## Shared simulation milestone

`npm test` passed 5 tests on Node.js 22.22.0. Simulation coverage includes seeded roster generation, same-seed replay, distinct player IDs, position coverage, verified ratings, and input validation for malformed JSON, unknown teams, duplicate teams, invalid levels, invalid seeds, unsupported media types and oversized requests.

The balance suite simulated each of the six matchups at each level with seeds 0–199, alternating home court. Every game reconciled player totals, team points, period points, shooting attempts, steals, blocks and five-player floor time. Overtime started only after a tie and every game finished with a winner.

| Level | Games | Mean points per team | 10th–90th percentile | Min–max | Harbor wins vs. Mesa | Overtime games |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| High school | 1,200 | 64.3 | 48–82 | 25–111 | 190/200 (95.0%) | 22 |
| College | 1,200 | 74.9 | 57–94 | 34–124 | 193/200 (96.5%) | 22 |
| Professional | 1,200 | 111.8 | 92–132 | 57–161 | 181/200 (90.5%) | 25 |

Two professional games reached multiple overtimes. Means were within the suite's development target bands. Harbor was the strongest and Mesa the weakest roster in the catalog. That pairing is still lopsided, especially in college. The scoring tails are wide, and the bands are initial tuning targets. The engine still needs calibration against representative basketball data and more roster styles.

Headless Chrome passed at 1440 and 320 CSS pixels. The checks covered navigation from the homepage, level and team selection, duplicate team feedback, repeat seed results, period and player tables, API error display and no page overflow.
