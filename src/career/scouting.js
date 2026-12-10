import { clamp } from '../simulation/random.js';

export const DISCOVERY = [
  'Unknown prospect', 'Local standout', 'Regional prospect', 'College scouting interest',
  'Nationally evaluated prospect', 'Nationally ranked recruit', 'Blue-chip prospect',
];

export function scoutingEvidence() {
  return { appearances: 0, minutes: 0, points: 0, attempts: 0, made: 0, assists: 0, turnovers: 0,
    defense: 0, boards: 0, strength: 0, showcases: 0, highs: 0, lows: 0, summerGames: 0, summerProduction: 0 };
}

export function observe(evidence, line, competition, showcase = false) {
  if (!line?.seconds) return;
  evidence.appearances++;
  evidence.minutes += line.seconds / 60;
  evidence.points += line.points;
  evidence.attempts += line.fieldGoalsAttempted;
  evidence.made += line.fieldGoalsMade;
  evidence.assists += line.assists;
  evidence.turnovers += line.turnovers;
  evidence.defense += line.steals + line.blocks;
  evidence.boards += line.offensiveRebounds + line.defensiveRebounds;
  evidence.strength += competition;
  if (showcase) evidence.showcases++;
  if (line.points >= 15 && line.percentages.fieldGoal >= 45) evidence.highs++;
  if (line.fieldGoalsAttempted >= 5 && line.percentages.fieldGoal < 32) evidence.lows++;
}

export function evaluate(player, level) {
  const e = player.evidence ?? scoutingEvidence();
  const appearances = Math.max(1, e.appearances);
  const efficiency = e.attempts ? e.made / e.attempts : 0;
  const ppg = e.points / appearances;
  const strength = e.strength / appearances;
  const pos = ['PG', 'SG', 'SF', 'PF', 'C'].indexOf(player.position);
  const height = player.height ?? 75;
  const wingspan = player.wingspan ?? height + 3;
  const length = clamp((height - [72, 75, 77, 79, 81][pos]) * .75 + (wingspan - height - 3) * .44, -8, 9);
  const tools = clamp(55 + length * 3 + ((player.athleticism ?? 63) - 63) * .45, 30, 92);
  const upside = clamp(player.overall * .75 + tools * .25 + (player.upside ?? 0) * .18, 30, 99);
  const production = clamp(ppg * 1.3 + e.minutes / appearances * .36 + efficiency * 16 +
    (e.assists * 1.9 + e.boards * .72 + e.defense * 2.3 - e.turnovers * 1.5 + e.highs * 2 - e.lows * 2) / appearances, 0, 64);
  const credibility = clamp((strength - 63) * .34, -6, 12);
  const summer = Math.min(9, (e.summerProduction / Math.max(1, e.summerGames)) * .45 + e.summerGames * 1.2);
  const visibility = clamp(player.exposure * .55 + Math.min(13, e.appearances * .55) + e.showcases * 2.4 +
    Math.max(0, credibility) * .62 + summer + Math.min(8, e.highs * .85), 0, 100);
  const score = player.overall * .49 + upside * .20 + production * .57 + credibility + summer + visibility * .085 -
    (player.academics !== undefined && player.academics < 50 ? 10 : 0);
  // Visibility and a usable sample are separate from talent. Qualification is revisited after each game.
  const stage = visibility >= 52 && (e.appearances >= 8 || e.summerGames >= 2) ? 5 :
    visibility >= 39 && e.appearances >= 5 ? 4 : visibility >= 29 ? 3 : visibility >= 19 ? 2 :
      visibility >= 10 || (ppg >= 10 && e.appearances >= 2) ? 1 : 0;
  return { score, stage, visibility, ppg, efficiency, strength, tools, upside, production, level };
}

export function discover(pool, user, year) {
  const evaluated = [...pool, user].map((player) => ({ player, report: evaluate(player, year) }))
    .sort((a, b) => b.report.score - a.report.score || a.player.id.localeCompare(b.player.id));
  const state = new Map();
  const position = new Map();
  let number = 0;
  return evaluated.map(({ player, report }) => {
    const ranked = report.stage >= 5 && report.score >= 61;
    const rank = ranked ? ++number : null;
    const stateRank = ranked ? (state.get(player.state) ?? 0) + 1 : null;
    const positionRank = ranked ? (position.get(player.position) ?? 0) + 1 : null;
    if (ranked) {
      state.set(player.state, stateRank);
      position.set(player.position, positionRank);
    }
    const stars = !ranked ? null : rank <= 12 && report.score >= 96 && report.visibility >= 70 ? 5 :
      rank <= 65 && report.score >= 82 && report.visibility >= 59 ? 4 : report.score >= 72 ? 3 : 2;
    const { template: _template, ceiling: _ceiling, upside: _upside, academics: _academics, ...profile } = player;
    return { ...profile, rank, stateRank, positionRank, stars, stage: DISCOVERY[stars === 5 ? 6 : ranked ? 5 : Math.min(4, report.stage)],
      evaluation: {
        score: Math.round(report.score), visibility: Math.round(report.visibility), tools: Math.round(report.tools),
        readiness: Math.round((player.overall + report.production * 1.25) / 2), collegeUpside: Math.round(report.upside),
        scoring: Number(report.ppg.toFixed(1)), efficiency: Number((report.efficiency * 100).toFixed(1)),
        strength: Math.round(report.strength), projection: report.tools >= 75 && report.upside >= 76 ?
          'Physical tools warrant longer-term evaluation' : 'Professional projection needs a larger sample and further development',
      },
    };
  }).sort((a, b) => (a.rank ?? Infinity) - (b.rank ?? Infinity) || b.evaluation.score - a.evaluation.score);
}

const COLLEGES = [
  ['rutgers', 'Rutgers', 'High-major Division I', ['SF', 'PF', 'C'], 100, 'Athletic scholarship'],
  ['seton-hall', 'Seton Hall', 'High-major Division I', ['PG', 'SG', 'SF'], 98, 'Athletic scholarship'],
  ['monmouth', 'Monmouth', 'Mid-major Division I', ['SG', 'SF', 'PF'], 89, 'Athletic scholarship'],
  ['njit', 'NJIT', 'Low-major Division I', ['PG', 'C', 'PF'], 83, 'Athletic scholarship'],
  ['caldwell-college', 'Caldwell University', 'Division II', ['SF', 'PF', 'C'], 73, 'Athletic scholarship'],
  ['montclair-state', 'Montclair State', 'Division III', ['PG', 'SG', 'SF'], 66, 'Roster invitation · no athletic scholarship'],
  ['keiser', 'Keiser University', 'NAIA', ['PG', 'PF', 'C'], 69, 'Athletic scholarship'],
  ['essex-college', 'Essex County College', 'Junior college', ['PG', 'SG', 'C'], 57, 'Recruiting opportunity · aid varies'],
  ['hargrave', 'Hargrave Military Academy', 'Postgraduate prep', ['SG', 'SF', 'PF'], 61, 'Postgraduate opportunity'],
  ['njit-walk-on', 'NJIT walk-on', 'Walk-on', ['PG', 'SG', 'SF', 'PF', 'C'], 73, 'Roster tryout · no athletic scholarship'],
];

export function realRecruiting(user, year, visits, commitment, academics) {
  return COLLEGES.map(([id, name, tier, needs, threshold, aid]) => {
    const fit = needs.includes(user.position);
    const relationship = visits.includes(id);
    const rating = user.evaluation.score + (fit ? 4 : -3) + (relationship ? 4 : 0);
    const d1 = tier.includes('Division I') && !tier.includes('Division II');
    const visibilityNeeded = d1 ? threshold > 93 ? 59 : 45 : 23;
    const canOffer = year >= 2 && academics >= 50 && rating >= threshold &&
      user.evaluation.visibility >= visibilityNeeded;
    const selectable = commitment === id || canOffer;
    return {
      id, name, tier, aid, fit, relationship, selectable,
      status: commitment === id ? 'Committed' : canOffer ? (aid === 'Athletic scholarship' ? 'Scholarship offer' : 'Recruiting opportunity') :
        year >= 1 && rating >= threshold - 12 && user.evaluation.visibility >= visibilityNeeded - 9 ? 'Evaluating' : 'Monitoring',
      reason: academics < 50 ? 'Academic eligibility concern' : !fit ? 'Different position is a roster priority' :
        user.evaluation.visibility < visibilityNeeded ? 'Staff needs more evaluated competition' :
          rating < threshold ? 'Production and tools remain below this simulated board' : 'Position and scouting profile match this board',
    };
  });
}
