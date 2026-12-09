export const PAPEIS = ["admin", "rh", "gestor", "entrevistador"] as const;
export type Papel = (typeof PAPEIS)[number];

export const NOME_PAPEL: Record<Papel, string> = {
  admin: "Administrador",
  rh: "RH",
  gestor: "Gestor",
  entrevistador: "Entrevistador",
};

export const PERMISSOES = [
  "usuarios.gerenciar",
  "configuracoes.gerenciar",
  "auditoria.ver",
  "cadastros.gerenciar",
  "vagas.ver",
  "vagas.gerenciar",
  "vagas.aprovar",
  "candidatos.ver",
  "candidatos.dados_pessoais",
  "candidatos.editar",
  "curriculos.ver",
  "titulares.gerenciar",
  "relatorios.ver",
  "relatorios.exportar",
] as const;
export type Permissao = (typeof PERMISSOES)[number];
