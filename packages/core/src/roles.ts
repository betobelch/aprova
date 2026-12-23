/** Perfis da equipe e o que cada um pode fazer. O backend consulta esta tabela antes de qualquer escrita. */
export const ROLES = ['OWNER', 'DESIGNER', 'VIEWER'] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABELS: Record<Role, string> = { OWNER: 'Dono', DESIGNER: 'Designer', VIEWER: 'Visualizador' };
export const ROLE_HINTS: Record<Role, string> = {
  OWNER: 'Faz tudo, inclusive equipe, marca, integrações e plano.',
  DESIGNER: 'Cria projetos, envia versões, responde e resolve comentários.',
  VIEWER: 'Só acompanha: vê peças, comentários e aprovações.',
};

export type Permission = 'work:write' | 'studio:manage' | 'members:manage' | 'billing:manage';

const MATRIX: Record<Role, readonly Permission[]> = {
  OWNER: ['work:write', 'studio:manage', 'members:manage', 'billing:manage'],
  DESIGNER: ['work:write'],
  VIEWER: [],
};

export const can = (role: Role, permission: Permission): boolean => MATRIX[role].includes(permission);

export class ForbiddenError extends Error {
  constructor(message = 'Seu perfil não permite esta ação.') {
    super(message);
    this.name = 'ForbiddenError';
  }
}

export function assertCan(role: Role, permission: Permission): void {
  if (!can(role, permission)) throw new ForbiddenError();
}
