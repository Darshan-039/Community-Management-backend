const mongoose = require('mongoose');

const resultSchema = new mongoose.Schema(
  {
    studentName:  { type: String, required: true, trim: true, minlength: 2, maxlength: 100 },
    standard:     { type: String, required: true, trim: true },
    schoolName:   { type: String, required: true, trim: true },
    phoneNumber:  { type: String, trim: true, default: '' },
    resultStatus: { type: String, enum: ['Pass','Fail','Pending'], required: true },
    percentage:   { type: Number, min: 0, max: 100, default: null },
    marks:        { type: String, default: '' },
    notes:        { type: String, maxlength: 500, default: '' },

    uploadedFile: {
      filename:     { type: String, default: '' },
      originalName: { type: String, default: '' },
      mimetype:     { type: String, default: '' },
      url:          { type: String, default: '' },   // ← Cloudinary secure URL
      publicId:     { type: String, default: '' },   // ← Cloudinary public_id for deletion
      resourceType: { type: String, default: 'image' },
    },

    approvalStatus:   { type: String, enum: ['pending','approved','rejected'], default: 'pending' },
    approvedBy:       { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    approvedAt:       { type: Date, default: null },
    rank:             { type: Number, default: null },
    isManuallyRanked: { type: Boolean, default: false },
    pendingReasons:   { type: [String], default: [] },
    isPending:        { type: Boolean, default: false },
    submittedBy:      { type: String, default: 'Public' },
  },
  { timestamps: true }
);

// Compute pending state — used by pre-save hook
resultSchema.statics.computePending = function (doc) {
  const reasons = [];
  if (doc.percentage === null || doc.percentage === undefined) reasons.push('Missing percentage');
  if (doc.resultStatus === 'Pending')   reasons.push('Result status is pending');
  if (doc.approvalStatus === 'pending') reasons.push('Awaiting approval');
  return { pendingReasons: reasons, isPending: reasons.length > 0 };
};

// Runs on create() and doc.save()
resultSchema.pre('save', function (next) {
  const { pendingReasons, isPending } = this.constructor.computePending(this);
  this.pendingReasons = pendingReasons;
  this.isPending      = isPending;
  next();
});

module.exports = mongoose.model('Result', resultSchema);
