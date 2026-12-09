/** The instance's public settings: name, language, scoring. And the installable app's manifest, which depends on them. */
import type { FastifyInstance } from 'fastify';
import type { ConfigDto } from '../../shared/api';
import { league, leagueId } from '../league';
import { LEAGUES } from '../../shared/leagues';
import { enabledLeagues } from '../db';
import { gamesPerWeek, APP_LANG, APP_NAME, APP_SHORT_NAME, POINTS_PLAYOFFS, POINTS_REGULAR, t } from '../config';

export const publicConfig = (): ConfigDto => ({
  appName: APP_NAME,
  appShortName: APP_SHORT_NAME,
  lang: APP_LANG,
  league: leagueId(),
  leagues: enabledLeagues(),
  headlineGames: league.calendar === 'days' ? gamesPerWeek() : null,
  points: { regular: POINTS_REGULAR, playoffs: POINTS_PLAYOFFS }
});

/** PWA manifest: generated here (not at build time) so it carries the instance's name and language. */
export function webManifest() {
  return {
    name: APP_NAME,
    short_name: APP_SHORT_NAME,
    // « NFL, NBA et NHL » when the group plays several leagues.
    description: t.common.appDescription(new Intl.ListFormat(t.common.locale, { type: 'conjunction' }).format(enabledLeagues().map((id) => LEAGUES[id].name))),
    lang: t.common.htmlLang,
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#0d131d',
    theme_color: '#0d131d',
    icons: [
      { src: '/pwa-64x64.png', sizes: '64x64', type: 'image/png' },
      { src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' },
      { src: '/pwa-512x512.png', sizes: '512x512', type: 'image/png' },
      { src: '/maskable-icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
    ]
  };
}

export async function configRoutes(app: FastifyInstance) {
  app.get<{ Reply: ConfigDto }>('/api/config', async () => publicConfig());

  app.get('/manifest.webmanifest', async (_req, reply) => {
    reply.header('content-type', 'application/manifest+json').header('cache-control', 'no-cache');
    return webManifest();
  });
}
