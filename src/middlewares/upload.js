import multer from "multer";

const storage = multer.memoryStorage();

export const uploadSingleImage = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith("image/")) {
      cb(null, true);
    } else {
      cb(new Error("Hanya file gambar yang diperbolehkan!"), false);
    }
  },
}).single("image");

export const uploadMultipleImages = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 }, // Maksimal 5MB per file
  fileFilter: (req, file, cb) => {
    const allowedMimeTypes = [
      "image/jpeg",
      "image/png",
      "image/webp",
      "image/gif",
      "image/heic",
      "image/heif",
    ];
    const allowedExtensions = /\.(jpe?g|png|webp|gif|heic|heif)$/i;
    const isAllowed =
      allowedMimeTypes.includes(file.mimetype?.toLowerCase()) ||
      allowedExtensions.test(file.originalname);

    if (isAllowed) {
      cb(null, true);
    } else {
      const error = new Error("Hanya file gambar yang diperbolehkan!");
      error.statusCode = 400;
      cb(error, false);
    }
  },
}).array("images", 5); // Key nama "images", max 5 file
