import type { UsuarioWithRelations, UsuarioCreateInput, PapelPlataforma } from "./types";
import type { OnboardingMetadata } from "@/lib/shared/types";

export type UpdateOwnProfileResult =
  /** `cursoAnteriorId` só vem quando esta edição trocou o curso. */
  { cursoAnteriorId: string | null } | "user_not_found" | "curso_not_found" | "sigaa_connected";

export type IUsuariosRepository = {
  /**
   * Create a new user
   */
  create(data: UsuarioCreateInput): Promise<UsuarioWithRelations>;

  /**
   * Find a user by ID
   */
  findById(id: string): Promise<UsuarioWithRelations | null>;

  /**
   * Find a user by email (case-insensitive)
   */
  findByEmail(email: string): Promise<UsuarioWithRelations | null>;

  /**
   * Find a user by slug
   */
  findBySlug(slug: string): Promise<UsuarioWithRelations | null>;

  /**
   * List all users
   */
  findMany(): Promise<UsuarioWithRelations[]>;

  /**
   * Find users with pagination
   */
  findManyPaginated(options: {
    page?: number;
    limit?: number;
    filter?: "all" | "facade" | "real";
    search?: string;
  }): Promise<{ users: UsuarioWithRelations[]; total: number }>;

  /**
   * Search users with limit (for autocomplete/search)
   */
  search(options: { query: string; limit?: number }): Promise<UsuarioWithRelations[]>;

  /**
   * Mark a user as email verified
   */
  markAsVerified(id: string): Promise<void>;

  /**
   * Update user's password hash
   */
  updatePassword(id: string, senhaHash: string): Promise<void>;

  /**
   * Update user's platform role
   */
  updatePapelPlataforma(id: string, papelPlataforma: PapelPlataforma): Promise<void>;

  /**
   * Update user's profile photo URL
   */
  updateFotoPerfil(id: string, urlFotoPerfil: string | null): Promise<void>;

  /**
   * Update user's centro
   */
  updateCentro(id: string, centroId: string): Promise<void>;

  /**
   * Update user's curso
   */
  updateCurso(id: string, cursoId: string): Promise<void>;

  /**
   * Update user's slug
   */
  updateSlug(id: string, slug: string | null): Promise<void>;

  /**
   * Update user's periodo atual
   */
  updatePeriodoAtual(id: string, periodoAtual: string | null): Promise<void>;

  /**
   * Edição do próprio perfil, numa transação. O centro acompanha o curso. Com o SIGAA conectado o
   * curso não muda por aqui: a troca exige a confirmação do próprio SIGAA (course-change).
   * Disciplinas já marcadas são mantidas.
   */
  updateOwnProfile(
    id: string,
    data: { nome?: string; cursoId?: string }
  ): Promise<UpdateOwnProfileResult>;

  /**
   * Get user's onboarding metadata
   */
  getOnboardingMetadata(userId: string): Promise<OnboardingMetadata | null>;

  /**
   * Deep-merge partial onboarding metadata into existing
   */
  updateOnboardingMetadata(userId: string, metadata: Partial<OnboardingMetadata>): Promise<void>;

  /**
   * Clear onboarding metadata (set to null)
   */
  clearOnboardingMetadata(userId: string): Promise<void>;

  /**
   * Delete a user
   */
  delete(id: string): Promise<void>;

  /**
   * Autoexclusão (LGPD / política da Google Play), numa transação:
   * - projetos em que o usuário é o único autor são apagados;
   * - nos compartilhados, se ele era o autor principal, outro autor assume (entidade primeiro);
   * - a conta é removida; vínculos, sessões, dados do SIGAA e aparelhos de push vão em cascata,
   *   e as vagas que ele publicou continuam na entidade.
   * Devolve as imagens que ficaram sem dono (foto de perfil e capas dos projetos apagados).
   */
  excluirConta(id: string): Promise<{ imagensOrfas: string[] }>;
};
