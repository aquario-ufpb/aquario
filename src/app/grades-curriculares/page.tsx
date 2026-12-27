"use client";

import { useOwnSigaaAcademicState } from "@/lib/client/hooks/use-sigaa";
import { curriculumStatus } from "@/lib/shared/sigaa/curriculum-status";
import { normalizeCurriculumCode } from "@/lib/shared/sigaa/curriculum-code";
import { useAuth } from "@/contexts/auth-context";
import { trackEvent } from "@/analytics/posthog-client";
import { CurriculumGraph } from "@/components/pages/grades-curriculares/curriculum-graph";
import { CursoSelector } from "@/components/pages/grades-curriculares/curso-selector";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { useAllCursos } from "@/lib/client/hooks/use-admin-cursos";
import { useSemestreAtivo } from "@/lib/client/hooks/use-calendario-academico";
import { useDisciplinasConcluidas } from "@/lib/client/hooks/use-disciplinas-concluidas";
import {
  useDisciplinasSemestreAtivo,
  useMarcarDisciplinas,
} from "@/lib/client/hooks/use-disciplinas-semestre";
import { useGradeCurricular } from "@/lib/client/hooks/use-grade-curricular";
import {
  usePublicCourses,
  usePublicCurricula,
  usePublicGrade,
  usePublicCurriculumIdentity,
} from "@/lib/client/hooks/use-public-curricula";
import { matchPublicCourse, publicCourseCandidates } from "@/lib/shared/planner/course-match";
import { applyAcademicCurriculum } from "@/lib/shared/sigaa/curriculum-requirements";
import { useCurrentUser } from "@/lib/client/hooks/use-usuarios";
import { PAGE_HEADER_TEXT } from "@/lib/shared/constants/page-header-text";
import { ArrowRight, BookOpen } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

export default function GradesCurricularesPage() {
  const [selectedCursoId, setSelectedCursoId] = useState<string | null>(null);
  const [autoSelected, setAutoSelected] = useState(false);
  const [selectionMode, setSelectionMode] = useState(false);
  const [showLocalGrade, setShowLocalGrade] = useState(false);
  const [publicCurriculum, setPublicCurriculum] = useState<{
    courseId: string;
    code: string;
  } | null>(null);

  const { data: cursos = [], isLoading: cursosLoading } = useAllCursos();
  const { isLoading: authLoading, token } = useAuth();
  const { data: user, isPending: userPending } = useCurrentUser();
  const sigaa = useOwnSigaaAcademicState(!!user);
  const imported = sigaa.data?.snapshot;
  const publicCourses = usePublicCourses();
  const profilePublicCourse = matchPublicCourse(
    publicCourses.data?.courses ?? [],
    imported?.payload.identity?.sourceCourse,
    user?.curso?.nome
  );
  const selectedPublicId = selectedCursoId?.startsWith("sigaa:") ? selectedCursoId.slice(6) : null;
  const isLoggedIn = !!user;
  const ownCandidates = publicCourseCandidates(
    publicCourses.data?.courses ?? [],
    imported?.payload.identity?.sourceCourse || user?.curso?.nome || ""
  );
  const knownOtherCourse =
    !!selectedPublicId &&
    ownCandidates.length > 0 &&
    !ownCandidates.some(course => course.id === selectedPublicId);
  const lookupCourseId = selectedPublicId
    ? knownOtherCourse
      ? null
      : (user?.curso?.id ?? null)
    : selectedCursoId;
  const lookupOwnCourse = !!user && lookupCourseId === user.curso.id;
  const ownLookupReady =
    !sigaa.isPending &&
    (!imported?.payload.curriculum.code || !publicCourses.isPending) &&
    (!selectedPublicId || !publicCourses.isPending);
  const gradeLookup =
    lookupOwnCourse && imported?.payload.curriculum.code && !(showLocalGrade && !selectedPublicId)
      ? {
          codigo: normalizeCurriculumCode(imported.payload.curriculum.code),
          ...(profilePublicCourse
            ? { sigaaCourseId: profilePublicCourse.id }
            : { sigaaCourseName: imported.payload.identity?.sourceCourse || user?.curso?.nome }),
        }
      : undefined;
  const localGrade = useGradeCurricular(lookupCourseId, gradeLookup, {
    enabled: !lookupOwnCourse || ownLookupReady,
  });
  const resolvedOwnPublicId =
    lookupOwnCourse &&
    localGrade.data?.source === "SIGAA" &&
    imported?.payload.curriculum.code &&
    normalizeCurriculumCode(localGrade.data.curriculoCodigo) ===
      normalizeCurriculumCode(imported.payload.curriculum.code)
      ? localGrade.data.publicCourseId
      : undefined;
  const needsIdentity =
    !!selectedPublicId &&
    lookupOwnCourse &&
    ownLookupReady &&
    !localGrade.isPending &&
    !profilePublicCourse &&
    !resolvedOwnPublicId &&
    !!imported?.payload.curriculum.code &&
    ownCandidates.some(course => course.id === selectedPublicId);
  const publicIdentity = usePublicCurriculumIdentity(
    needsIdentity ? ownCandidates : [],
    imported?.payload.curriculum.code
      ? normalizeCurriculumCode(imported.payload.curriculum.code)
      : null
  );
  const isOwnCourse =
    isLoggedIn &&
    (selectedCursoId === user?.curso?.id ||
      (!!selectedPublicId &&
        selectedPublicId ===
          (profilePublicCourse?.id ?? resolvedOwnPublicId ?? publicIdentity.course?.id)));
  const publicIndex = usePublicCurricula(selectedPublicId);
  const selectedCode =
    publicCurriculum?.courseId === selectedPublicId
      ? publicCurriculum.code
      : isOwnCourse && imported?.payload.curriculum.code
        ? normalizeCurriculumCode(imported.payload.curriculum.code)
        : (publicIndex.data?.curricula[0]?.code ?? null);
  const publicGradeReady =
    !lookupOwnCourse || (ownLookupReady && !localGrade.isPending && !publicIdentity.isPending);
  const publicGrade = usePublicGrade(selectedPublicId, publicGradeReady ? selectedCode : null);
  const gradeQuery = selectedPublicId ? publicGrade : localGrade;
  const grade = useMemo(
    () =>
      applyAcademicCurriculum(
        lookupOwnCourse && !ownLookupReady ? undefined : (gradeQuery.data ?? undefined),
        isOwnCourse ? imported?.payload : null
      ),
    [gradeQuery.data, imported, isOwnCourse, lookupOwnCourse, ownLookupReady]
  );
  const gradeLoading =
    (lookupOwnCourse && !ownLookupReady) ||
    gradeQuery.isLoading ||
    (!!selectedPublicId && (publicIndex.isLoading || !publicGradeReady));
  const gradeError = gradeQuery.isError || (!!selectedPublicId && publicIndex.isError);
  const retryGrade = () =>
    selectedPublicId && publicIndex.isError ? publicIndex.refetch() : gradeQuery.refetch();
  const courseOptions = [
    ...cursos.map(course => ({ ...course, campus: "Catálogo local" })),
    ...(publicCourses.data?.courses ?? []).map(course => ({
      id: `sigaa:${course.id}`,
      nome: course.name,
      campus: course.campus,
      modalidade: course.modality,
    })),
  ];
  const { data: concluidasData } = useDisciplinasConcluidas();
  const { data: semestreData } = useDisciplinasSemestreAtivo();
  const { data: semestreAtivo } = useSemestreAtivo();
  const marcarMutation = useMarcarDisciplinas();

  const canMark = isOwnCourse && grade?.source !== "SIGAA";

  // Auto-select: user's course if logged in, otherwise first available
  useEffect(() => {
    if (
      authLoading ||
      cursosLoading ||
      (token && userPending) ||
      autoSelected ||
      selectedCursoId ||
      (cursos.length === 0 && !publicCourses.data?.courses.length)
    ) {
      return;
    }

    const userCursoId = user?.curso?.id;
    if (userCursoId && cursos.some(c => c.id === userCursoId)) {
      setSelectedCursoId(userCursoId);
    } else {
      const firstPublic = publicCourses.data?.courses[0];
      setSelectedCursoId(cursos[0]?.id ?? (firstPublic ? `sigaa:${firstPublic.id}` : null));
    }
    setAutoSelected(true);
  }, [
    cursos,
    publicCourses.data,
    user,
    autoSelected,
    selectedCursoId,
    authLoading,
    cursosLoading,
    token,
    userPending,
  ]);

  const handleSelectionModeChange = useCallback((enabled: boolean) => {
    setSelectionMode(enabled);
  }, []);

  const academicStatus = useMemo(() => {
    if (!isOwnCourse || !grade) {
      return null;
    }
    return curriculumStatus(
      grade.disciplinas,
      concluidasData?.disciplinaIds ?? [],
      semestreData?.disciplinas?.map(item => item.disciplinaId) ?? [],
      imported?.payload.curriculum.components ?? []
    );
  }, [isOwnCourse, grade, concluidasData, semestreData, imported]);
  const completedIds = academicStatus?.completedIds;
  const cursandoIds = academicStatus?.enrolledIds;
  const curriculumMismatch =
    isOwnCourse &&
    imported &&
    grade &&
    normalizeCurriculumCode(imported.payload.curriculum.code) !==
      normalizeCurriculumCode(grade.curriculoCodigo);

  // Handler for marking disciplines (bulk or single)
  const handleMarcarDisciplinas = useCallback(
    async (disciplinaIds: string[], status: "concluida" | "cursando" | "none") => {
      if (disciplinaIds.some(id => academicStatus?.importedIds.has(id))) {
        toast.info(
          "O status dessas disciplinas vem do SIGAA. Atualize a conexão em Dados acadêmicos para conferir mudanças."
        );
        return false;
      }
      try {
        await marcarMutation.mutateAsync({ disciplinaIds, status });
        const n = disciplinaIds.length;
        const messages: Record<string, string> = {
          concluida:
            n === 1
              ? "Marcada como concluída!"
              : `${n} disciplina(s) marcada(s) como concluída(s)!`,
          cursando:
            n === 1 ? "Marcada como cursando!" : `${n} disciplina(s) marcada(s) como cursando!`,
          none: n === 1 ? "Status removido." : `${n} disciplina(s) desmarcada(s).`,
        };
        toast.success(messages[status]);
      } catch {
        toast.error("Erro ao salvar. Tente novamente.");
        return false;
      }
    },
    [marcarMutation, academicStatus]
  );

  // Count cursando disciplines without turma for nudge banner
  const cursandoWithoutTurma = useMemo(() => {
    if (!isOwnCourse || !semestreData?.disciplinas) {
      return 0;
    }
    return semestreData.disciplinas.filter(d => d.turma === null).length;
  }, [isOwnCourse, semestreData]);

  return (
    <div className="mx-auto max-w-[1600px] px-3 pb-10 pt-6 sm:px-6 md:px-8 mt-20">
      <PageHeader
        title={PAGE_HEADER_TEXT.gradesCurriculares.title}
        subtitle={PAGE_HEADER_TEXT.gradesCurriculares.subtitle}
      />

      <CursoSelector
        cursos={courseOptions}
        selectedCursoId={selectedCursoId}
        onSelect={id => {
          setSelectedCursoId(id);
          setSelectionMode(false);
          const nome = courseOptions.find(c => c.id === id)?.nome;
          if (nome) {
            trackEvent("grade_curricular_curso_selected", { curso_nome: nome });
          }
        }}
        isLoading={cursosLoading}
      />
      {publicCourses.isError && (
        <p role="alert" className="mb-4 text-sm">
          Não foi possível carregar todos os cursos do SIGAA.{" "}
          <button className="underline" onClick={() => void publicCourses.refetch()}>
            Tentar novamente
          </button>
        </p>
      )}
      {publicIdentity.isError && (
        <p role="alert" className="mb-4 text-sm">
          Não foi possível confirmar o campus do seu currículo. Os status acadêmicos aguardam essa
          confirmação.{" "}
          <button className="underline" onClick={() => void publicIdentity.refetch()}>
            Tentar novamente
          </button>
        </p>
      )}
      {selectedPublicId && publicIndex.data && publicIndex.data.curricula.length > 0 && (
        <label className="mb-4 flex max-w-xl flex-col gap-1 text-sm">
          Currículo
          <select
            aria-label="Currículo do curso"
            className="h-10 rounded-md border bg-background px-3"
            value={selectedCode ?? ""}
            onChange={event => {
              setPublicCurriculum({ courseId: selectedPublicId, code: event.target.value });
              setSelectionMode(false);
            }}
          >
            {publicIndex.data.curricula.map(curriculum => (
              <option key={curriculum.id} value={curriculum.code}>
                {curriculum.code}
                {curriculum.year ? ` · criado em ${curriculum.year}` : ""}
              </option>
            ))}
            {selectedCode &&
              !publicIndex.data.curricula.some(item => item.code === selectedCode) && (
                <option value={selectedCode}>{selectedCode} · importado do SIGAA</option>
              )}
          </select>
        </label>
      )}
      {grade?.source === "SIGAA" && (
        <p className="mb-4 rounded-lg border p-3 text-sm text-muted-foreground">
          Estrutura carregada do SIGAA, incluindo optativas. Requisitos não publicados nesta
          estrutura continuam a verificar.{" "}
          <a href={grade.sourceUrl} target="_blank" rel="noopener noreferrer" className="underline">
            Ver estrutura oficial
          </a>
        </p>
      )}

      {isOwnCourse && sigaa.isLoading && (
        <p role="status" className="mb-4 text-sm text-muted-foreground">
          Carregando status acadêmicos do SIGAA…
        </p>
      )}
      {isOwnCourse && sigaa.isError && (
        <p role="alert" className="mb-4 rounded-lg border p-3 text-sm">
          Não foi possível carregar os status SIGAA; somente marcações manuais estão disponíveis.{" "}
          <button className="underline" onClick={() => void sigaa.refetch()}>
            Tentar novamente
          </button>
        </p>
      )}
      {isOwnCourse && imported && (
        <div className="mb-4 space-y-2 rounded-lg border bg-card p-3 text-xs text-muted-foreground">
          <p>
            Status SIGAA têm prioridade sobre marcações manuais, como em Dados acadêmicos.{" "}
            <Link href="/me/academico" className="underline">
              Ver conexão e dados importados
            </Link>
          </p>
          {curriculumMismatch && (
            <p>
              A importação usa o currículo {imported.payload.curriculum.code}; esta grade é do
              currículo {grade?.curriculoCodigo}. Os status são associados apenas por código exato
              da disciplina.
            </p>
          )}
          {!!academicStatus?.missing.length && (
            <details>
              <summary className="cursor-pointer">
                {academicStatus.missing.length}{" "}
                {academicStatus.missing.length === 1
                  ? "disciplina concluída ou cursando não consta nesta grade"
                  : "disciplinas concluídas ou cursando não constam nesta grade"}
              </summary>
              <ul className="mt-2 space-y-1">
                {academicStatus.missing.map(item => (
                  <li key={item.code}>
                    {item.name} · {item.code}
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>
      )}

      {/* Nudge banner: cursando disciplines without turma */}
      {cursandoWithoutTurma > 0 && (
        <div className="mb-4 p-3 rounded-lg bg-purple-50 dark:bg-purple-950/30 border border-purple-200 dark:border-purple-800/50 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-sm text-purple-800 dark:text-purple-200">
            <BookOpen className="w-4 h-4 flex-shrink-0" />
            <span>
              Você tem {cursandoWithoutTurma} disciplina{cursandoWithoutTurma !== 1 ? "s" : ""}{" "}
              cursando sem turma definida.
            </span>
          </div>
          <Link
            href="/calendario"
            className="flex items-center gap-1 text-sm font-medium text-purple-700 dark:text-purple-300 hover:underline whitespace-nowrap"
          >
            Definir turmas
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      )}

      {/* Loading state */}
      {gradeLoading && selectedCursoId && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="flex flex-col gap-2 min-w-[150px]">
              <Skeleton className="h-8 w-full" />
              {Array.from({ length: 5 }).map((_, j) => (
                <Skeleton key={j} className="h-20 w-full" />
              ))}
            </div>
          ))}
        </div>
      )}

      {/* No data state */}
      {gradeError && (
        <div
          role="alert"
          className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4 text-sm"
        >
          <p>Não foi possível atualizar a grade curricular. Tente novamente.</p>
          <Button variant="outline" size="sm" onClick={() => void retryGrade()}>
            Tentar novamente
          </Button>
        </div>
      )}
      {selectedCursoId && !gradeLoading && !gradeError && !grade && (
        <div className="text-center py-20 text-muted-foreground">
          <p className="text-lg">Nenhuma grade curricular encontrada para este curso</p>
          {!selectedPublicId && gradeLookup && (
            <Button
              variant="outline"
              size="sm"
              className="mt-4"
              onClick={() => setShowLocalGrade(true)}
            >
              Ver grade local
            </Button>
          )}
        </div>
      )}

      {/* Graph */}
      {grade && (
        <CurriculumGraph
          key={grade.curriculoId}
          browsable
          disciplinas={grade.disciplinas}
          cursoNome={grade.cursoNome}
          curriculoCodigo={grade.curriculoCodigo}
          completedDisciplinaIds={completedIds}
          cursandoDisciplinaIds={cursandoIds}
          importedDisciplinaIds={academicStatus?.importedIds}
          selectionMode={canMark ? selectionMode : false}
          onSelectionModeChange={canMark ? handleSelectionModeChange : undefined}
          onSaveWithStatus={canMark ? handleMarcarDisciplinas : undefined}
          onMarcarDisciplina={
            canMark ? (id, status) => handleMarcarDisciplinas([id], status) : undefined
          }
          isSaving={marcarMutation.isPending}
          isLoggedIn={isOwnCourse}
          activeSemestreNome={semestreAtivo?.nome}
        />
      )}
    </div>
  );
}
