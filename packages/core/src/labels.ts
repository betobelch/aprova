export const PIECE_STATUSES = ['WAITING_CLIENT', 'CHANGES_REQUESTED', 'IN_PROGRESS', 'APPROVED'] as const;
export type PieceStatus = (typeof PIECE_STATUSES)[number];
export const PIECE_STATUS_LABELS: Record<PieceStatus, string> = {
  WAITING_CLIENT: 'Aguardando cliente',
  CHANGES_REQUESTED: 'Ajustes pedidos',
  IN_PROGRESS: 'Em andamento',
  APPROVED: 'Aprovada',
};

export type CommentStatus = 'OPEN' | 'RESOLVED' | 'DISCARDED';
export const COMMENT_STATUS_LABELS: Record<CommentStatus, string> = {
  OPEN: 'Aberto',
  RESOLVED: 'Resolvido',
  DISCARDED: 'Descartado',
};
