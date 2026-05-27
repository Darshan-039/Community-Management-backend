const express = require('express');
const router  = express.Router();
const {
  submitResult, getResults, getPendingResults, getTop3, updateRanking,
  getResultById, updateResult, updateApproval, deleteResult,
  getDashboardStats, getStandards,
} = require('../controllers/resultController');
const { protect, adminOnly } = require('../middleware/authMiddleware');
const { upload } = require('../config/cloudinary');   // ← Cloudinary upload

// ─── Public routes ───────────────────────────────────────────────────────────
router.post('/submit',    upload.single('resultFile'), submitResult);
router.get('/top3',       getTop3);
router.get('/standards',  getStandards);
router.get('/',           getResults);

// ─── Admin-only named routes (must be before /:id) ───────────────────────────
router.get('/stats',        protect, adminOnly, getDashboardStats);
router.get('/pending',      protect, adminOnly, getPendingResults);
router.put('/ranking',      protect, adminOnly, updateRanking);

// ─── Per-result routes ───────────────────────────────────────────────────────
router.get('/:id',          getResultById);
router.put('/:id',          protect, adminOnly, upload.single('resultFile'), updateResult);
router.put('/:id/approval', protect, adminOnly, updateApproval);
router.delete('/:id',       protect, adminOnly, deleteResult);

module.exports = router;
