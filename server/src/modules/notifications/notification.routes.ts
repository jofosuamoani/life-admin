import { Router } from 'express';
import { rateLimit } from '../../middleware/rateLimit';
import { currentUser, requireAuth } from '../auth';
import type { NotificationService } from './notification.service';

/**
 * REST endpoints (all signed in):
 *   GET    /api/notifications            → 200 NotificationsState
 *   PATCH  /api/notifications/settings   { timezone?, dailySummary?, dailySummaryTime? } → 200 settings
 *   PUT    /api/notifications/push       { endpoint, keys: { p256dh, auth } } → 204 (this device on)
 *   DELETE /api/notifications/push                                       → 204 (this device off)
 *   POST   /api/notifications/test                                       → 200 { sent }
 */
export function createNotificationRouter(service: NotificationService): Router {
  const router = Router();
  router.use(requireAuth);

  const testLimiter = rateLimit({
    windowMs: 10 * 60 * 1000,
    max: 5,
    message: 'Too many test notifications.',
    keyGenerator: (req) => `user:${req.user?.id}`,
  });

  router.get('/', (req, res) => {
    res.json(service.getState(currentUser(req).id, req.sessionId));
  });

  router.patch('/settings', (req, res) => {
    res.json(service.updateSettings(currentUser(req).id, req.body));
  });

  router.put('/push', (req, res) => {
    service.subscribe(currentUser(req).id, req.sessionId!, req.body);
    res.status(204).end();
  });

  router.delete('/push', (req, res) => {
    service.unsubscribe(currentUser(req).id, req.sessionId!);
    res.status(204).end();
  });

  router.post('/test', testLimiter, async (req, res) => {
    res.json({ sent: await service.sendTest(currentUser(req).id, req.sessionId!) });
  });

  return router;
}
