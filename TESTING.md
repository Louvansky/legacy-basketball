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

## Rotations and Simulation Lab balancing

The updated suite passed all eight tests on Node.js 22.22.0. It checked 3,600 games across the same six matchups per level and seeds 0–199, with home court alternating. Every game reconciled five-player floor time, period scores, player stats and plus/minus. It also verified distinct roster names, seeded reproducibility, foul trouble, close-game and blowout lineups, and the consistency of single-game and batch API results.

| Level | Mean points per team | Harbor wins vs. Mesa | Top starter / other starters / sixth man / last reserve minutes | DNPs | Overtime games |
| --- | ---: | ---: | ---: | ---: | ---: |
| High school | 61.6 | 185/200 | 25.8 / 22.3 / 15.8 / 1.9 | 1,022 | 22 |
| College | 77.2 | 191/200 | 33.1 / 27.6 / 18.4 / 2.6 | 945 | 15 |
| Professional | 110.4 | 158/200 | 39.2 / 32.7 / 23.4 / 3.1 | 839 | 20 |

The DNP totals each cover 24,000 player-game slots. Mean minutes include DNPs. Harbor's focal scorer ranged from 0–31 points in high school, 2–33 in college and 8–62 in professional games. That scorer shot below 35% on at least five field-goal attempts in 166, 147 and 95 of Harbor's 600 games at each level, respectively.

Primary scorers attempted 16.1–22.0 shots per 36 minutes across the three levels, compared with 5.6–8.5 for defensive specialists. Floor generals averaged 9.8–12.8 assists per 36, compared with 3.2–3.6 for scoring guards. Rim protectors grabbed more rebounds and blocked more shots than the comparison guard archetypes. Isolated runs of 60 seeds per attribute setting confirmed that higher three-point ratings improved volume and accuracy, higher passing improved assists, higher rebounding improved boards and higher defense reduced opponent scoring.

API integration exercised all three batch sizes, seed wraparound, invalid requests and the concurrent-batch limit. The 1,000-game local API run with a competing request took about 1.2 seconds. This is a local measurement.

College's strongest-versus-weakest matchup remains lopsided. Assist rates for floor generals and the tails of the scoring distributions still need calibration with representative basketball data. Substitutions and clock events are approximated at possession boundaries, with foul-out replacements during continuations.

Headless Chrome passed at 1440 and 320 CSS pixels. It verified homepage navigation, pregame comparisons, player profiles, repeated single-game seeds, plus/minus and DNP display, all three batch sizes, duplicate-team feedback and no horizontal page overflow. Live Vercel batch timing was not measured.

## MyCareer freshman season

The full suite passed 11 tests on Node.js 22.22.0, including the existing 3,600-game engine and batch checks. Career tests verified different off-court effects, an academic sit-out, all bulk decision gates, a finished tournament run, standings and season stat accumulation, deterministic save replay, resumed possession clocks and box-score reconciliation, and rejection of invalid profiles or out-of-order actions.

Headless Chrome verified player creation, resumption from the homepage at the same interactive moment, rendering at 1,440 and 320 CSS pixels, possession choices, bulk decision gates, a complete season, the latest box score and access to the existing Simulation Lab. These checks ran locally.

## Four-year high school career

The full suite passed 14 tests on Node.js 22.22.0. The four-year seeded pass finished with 93 varsity team games and 104 news results generated from simulated games. It covered the configurable 22-game schedule, balanced regional home assignments, no double-booking, separate program tracks, academic decisions and postseason gates, a school transfer, summer tryouts and games, camps, senior signing, and career statistics across four seasons. The opposing prospect pool retained a graduating cohort and developed independently of the user.

Version 2 tests verified resumption at the same game moment and migration of a completed original freshman save, including accumulated stats, attributes, and history. The original freshman mode, Simulation Lab, 3,600-game reconciliation suite, and batch API checks also passed.

Headless Chrome passed at 1440 and 320 CSS pixels with school selection, the dashboard, schedules, GPA, prospect rankings, opposing roster inspection, paused save resumption, decision gates, summer events, and sophomore carryover. These checks used the local Express server. Live Vercel behavior remains unverified.

## Player Builder and New Jersey ecosystem

The complete suite passed 19 tests on Node.js 22.22.0. Builder tests distinguished a 5′6″ guard from a 7′0″ center and covered size limits, compatible positions and archetypes, the custom point budget, deterministic bounded growth, and API rejection of invalid builds. The schedule check found 112 unique schools with 56 games per round and no double-booking in the 22-round season. Recruiting tests verified separate visibility and ability, rank gating, academic eligibility and the Division III aid distinction. The version 3 integration check covered actual offscreen prospect statistics and repeatable results. Previous save, Simulation Lab and 3,600-game test cases passed.

A separate seeded version 3 run started a 5′6″ guard at Marion P. Thomas Charter. The player transferred, changed to shooting guard, reached 5′8″, played six AAU games and graduated unranked after four 22-game regular seasons. The run generated 128 news results, recorded four ranking snapshots and replayed identically. A separate Montverde build reached a prep semifinal in a 23-game freshman season.

Headless Chrome passed at desktop and mobile widths. It checked live slider and ceiling updates, the custom point counter, New Jersey school search and filtering, creation, localStorage resume, training and recruiting views, and bulk advancement to the first academic checkpoint. Live Vercel was not checked.

## MyCareer daily life

The full suite passed 23 tests on Node.js 22.22.0. The added tests covered discretionary time and activity conflicts, recurring routines, academic and personal calendar stops, improvement without guaranteed rating gains, training costs, drill performance, contact memory, optional dating, simulated savings, injury and clearance, validated requests and version 3 save replay. The existing 3,600-game engine suite also passed.

A separate seeded version 4 career completed four 22-game seasons and graduated with 24 modeled credits on April 24, 2030. It resolved 20 personal events, logged 777 school days, completed 180 recurring free-throw workouts and earned one signature skill. The completed save replayed identically.

Headless Chrome passed at 1440 and 320 CSS pixels. It verified version 4 creation, daily time use, both interactive drills, coach messaging and inbox, an exam stop, save resumption, and a subsequent family check-in. Live Vercel was not checked.

## Gameplay integration and dashboard overhaul

The complete suite passed 26 tests on Node.js 22.22.0. It covered deterministic routine advancement and old-save behavior, actual game outcomes for rested and fatigued builds, chemistry effects, coach relationships and lineup selection, academics and recruiting eligibility, the recruiting contribution of AAU evidence, affordable travel alternatives, and trace reconciliation against the simulator. The earlier 3,600-game balance suite also passed.

Controlled samples compared the same 100 seeds per condition. The fresh player shot 39.5% and averaged 3.6 points. The fatigued player shot 34.0% and averaged 0.8 points. The chemistry comparison produced 13.8 and 14.5 team assists per game at the two starting chemistry levels. These are controlled results for the tested build and opponents.

A seeded headless Chrome walkthrough started an ordinary floor general at Marion P. Thomas Charter. It set a catch-and-shoot priority, completed 21 automated prep workouts and raised three-point shooting from 61 to 65. Calendar jumps stopped for a family check-in, an exam checkpoint and the varsity rotation evaluation. The coach recognized the competitive reps and the player made the opening lineup. The browser resumed a paused game from the homepage with its score, clock and possession feed intact.

| Interactive game | Team result | Player minutes | Player points | Carry-in fatigue |
| --- | --- | ---: | ---: | ---: |
| Barringer | 62–53 win | 22 | 0 | 0 |
| University High School | 66–80 loss | 22 | 0 | 0 |
| Technology High School | 60–47 win | 23 | 0 | 4 |

The final game followed two game-day workouts. The coach reviewed five assists and three turnovers. The player remained an unknown, unranked prospect, with visibility rising from 6 to 8. This walkthrough illustrates carry-in fatigue and the value of playmaking. The controlled samples establish the observed performance difference. The four-section layout fit 1440- and 320-pixel browser widths. Live Vercel was not checked.

## Active MyCareer situations

The full suite passed 29 tests on Node.js 22.22.0. The new cases cover chronological stops, alternative preparation and practice choices, time and energy effects, separate varsity and scrimmage statistics, delayed follow-up, no double resolution, restoration of a pending situation and a paused possession, opt-in for existing version 4 saves, and advancement through the offseason into a distinct sophomore opener.

The seeded Chrome walkthrough created an ordinary point guard at Marion P. Thomas Charter. Home surfaced the rotation opening on September 6, 2026 and an interactive scrimmage on September 15. The prospect chose a scorer’s preparation plan and played three key moments. His unit lost 21–26. He recorded three points and zero assists, while the incumbent recorded two points and four assists. The coach carried a temporary −3 rotation evaluation into the season, alongside the other rotation inputs.

The same walkthrough continued to the coach meeting, a teammate workout, the first progress report, and a birthday invitation rescheduled from September 21 to September 29. Tutoring and shared training left the player with a 3.04 GPA and 66 team chemistry. The browser restored the pending event after switching tabs and reloading, then restored the same scrimmage possession from the homepage. The November 27 varsity opener at Barringer ended 60–63. The controlled player recorded two assists in 20:16 and the final trace matched the box score. Desktop and mobile layout checks used widths of 1440 and 320 pixels. Live Vercel was not checked.

## Integrated high-school gameplay milestone

- The seeded Marion P. Thomas test completed 22 varsity games, four club tournament games, and the transition to sophomore year. It used interactive practice, varsity, AAU tryout, and AAU tournament decisions and reproduced each active scene from serialized commands. Club members each had four games in the standings. The club finished runner-up with scores of 54–32, 33–47, 56–40 and 40–45. Accepting the varsity introduction added Dario Hayes as a contact. Declining the same introduction did not.
- A local headless Chrome smoke test used real Express responses with saved varsity, AAU tryout, and AAU tournament situations. It checked ten lineup markers, submitted a possession choice, and confirmed that reloading restored the resulting situation. It checked varsity at 1280 px and both AAU situations at 390 px for horizontal page overflow and page errors.
- These are local checks. They do not verify production deployment, full circuit structures, or long-run transfer and recruiting balance.

## Playable possessions and player agency

- The full Node suite passed 33 tests.

- Across 120 identical seeded first-possession matchups per branch, a timed jumper produced 38 field goals and an early release produced 23. This counts field goals per called possession, including trips that ended before an attempt. In the tested Marion P. Thomas possession, both timing branches made the same three-pointer. Timing changes probabilities.
- The contact test compared the same save and calendar advance with and without a proactively scheduled visit. The scheduled branch completed a real activity, recorded a classmate memory and finished with higher happiness. A higher catch-and-shoot drill score also produced more three-point development progress.
- Local Chrome checked desktop keyboard movement at 1280 px and mobile-emulated touch controls at 390 px, submitting and restoring an in-game choice in varsity, the AAU tryout and the AAU tournament. These are functional checks. Enjoyment, the 15–30 minute target, physical-phone behavior and Vercel deployment remain unverified.

## Roster-driven roles and fewer mandatory stops

Seed 11, identical talented local point guard. Each career reached its first game in three inputs, including an actual personal invitation. Exposure uses the game's 0–100 scale. Attempts are field-goal attempts from the first game's box score.

| School | Opening role | Minutes | FGA | Initial exposure |
| --- | --- | ---: | ---: | ---: |
| Marion P. Thomas Charter | Starter | 23.4 | 4 | 11 |
| East Orange Campus | Reserve | 8.7 | 4 | 15 |
| St. Benedict’s Prep | Reserve | 8.6 | 1 | 21 |
| Montverde Academy | Reserve | 4.2 | 2 | 25 |

At Marion P. Thomas the elite floor general started, played 30.5 minutes and took 18 shots. The average version came off the bench, played 13.6 minutes and took three shots. An elite scoring guard started with the primary scorer role. A raw point guard at Montverde opened with zero projected varsity minutes. A fast-forward test stopped first for a personal invitation and later for the spring club decision. The coach inquiry recorded a recommendation without awarding an AAU roster spot.

Local Chrome at 1280 px and 390 px exercised Player Builder, randomized and selected backgrounds, advanced toward a game, resolved a personal invitation and restored the save after reload. These fixed-seed comparisons and browser smoke checks cover local gameplay. Season-wide balance and production remain unverified.

The complete Node suite passed all 36 tests.
