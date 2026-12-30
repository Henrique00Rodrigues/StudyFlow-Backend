import { put, del, get } from "@vercel/blob";
import { fileTypeFromBuffer } from "file-type";
import { randomUUID } from "crypto";
import fs from "fs/promises";
import path from "path";

import { HttpError } from "../errors/HttpError.js";

const pastaFotos = path.join(process.cwd(), "uploads", "fotos-perfil");

function utilizarBlob() {
  return (
    process.env.VERCEL === "1" || process.env.FOTO_PERFIL_STORAGE === "blob"
  );
}

function obterTipoImagem(nomeArquivo: string) {
  switch (path.extname(nomeArquivo).toLowerCase()) {
    case ".jpg":
      return "image/jpeg";

    case ".png":
      return "image/png";

    case ".webp":
      return "image/webp";

    default:
      throw new HttpError(404, "Imagem não encontrada.");
  }
}

export default {
  buscar: async (fotoPerfilUrl: string | null) => {
    if (!fotoPerfilUrl) {
      return null;
    }

    // Buscar imagem no Vercel Blob.
    if (utilizarBlob()) {
      const urlBlobValida =
        /^https:\/\/[a-z0-9-]+\.private\.blob\.vercel-storage\.com\/fotos-perfil\/[a-f0-9-]{36}\.(jpg|png|webp)$/i;

      if (!urlBlobValida.test(fotoPerfilUrl)) {
        return null;
      }

      const resultado = await get(fotoPerfilUrl, {
        access: "private",
      });

      if (resultado?.statusCode !== 200 || !resultado.stream) {
        return null;
      }

      const arrayBuffer = await new Response(resultado.stream).arrayBuffer();

      return {
        buffer: Buffer.from(arrayBuffer),
        contentType: obterTipoImagem(fotoPerfilUrl),
      };
    }

    // Buscar imagem armazenada localmente.
    const prefixo = "/uploads/fotos-perfil/";

    if (!fotoPerfilUrl.startsWith(prefixo)) {
      return null;
    }

    const nomeArquivo = fotoPerfilUrl.slice(prefixo.length);

    if (!/^[a-f0-9-]{36}\.(jpg|png|webp)$/i.test(nomeArquivo)) {
      return null;
    }

    try {
      const buffer = await fs.readFile(path.join(pastaFotos, nomeArquivo));

      return {
        buffer,
        contentType: obterTipoImagem(nomeArquivo),
      };
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") {
        return null;
      }

      throw error;
    }
  },

  salvar: async (arquivo: Express.Multer.File) => {
    const tipoArquivo = await fileTypeFromBuffer(arquivo.buffer).catch(
      () => undefined,
    );

    if (
      !tipoArquivo ||
      tipoArquivo.mime !== arquivo.mimetype ||
      !["image/jpeg", "image/png", "image/webp"].includes(tipoArquivo.mime)
    ) {
      throw new HttpError(400, "Arquivo de imagem inválido.");
    }

    const nomeArquivo = `${randomUUID()}.${tipoArquivo.ext}`;

    // Armazenamento na nuvem.
    if (utilizarBlob()) {
      const blob = await put(`fotos-perfil/${nomeArquivo}`, arquivo.buffer, {
        access: "private",
        contentType: tipoArquivo.mime,
      });

      return blob.url;
    }

    // Armazenamento local.
    await fs.mkdir(pastaFotos, { recursive: true });

    await fs.writeFile(path.join(pastaFotos, nomeArquivo), arquivo.buffer, {
      flag: "wx",
    });

    return `/uploads/fotos-perfil/${nomeArquivo}`;
  },

  excluir: async (fotoPerfilUrl: string | null) => {
    if (!fotoPerfilUrl) {
      return;
    }

    // Excluir imagem armazenada no Vercel Blob.
    if (utilizarBlob()) {
      const urlBlobValida =
        /^https:\/\/[a-z0-9-]+\.private\.blob\.vercel-storage\.com\/fotos-perfil\/[a-f0-9-]{36}\.(jpg|png|webp)$/i;

      if (urlBlobValida.test(fotoPerfilUrl)) {
        await del(fotoPerfilUrl);
      }

      return;
    }

    // Excluir imagem armazenada localmente.
    const prefixo = "/uploads/fotos-perfil/";

    if (fotoPerfilUrl.startsWith(prefixo)) {
      const nomeArquivo = fotoPerfilUrl.slice(prefixo.length);

      if (!/^[a-f0-9-]{36}\.(jpg|png|webp)$/i.test(nomeArquivo)) {
        return;
      }

      try {
        await fs.unlink(path.join(pastaFotos, nomeArquivo));
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
          throw error;
        }
      }
    }
  },
};
