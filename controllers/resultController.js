const Result     = require('../models/Result');
const { cloudinary } = require('../config/cloudinary');

// ─── Delete file from Cloudinary ─────────────────────────────────────────────
const removeCloudinaryFile = async (publicId, resourceType = 'image') => {
  if (!publicId) return;
  try {
    await cloudinary.uploader.destroy(publicId, { resource_type: resourceType });
  } catch (err) {
    console.error('Cloudinary delete error:', err.message);
  }
};

// ─── Build uploadedFile object from Multer-Cloudinary req.file ───────────────
const buildFileData = (file) => {
  if (!file) return null;
  const isPdf = file.mimetype === 'application/pdf';
  return {
    filename:     file.filename || file.public_id,   // public_id from Cloudinary
    originalName: file.originalname,
    mimetype:     file.mimetype,
    url:          file.path,                          // Cloudinary secure URL
    publicId:     file.filename || file.public_id,   // for deletion later
    resourceType: isPdf ? 'raw' : 'image',
  };
};

// ─── POST /api/results/submit  (public) ──────────────────────────────────────
const submitResult = async (req, res) => {
  try {
    const {
      studentName, standard, schoolName, phoneNumber,
      resultStatus, percentage, marks, notes,
    } = req.body;

    const resultData = {
      studentName,
      standard,
      schoolName,
      phoneNumber:  phoneNumber  || '',
      resultStatus: resultStatus || 'Pending',
      percentage:   (percentage !== '' && percentage !== undefined)
                      ? parseFloat(percentage) : null,
      marks:        marks || '',
      notes:        notes || '',
      submittedBy:  'Public',
    };

    if (req.file) {
      resultData.uploadedFile = buildFileData(req.file);
    }

    const result = await Result.create(resultData);

    const io = req.app.get('io');
    if (io) io.emit('newSubmission', result);

    res.status(201).json({
      success: true,
      message: 'Result submitted successfully! It will be reviewed shortly.',
      result,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// ─── GET /api/results  (public) ──────────────────────────────────────────────
const getResults = async (req, res) => {
  try {
    const {
      standard, search, approvalStatus,
      page = 1, limit = 10,
      sortBy = 'createdAt', order = 'desc',
    } = req.query;

    const query = {};
    if (standard      && standard      !== 'all') query.standard      = standard;
    if (approvalStatus && approvalStatus !== 'all') query.approvalStatus = approvalStatus;
    if (search) {
      query.$or = [
        { studentName: { $regex: search, $options: 'i' } },
        { schoolName:  { $regex: search, $options: 'i' } },
      ];
    }

    const total   = await Result.countDocuments(query);
    const results = await Result.find(query)
      .sort({ [sortBy]: order === 'asc' ? 1 : -1 })
      .skip((parseInt(page) - 1) * parseInt(limit))
      .limit(parseInt(limit))
      .populate('approvedBy', 'name email');

    res.json({
      success: true,
      results,
      pagination: {
        total,
        page:  parseInt(page),
        pages: Math.ceil(total / parseInt(limit)),
        limit: parseInt(limit),
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// ─── GET /api/results/pending  (admin) ───────────────────────────────────────
const getPendingResults = async (req, res) => {
  try {
    const results = await Result.find({ isPending: true }).sort({ createdAt: -1 });
    res.json({ success: true, results, count: results.length });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// ─── GET /api/results/top3  (public) ─────────────────────────────────────────
const getTop3 = async (req, res) => {
  try {
    const { standard } = req.query;

    // ── Standard-specific top 3 (auto by percentage, no manual ranking) ──────
    if (standard) {
      const results = await Result.find({
        approvalStatus: 'approved',
        percentage:     { $ne: null },
        standard,
      }).sort({ percentage: -1 }).limit(3);
      return res.json({ success: true, results });
    }

    // ── Global top 3 (manual ranking first, then auto) ────────────────────────
    const manualRanked = await Result.find({
      isManuallyRanked: true,
      approvalStatus:   'approved',
      percentage:       { $ne: null },
    }).sort({ rank: 1 });

    if (manualRanked.length >= 3) {
      return res.json({ success: true, results: manualRanked.slice(0, 3) });
    }

    const autoRanked = await Result.find({
      approvalStatus:   'approved',
      percentage:       { $ne: null },
      isManuallyRanked: false,
    }).sort({ percentage: -1 }).limit(3 - manualRanked.length);

    res.json({ success: true, results: [...manualRanked, ...autoRanked].slice(0, 3) });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// ─── PUT /api/results/ranking  (admin) ───────────────────────────────────────
const updateRanking = async (req, res) => {
  try {
    const { rankings } = req.body;
    await Result.updateMany({ isManuallyRanked: true }, { isManuallyRanked: false, rank: null });
    for (const item of rankings) {
      await Result.findByIdAndUpdate(item.id, { rank: item.rank, isManuallyRanked: true });
    }
    const io = req.app.get('io');
    if (io) io.emit('rankingUpdated');
    res.json({ success: true, message: 'Rankings updated successfully' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// ─── GET /api/results/:id  (public) ──────────────────────────────────────────
const getResultById = async (req, res) => {
  try {
    const result = await Result.findById(req.params.id).populate('approvedBy', 'name email');
    if (!result) return res.status(404).json({ success: false, message: 'Result not found' });
    res.json({ success: true, result });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// ─── PUT /api/results/:id  (admin) ───────────────────────────────────────────
const updateResult = async (req, res) => {
  try {
    const result = await Result.findById(req.params.id);
    if (!result) return res.status(404).json({ success: false, message: 'Result not found' });

    const allowed = ['studentName','standard','schoolName','phoneNumber',
                     'resultStatus','percentage','marks','notes','approvalStatus'];
    allowed.forEach((key) => {
      if (req.body[key] !== undefined) {
        result[key] = key === 'percentage'
          ? (req.body[key] === '' ? null : parseFloat(req.body[key]))
          : req.body[key];
      }
    });

    if (req.file) {
      // Delete old Cloudinary file
      if (result.uploadedFile?.publicId) {
        await removeCloudinaryFile(result.uploadedFile.publicId, result.uploadedFile.resourceType);
      }
      result.uploadedFile = buildFileData(req.file);
    }

    const updated = await result.save();

    const io = req.app.get('io');
    if (io) io.emit('resultUpdated', updated);

    res.json({ success: true, message: 'Result updated', result: updated });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// ─── PUT /api/results/:id/approval  (admin) ──────────────────────────────────
const updateApproval = async (req, res) => {
  try {
    const { approvalStatus } = req.body;
    if (!['approved','rejected','pending'].includes(approvalStatus)) {
      return res.status(400).json({ success: false, message: 'Invalid approval status' });
    }

    const result = await Result.findById(req.params.id);
    if (!result) return res.status(404).json({ success: false, message: 'Result not found' });

    result.approvalStatus = approvalStatus;
    result.approvedBy     = req.user._id;
    result.approvedAt     = new Date();

    // pre-save hook recalculates isPending / pendingReasons
    await result.save();

    const io = req.app.get('io');
    if (io) io.emit('approvalUpdated', result);

    res.json({ success: true, message: `Result ${approvalStatus}`, result });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// ─── DELETE /api/results/:id  (admin) ────────────────────────────────────────
const deleteResult = async (req, res) => {
  try {
    const result = await Result.findById(req.params.id);
    if (!result) return res.status(404).json({ success: false, message: 'Result not found' });

    if (result.uploadedFile?.publicId) {
      await removeCloudinaryFile(result.uploadedFile.publicId, result.uploadedFile.resourceType);
    }

    await result.deleteOne();

    const io = req.app.get('io');
    if (io) io.emit('resultDeleted', req.params.id);

    res.json({ success: true, message: 'Result deleted successfully' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// ─── GET /api/results/stats  (admin) ─────────────────────────────────────────
const getDashboardStats = async (req, res) => {
  try {
    const total          = await Result.countDocuments();
    const approved       = await Result.countDocuments({ approvalStatus: 'approved' });
    const rejected       = await Result.countDocuments({ approvalStatus: 'rejected' });
    const pending        = await Result.countDocuments({ isPending: true });
    const withPercentage = await Result.countDocuments({ percentage: { $ne: null } });

    const standardsBreakdown = await Result.aggregate([
      { $group: { _id: '$standard', count: { $sum: 1 } } },
      { $sort:  { count: -1 } },
    ]);
    const statusBreakdown = await Result.aggregate([
      { $group: { _id: '$resultStatus', count: { $sum: 1 } } },
    ]);

    const sixMonthsAgo = new Date();
    sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);
    const monthlyData = await Result.aggregate([
      { $match: { createdAt: { $gte: sixMonthsAgo } } },
      { $group: { _id: { month: { $month: '$createdAt' }, year: { $year: '$createdAt' } }, count: { $sum: 1 } } },
      { $sort:  { '_id.year': 1, '_id.month': 1 } },
    ]);

    const recentSubmissions = await Result.find().sort({ createdAt: -1 }).limit(5);

    res.json({
      success: true,
      stats: { total, approved, rejected, pending, withPercentage,
               standardsBreakdown, statusBreakdown, monthlyData, recentSubmissions },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// ─── GET /api/results/standards  (public) ────────────────────────────────────
const getStandards = async (req, res) => {
  try {
    const standards = await Result.distinct('standard');
    res.json({ success: true, standards });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

module.exports = {
  submitResult, getResults, getPendingResults, getTop3, updateRanking,
  getResultById, updateResult, updateApproval, deleteResult,
  getDashboardStats, getStandards,
};
