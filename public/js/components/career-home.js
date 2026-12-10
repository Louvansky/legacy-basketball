import { ACTIVITIES } from '../life-options.js';
import { element } from './game-results.js';

export const shortDate = (value) => new Intl.DateTimeFormat('en-US', {
  weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC',
}).format(new Date(value));

export function actionButton(text, handler, className = 'career-quiet') {
  const button = element('button', text, className);
  button.type = 'button';
  button.addEventListener('click', handler);
  return button;
}

function block(title, text, style = '') {
  const box = element('section', undefined, `home-block ${style}`);
  box.append(element('h2', title), element('p', text));
  return box;
}

export function homeBriefing(career, go) {
  const { life, objective, upcoming, moment, decision, finish } = career;
  const results = [];
  if (life) {
    const items = life.obligations.map(({ time, label }) => `${label} ${time}`).join(' · ');
    const today = block('Today', `${shortDate(life.date)} · ${items || 'No fixed commitments'}`, 'home-today');
    const state = [`${life.remaining} min free`, life.energy < 45 ? 'Recovery would help' : 'Ready for a normal workload'];
    if (life.injury) state.push(`Cleared in ${life.injury.remaining} days`);
    today.append(element('p', state.join(' · '), 'game-meta'));
    if (life.stressNote) today.append(element('p', life.stressNote));
    const focus = ACTIVITIES[life.priority];
    if (focus?.skill) today.append(element('p', `${focus.name} · ${life.progress[focus.skill] ?? 0}/100 toward the next grade`, 'game-meta'));
    for (const plan of life.upcomingPlans ?? []) {
      today.append(element('p', `${shortDate(plan.date)} · ${plan.activity === 'friends' ? 'Catch up' : 'Workout'} with ${plan.name}`));
    }
    if (career.naturalPlay && !moment && !finish && life.remaining > 0) {
      today.append(actionButton('Use free time', () => go('life', 'daily')));
    }
    results.push(today);
  }
  if (objective) {
    const target = block(objective.title, objective.detail, 'home-objective');
    target.prepend(element('p', 'Current objective', 'status'));
    if (life && !finish) {
      const academics = objective.title === 'Protect your eligibility';
      target.append(actionButton(academics ? 'Review academics' : 'Open development',
        () => go(academics ? 'life' : 'basketball', academics ? 'academics' : 'development')));
    }
    results.push(target);
  }
  if (life?.advancement) {
    const { from, to, days, workouts, academics, recovery, organized, skipped } = life.advancement;
    const summary = [workouts ? `${workouts} workout${workouts === 1 ? '' : 's'}` : null,
      academics ? `${academics} study block${academics === 1 ? '' : 's'}` : null,
      recovery ? `${recovery} recovery session${recovery === 1 ? '' : 's'}` : null,
      skipped ? `${skipped} conflicted with the day’s schedule or readiness` : null].filter(Boolean);
    const report = block(`Advanced ${days} day${days === 1 ? '' : 's'}`,
      `${shortDate(from)} → ${shortDate(to)}${summary.length ? ` · ${summary.join(' · ')}` : ''}`);
    if (organized.length) report.append(element('p', organized.join(' · '), 'game-meta'));
    results.push(report);
  }
  const milestone = life?.milestones?.at(-1);
  if (milestone && (life.date === milestone.date || life.gameReview && !life.advancement)) {
    results.push(block(milestone.title, milestone.detail, 'home-objective'));
  }
  const development = life?.latestActivity ?? career.history.at(-1);
  if (development) {
    const event = block(development.title, development.detail, 'home-update');
    event.prepend(element('p', 'Recent development', 'status'));
    results.push(event);
  }
  if (life?.story?.practice && !career.games.length) {
    results.push(block('The practice report', life.story.practice.recap));
  }
  if (life?.gameReview) {
    const { text, prep, opponent } = life.gameReview;
    const review = block('Coach’s review', text);
    if (prep) {
      const details = element('details');
      details.append(element('summary', 'Game context'),
        element('p', `${opponent} · Pregame role ${prep.role} · Energy ${prep.energy} · Carry-in fatigue ${prep.fatigue}`));
      review.append(details);
    }
    review.append(actionButton('Review latest box score', () => go('basketball', 'statistics')));
    results.push(review);
  }
  const news = career.news.at(-1);
  if (news && !moment) {
    const story = block(news.title, news.detail);
    story.prepend(element('p', 'Around the league', 'status'));
    story.append(actionButton('More league news', () => go('career', 'news')));
    results.push(story);
  }
  if (!life && upcoming && !moment && !decision) results.push(block('On the schedule', `${upcoming.away} at ${upcoming.home}`));
  return results;
}
