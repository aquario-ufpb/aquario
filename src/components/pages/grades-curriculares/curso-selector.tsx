import { CoursePicker } from "@/components/shared/course-picker";

type CursoSelectorProps = {
  cursos: { id: string; nome: string; campus?: string; modalidade?: string }[];
  selectedCursoId: string | null;
  onSelect: (cursoId: string) => void;
  isLoading: boolean;
};

export function CursoSelector({
  cursos,
  selectedCursoId,
  onSelect,
  isLoading,
}: CursoSelectorProps) {
  return (
    <div className="mb-6">
      <div className="max-w-xl">
        <CoursePicker
          label="Curso da grade curricular"
          value={selectedCursoId ?? ""}
          onChange={onSelect}
          courses={cursos.map(curso => ({
            id: curso.id,
            name: curso.nome,
            campus: curso.campus ?? "",
            modality: curso.modalidade ?? "",
          }))}
        />
      </div>
      {isLoading && (
        <p role="status" className="mt-1 text-xs text-muted-foreground">
          Carregando cursos…
        </p>
      )}
    </div>
  );
}
