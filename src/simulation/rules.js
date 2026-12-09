export const RULES = Object.freeze({
  highSchool: Object.freeze({
    label: 'High school', periods: 4, periodMinutes: 8, overtimeMinutes: 4,
    foulLimit: 5, expectedPace: 60, shotModifier: -0.060, bonusFouls: 5, resetBonusEachPeriod: true,
  }),
  college: Object.freeze({
    label: 'College', periods: 2, periodMinutes: 20, overtimeMinutes: 5,
    foulLimit: 5, expectedPace: 70, shotModifier: -0.035, bonusFouls: 7, doubleBonusFouls: 10, carryBonusIntoOvertime: true,
  }),
  pro: Object.freeze({
    label: 'Professional', periods: 4, periodMinutes: 12, overtimeMinutes: 5,
    foulLimit: 6, expectedPace: 99, shotModifier: -0.012, bonusFouls: 5, overtimeBonusFouls: 4, resetBonusEachPeriod: true,
  }),
});
