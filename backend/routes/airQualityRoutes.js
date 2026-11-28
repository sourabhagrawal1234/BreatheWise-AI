import { Router } from 'express';
import {
  searchAirQualityController,
  listLocationsController,
  getCityDetailsController,
  listStationsController,
  getStationController,
  getStationLatestController,
  getStationHistoryController,
  getProviderStatusController,
  getPublicAdvisoriesAndSearch,
} from '../controllers/airQualityController.js';
import { optionalAuth } from '../middleware/auth.js';

const router = Router();

router.get('/search', searchAirQualityController);
router.get('/locations', listLocationsController);
router.get('/cities/:citySlug', getCityDetailsController);
router.get('/stations', listStationsController);
router.get('/stations/:id', getStationController);
router.get('/stations/:id/latest', getStationLatestController);
router.get('/stations/:id/history', optionalAuth, getStationHistoryController);
router.get('/providers/status', getProviderStatusController);
router.get('/advisories', getPublicAdvisoriesAndSearch);

export default router;
