/** All API routes, one module per domain. Response shapes are in shared/api.ts. */
import type { FastifyInstance } from 'fastify';
import { adminRoutes } from './admin';
import { authRoutes } from './auth';
import { bonusRoutes } from './bonus';
import { configRoutes } from './config';
import { gamesRoutes } from './games';
import { leaderboardRoutes } from './leaderboard';
import { leagueRoutes } from './league';
import { pushRoutes } from './push';

export async function routes(app: FastifyInstance) {
  await app.register(configRoutes);
  await app.register(authRoutes);
  await app.register(gamesRoutes);
  await app.register(leagueRoutes);
  await app.register(leaderboardRoutes);
  await app.register(bonusRoutes);
  await app.register(adminRoutes);
  await app.register(pushRoutes);
}
