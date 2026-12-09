/** Words and formats shared by everyone: numbers, generic errors. */

/** « 1 prono », « 2 pronos ». For words with an irregular plural, pass the plural. */
export const count = (n: number, one: string, many = `${one}s`) => `${n} ${n > 1 ? many : one}`;


export const common = {
  /** Language of dates and numbers (Intl) and of the page (<html lang>). */
  locale: 'fr-FR',
  htmlLang: 'fr',
  /** How hours are written: « 02:15 » (2-digit, 24 h in French). */
  hour: '2-digit' as '2-digit' | 'numeric',

  /** App name if the instance doesn't set one (APP_NAME). */
  appName: 'Huddle',
  appShortName: 'Huddle',
  /** « Les pronos NBA de la bande » (installed app, page description). */
  appDescription: (league: string) => `Les pronos ${league} de la bande`,
  /** One line per league, where the group picks its leagues. */
  leagueBlurb: { nfl: 'Football américain · une journée par semaine', nba: 'Basket · des matchs tous les soirs', nhl: 'Hockey · des matchs tous les soirs' },

  count,
  pronos: (n: number) => count(n, 'prono'),
  goodPicks: (n: number) => count(n, 'bon prono', 'bons pronos'),
  matches: (n: number) => count(n, 'match', 'matchs'),
  points: (n: number) => count(n, 'pt', 'pts'),
  /** « 1er », « 2e » */
  ordinal: (n: number) => (n === 1 ? '1er' : `${n}e`),
  /** « 1re », « 2e » (seed, position) */
  ordinalFem: (n: number) => (n === 1 ? '1re' : `${n}e`),


  /** Scoring reminder at the top of the leaderboard: « 1 pt par bon prono, 2 en playoffs ». */
  scoring: (regular: number, playoffs: number) =>
    `${count(regular, 'pt', 'pts')} par bon prono${playoffs !== regular ? `, ${playoffs} en playoffs` : ''}`,

  errors: {
    network: 'Pas de réseau. Réessaie dans un instant.',
    server: 'Oups, le serveur fait des siennes.',
    unexpected: 'Erreur inattendue.'
  }
};
