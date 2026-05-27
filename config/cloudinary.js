const cloudinary = require('cloudinary').v2;
const { CloudinaryStorage } = require('multer-storage-cloudinary');
const multer = require('multer');

// Configure Cloudinary with credentials from .env
cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key:    process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

// Cloudinary storage engine for Multer
const storage = new CloudinaryStorage({
  cloudinary,
  params: async (_req, file) => {
    const isPdf = file.mimetype === 'application/pdf';
    return {
      folder:         'community-results',          // folder in your Cloudinary account
      resource_type:  isPdf ? 'raw' : 'image',      // 'raw' for PDF, 'image' for images
      allowed_formats: ['jpg', 'jpeg', 'png', 'webp', 'pdf'],
      transformation: isPdf ? [] : [{ width: 1200, crop: 'limit', quality: 'auto' }],
    };
  },
});

// File type filter
const fileFilter = (_req, file, cb) => {
  const allowed = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'application/pdf'];
  if (allowed.includes(file.mimetype)) cb(null, true);
  else cb(new Error('Only JPEG, PNG, WEBP images and PDF files are allowed'), false);
};

// Export the configured upload middleware
const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10 MB
});

module.exports = { upload, cloudinary };
