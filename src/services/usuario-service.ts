import { prisma } from "../database/index.js";
import { HttpError } from "../errors/HttpError.js";
import fotoPerfilService from "./foto-perfil-service.js";

type AtualizarUsuarioData = {
  apelido?: string;
};

async function excluirFotoComSeguranca(fotoPerfilUrl: string | null) {
  try {
    await fotoPerfilService.excluir(fotoPerfilUrl);
  } catch (error) {
    console.error("Erro ao excluir foto de perfil:", error);
  }
}

export default {
  buscarDados: async (usuarioId: number) => {
    const usuario = await prisma.usuario.findUnique({
      where: {
        id: usuarioId,
      },

      select: {
        id: true,
        apelido: true,
        email: true,
        tipo: true,
        dataCriacao: true,
        fotoPerfilUrl: true,
      },
    });

    if (!usuario) {
      throw new HttpError(404, "Usuário não encontrado.");
    }

    return usuario;
  },

  buscarFotoPerfil: async (usuarioId: number) => {
    const usuario = await prisma.usuario.findUnique({
      where: {
        id: usuarioId,
      },
      select: {
        fotoPerfilUrl: true,
      },
    });

    if (!usuario) {
      throw new HttpError(404, "Usuário não encontrado.");
    }

    const foto = await fotoPerfilService.buscar(usuario.fotoPerfilUrl);

    if (!foto) {
      throw new HttpError(404, "Foto de perfil não encontrada.");
    }

    return foto;
  },

  atualizar: async (usuarioId: number, dados: AtualizarUsuarioData) => {
    const usuarioExistente = await prisma.usuario.findUnique({
      where: {
        id: usuarioId,
      },
    });

    if (!usuarioExistente) {
      throw new HttpError(404, "Usuário não encontrado.");
    }

    const usuario = await prisma.usuario.update({
      where: {
        id: usuarioId,
      },

      data: {
        ...(dados.apelido !== undefined && {
          apelido: dados.apelido,
        }),
      },

      select: {
        id: true,
        apelido: true,
        email: true,
        tipo: true,
        dataCriacao: true,
        fotoPerfilUrl: true,
      },
    });

    return usuario;
  },

  deletar: async (usuarioId: number) => {
    const usuarioExistente = await prisma.usuario.findUnique({
      where: {
        id: usuarioId,
      },
    });

    if (!usuarioExistente) {
      throw new HttpError(404, "Usuário não encontrado.");
    }

    if (usuarioExistente.tipo === "administrador") {
      throw new HttpError(
        403,
        "O administrador não pode excluir a própria conta.",
      );
    }

    const usuarioExcluido = await prisma.usuario.delete({
      where: {
        id: usuarioId,
      },
    });

    await excluirFotoComSeguranca(usuarioExcluido.fotoPerfilUrl);
  },

  atualizarFotoPerfil: async (
    usuarioId: number,
    arquivo: Express.Multer.File,
  ) => {
    const usuarioExistente = await prisma.usuario.findUnique({
      where: {
        id: usuarioId,
      },
      select: {
        fotoPerfilUrl: true,
      },
    });

    if (!usuarioExistente) {
      throw new HttpError(404, "Usuário não encontrado.");
    }

    // Salva a nova imagem e recebe seu endereço.
    const fotoPerfilUrl = await fotoPerfilService.salvar(arquivo);

    try {
      // Atualiza o endereço da foto no banco de dados.
      const usuario = await prisma.usuario.update({
        where: {
          id: usuarioId,
          fotoPerfilUrl: usuarioExistente.fotoPerfilUrl,
        },
        data: {
          fotoPerfilUrl,
        },
        select: {
          id: true,
          apelido: true,
          email: true,
          tipo: true,
          dataCriacao: true,
          fotoPerfilUrl: true,
        },
      });

      // Exclui a imagem antiga somente após atualizar o banco.
      await excluirFotoComSeguranca(usuarioExistente.fotoPerfilUrl);

      return usuario;
    } catch (error) {
      // Tenta excluir a nova imagem caso a atualização falhe.
      await excluirFotoComSeguranca(fotoPerfilUrl);

      throw error;
    }
  },
};
