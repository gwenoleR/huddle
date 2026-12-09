/** App shell: navigation, general messages, update, notifications on the phone side. */
export const app = {
  sessionExpired: 'Ta session a expiré, reconnecte-toi.',
  refreshing: 'Actualisation…',

  updateTitle: 'Nouvelle version de l’appli',
  updateText: 'Une mise à jour est disponible. Ça prend deux secondes, et tes pronos restent bien au chaud.',
  updating: 'Mise à jour…',
  update: 'Mettre à jour',
  later: 'Plus tard',

  /** What's new, shown once to those coming back after an update. */
  newsTitle: 'Nouveau : NBA et NHL',
  newsIntro: 'Huddle ne fait plus que la NFL : la bande peut aussi pronostiquer la NBA et la NHL, dans la même appli.',
  newsSwitchTitle: 'Changer de ligue',
  newsSwitch: 'Touche le bouton de la ligue, en haut des Matchs ou du Classement.',
  newsMineTitle: 'Mes ligues',
  newsMine: 'Dans ton profil, garde celles qui te branchent : tu n’apparais qu’aux classements de tes ligues, et tu ne reçois que leurs notifs.',
  newsStandingsTitle: 'Un classement par ligue',
  newsStandings: 'Tes points NFL restent tes points NFL. Chaque ligue a son classement, ses trophées et son bonus.',
  newsAdmin: 'Tu es admin : c’est toi qui choisis les ligues de la bande.',
  newsAdminButton: 'Choisir les ligues',
  /** « NFL et NBA » */
  newsMember: (leagues: string) => `Ta bande joue maintenant : ${leagues}.`,
  newsOk: 'C’est parti'
};
