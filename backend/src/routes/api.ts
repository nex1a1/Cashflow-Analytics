import express from 'express';
const router = express.Router();

import * as transactionController from '../controllers/transactionController';
import * as calendarController from '../controllers/calendarController';
import * as settingController from '../controllers/settingController';
import * as backupController from '../controllers/backupController';
import * as categoryController from '../controllers/categoryController';
import * as groupController from '../controllers/groupController';
import * as dayTypeController from '../controllers/dayTypeController';
import * as analyticsController from '../controllers/analyticsController';
import * as assetController from '../controllers/assetController';
import * as countdownController from '../controllers/countdownController';

// Investment portfolio (assets, valuation, price cache)
router.get('/portfolio', assetController.getPortfolio);
router.post('/assets', assetController.upsertAsset);
router.delete('/assets/:id', assetController.deleteAsset);
router.post('/assets/:id/price', assetController.setManualPrice);
router.post('/prices/refresh', assetController.refreshPrices);
router.post('/prices/preview', assetController.previewPrice);

// Transactions
router.get('/transactions',transactionController.getAllTransactions);
router.get('/transactions/search', transactionController.searchTransactions);
router.get('/transactions/count', transactionController.getTransactionCount);
router.get('/transactions/periods', transactionController.getAvailablePeriods);
router.get('/transactions/frequent', transactionController.getFrequentItems);
router.post('/transactions/predict', transactionController.predictCategories);
router.post('/transactions', transactionController.upsertTransactions);
router.delete('/transactions/:id', transactionController.deleteTransaction);
router.delete('/transactions/month/:isoMonth', transactionController.deleteMonth);

// Calendar
router.get('/calendar', calendarController.getAllCalendarDays);
router.post('/calendar', calendarController.upsertCalendarDay);

// Countdowns (นับวัน)
router.get('/countdowns', countdownController.getAllCountdowns);
router.post('/countdowns', countdownController.upsertCountdown);
router.delete('/countdowns/:id', countdownController.deleteCountdown);

// Day Types
router.get('/day-types', dayTypeController.getAllDayTypes);
router.post('/day-types', dayTypeController.upsertDayType);
router.delete('/day-types/:id', dayTypeController.deleteDayType);

// Categories
router.get('/categories', categoryController.getAllCategories);
router.post('/categories', categoryController.upsertCategory);
router.delete('/categories/:id', categoryController.deleteCategory);
router.get('/usage', categoryController.getUsage);

// Groups
router.get('/groups', groupController.getAllGroups);
router.post('/groups', groupController.upsertGroup);
router.delete('/groups/:id', groupController.deleteGroup);

// Settings
router.get('/settings', settingController.getAllSettings);
router.post('/settings', settingController.upsertSetting);

// Analytics
router.get('/analytics', analyticsController.getDashboardAnalytics);

// Backup
router.post('/backup', backupController.performBackup);
router.get('/backups', backupController.listBackups);

// Reset
router.delete('/reset-all', transactionController.resetAllData);

export default router;
