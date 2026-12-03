const path = require('path');
const crypto = require('crypto');
const multer = require('multer');
const HttpError = require('../utils/HttpError');

const UPLOAD_DIR = path.join(__dirname, '../../../frontend/public/uploads');
const EXT = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp' };

const upload = multer({
  storage: multer.diskStorage({
    destination: UPLOAD_DIR,
    filename: (req, file, cb) => cb(null, crypto.randomBytes(12).toString('hex') + EXT[file.mimetype]),
  }),
  limits: { fileSize: 2 * 1024 * 1024, files: 1 },
  fileFilter: (req, file, cb) => {
    if (!EXT[file.mimetype]) return cb(new HttpError(400, 'La imagen debe ser JPG, PNG o WEBP.'));
    cb(null, true);
  },
});

module.exports = { upload, UPLOAD_DIR };
