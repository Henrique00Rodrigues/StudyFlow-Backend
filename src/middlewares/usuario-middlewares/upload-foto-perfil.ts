import multer from "multer";
import { randomUUID } from "crypto";

import { HttpError } from "../../errors/HttpError.js";

// Armazena temporariamente o arquivo na memória RAM.
const storage = multer.memoryStorage();

export const uploadFotoPerfil = multer({
  storage,

  limits: {
    fileSize: 2 * 1024 * 1024,
    files: 1,
  },

  fileFilter: (req, file, callback) => {
    const tiposPermitidos = ["image/jpeg", "image/png", "image/webp"];

    if (!tiposPermitidos.includes(file.mimetype)) {
      return callback(
        new HttpError(400, "A foto de perfil deve ser JPEG, PNG ou WEBP."),
      );
    }

    callback(null, true);
  },
});
