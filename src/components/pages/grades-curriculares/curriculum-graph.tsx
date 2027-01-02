"use client";

import { useState, useRef, useCallback, useEffect, useLayoutEffect, useMemo } from "react";
import type { GradeDisciplinaNode } from "@/lib/shared/types";
import { disciplineRequirement } from "@/lib/shared/sigaa/curriculum-requirements";
import { checkRequirement } from "@/lib/shared/planner/requirements";
import { CurriculumPeriods } from "./curriculum-periods";
import { Input } from "@/components/ui/input";
import { DisciplineNode } from "./discipline-node";
import { GraphEdges } from "./graph-edges";
import { DisciplineDetailDialog } from "./discipline-detail-dialog";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Tooltip,
  TooltipContent,
  TooltipPortal,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  Save,
  CheckCircle2,
  ListChecks,
  Lock,
  Check,
  X,
  XCircle,
  BookOpen,
  ChevronDown,
  CircleDot,
  Download,
  Search,
  Network,
  LayoutGrid,
} from "lucide-react";
import { exportGradeAsImage } from "@/lib/client/grades-curriculares/export";
import { trackEvent } from "@/analytics/posthog-client";
import { toast } from "sonner";
import { cn } from "@/lib/client/utils";

/** Export modes — union type prevents invalid state combinations */
type ExportMode = "progress" | "blank" | null;

/** Statuses a bulk selection can be saved as */
type SaveStatus = "concluida" | "cursando" | "none";

/** Labels used when a single save action is rendered as a direct button */
const SAVE_STATUS_LABEL: Record<SaveStatus, string> = {
  concluida: "Salvar como Concluídas",
  cursando: "Salvar como Cursando",
  none: "Desmarcar",
};

function computeHighlightChain(
  code: string,
  disciplines: GradeDisciplinaNode[]
): Set<string> | null {
  const codeToDisc = new Map<string, GradeDisciplinaNode>();
  for (const d of disciplines) {
    codeToDisc.set(d.codigo, d);
  }
  if (!codeToDisc.has(code)) {
    return null;
  }

  const codes = new Set<string>();
  codes.add(code);

  const walkUp = (c: string) => {
    const disc = codeToDisc.get(c);
    if (!disc) {
      return;
    }
    for (const req of disc.preRequisitos) {
      if (!codes.has(req) && codeToDisc.has(req)) {
        codes.add(req);
        walkUp(req);
      }
    }
  };

  const walkDown = (c: string) => {
    for (const d of disciplines) {
      if (d.preRequisitos.includes(c) && !codes.has(d.codigo)) {
        codes.add(d.codigo);
        walkDown(d.codigo);
      }
    }
  };

  walkUp(code);
  walkDown(code);
  return codes;
}

type CurriculumGraphProps = {
  disciplinas: GradeDisciplinaNode[];
  cursoNome: string;
  curriculoCodigo: string;
  completedDisciplinaIds?: Set<string>;
  cursandoDisciplinaIds?: Set<string>;
  importedDisciplinaIds?: Set<string>;
  selectionMode?: boolean;
  onSelectionModeChange?: (enabled: boolean) => void;
  /** Resolve to `false` when nothing was saved, so the selection is kept. */
  onSaveWithStatus?: (
    disciplinaIds: string[],
    status: SaveStatus
  ) => void | boolean | Promise<void | boolean>;
  onMarcarDisciplina?: (disciplinaId: string, status: SaveStatus) => void;
  isSaving?: boolean;
  isLoggedIn?: boolean;
  activeSemestreNome?: string;
  /** Restrict which save statuses appear in the dropdown. If only one, renders a direct button. */
  allowedSaveStatuses?: SaveStatus[];
  /** Use a period-by-period list on small screens while preserving the full graph on desktop. */
  mobileLayout?: "graph" | "list";
  /** Responsive browsing controls for the standalone curriculum page. */
  browsable?: boolean;
  /** Initial bulk selection. Read once on mount so refetches never undo user edits. */
  initialSelectedDisciplinaIds?: readonly string[];
};

export function CurriculumGraph({
  disciplinas,
  cursoNome,
  curriculoCodigo,
  completedDisciplinaIds,
  cursandoDisciplinaIds,
  importedDisciplinaIds,
  selectionMode,
  onSelectionModeChange,
  onSaveWithStatus,
  onMarcarDisciplina,
  isSaving,
  isLoggedIn,
  activeSemestreNome,
  allowedSaveStatuses,
  mobileLayout = "graph",
  browsable = false,
  initialSelectedDisciplinaIds,
}: CurriculumGraphProps) {
  const [view, setView] = useState<"periods" | "map">("map");
  const [search, setSearch] = useState("");
  const [periodFilter, setPeriodFilter] = useState("all");
  const [fitMap, setFitMap] = useState(true);
  const [showAllUnassigned, setShowAllUnassigned] = useState(false);
  const [showOptativas, setShowOptativas] = useState(true);
  const [clickedCode, setClickedCode] = useState<string | null>(null);
  const [hoveredCode, setHoveredCode] = useState<string | null>(null);
  const [selectedDisc, setSelectedDisc] = useState<GradeDisciplinaNode | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [nodeRects, setNodeRects] = useState<Map<string, DOMRect>>(new Map());
  const [containerRect, setContainerRect] = useState<DOMRect | null>(null);
  // Selection set for bulk mode (keyed on disciplinaId)
  const [selectionSet, setSelectionSet] = useState<Set<string>>(
    () => new Set(initialSelectedDisciplinaIds)
  );
  const initialSelectionKey = useMemo(
    () => [...(initialSelectedDisciplinaIds ?? [])].sort().join("|"),
    [initialSelectedDisciplinaIds]
  );
  const appliedInitialSelectionKeyRef = useRef(initialSelectionKey);
  const hasUserEditedSelectionRef = useRef(false);

  useEffect(() => {
    const suggestionsArrivedAfterMount =
      appliedInitialSelectionKeyRef.current === "" && initialSelectionKey !== "";
    if (suggestionsArrivedAfterMount && !hasUserEditedSelectionRef.current) {
      setSelectionSet(new Set(initialSelectedDisciplinaIds));
    }
    appliedInitialSelectionKeyRef.current = initialSelectionKey;
  }, [initialSelectedDisciplinaIds, initialSelectionKey]);

  const [exportMode, setExportMode] = useState<ExportMode>(null);
  const isExporting = exportMode !== null;

  const containerRef = useRef<HTMLDivElement>(null);
  const scrollWrapperRef = useRef<HTMLDivElement>(null);
  const nodeRefsMap = useRef<Map<string, HTMLButtonElement>>(new Map());

  // Detect hover-capable devices (desktop) vs touch-only (mobile)
  const [canHover, setCanHover] = useState(false);
  useEffect(() => {
    setCanHover(window.matchMedia("(hover: hover) and (pointer: fine)").matches);
  }, []);

  // Clear selection set when exiting selection mode
  const handleSelectionModeChange = useCallback(
    (enabled: boolean) => {
      if (!enabled) {
        setSelectionSet(new Set());
      }
      onSelectionModeChange?.(enabled);
    },
    [onSelectionModeChange]
  );

  // Filter disciplines based on optativas toggle
  const visibleDisciplinas = useMemo(() => {
    if (showOptativas) {
      return disciplinas;
    }
    return disciplinas.filter(d => d.natureza === "OBRIGATORIA");
  }, [disciplinas, showOptativas]);

  const periodOptions = useMemo(
    () => [...new Set(visibleDisciplinas.map(d => d.periodo))].sort((a, b) => a - b),
    [visibleDisciplinas]
  );
  const displayedDisciplinas = useMemo(() => {
    if (!browsable || isExporting) {
      return visibleDisciplinas;
    }
    const query = search
      .trim()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLocaleLowerCase("pt-BR");
    return visibleDisciplinas.filter(
      d =>
        (periodFilter === "all" || String(d.periodo) === periodFilter) &&
        (!query ||
          `${d.nome} ${d.codigo}`
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .toLocaleLowerCase("pt-BR")
            .includes(query))
    );
  }, [browsable, isExporting, visibleDisciplinas, periodFilter, search]);

  // Group by period
  const periods = useMemo(() => {
    const map = new Map<number, GradeDisciplinaNode[]>();
    for (const d of displayedDisciplinas) {
      const list = map.get(d.periodo) ?? [];
      list.push(d);
      map.set(d.periodo, list);
    }
    return Array.from(map.entries()).sort(([a], [b]) => a - b);
  }, [displayedDisciplinas]);

  // Compute highlighted codes on click (mobile)
  const clickHighlightedCodes = useMemo(() => {
    if (!clickedCode) {
      return null;
    }
    return computeHighlightChain(clickedCode, visibleDisciplinas);
  }, [clickedCode, visibleDisciplinas]);

  // Compute highlighted codes on hover (desktop only)
  const hoverHighlightedCodes = useMemo(() => {
    if (!hoveredCode || clickedCode) {
      return null;
    }
    return computeHighlightChain(hoveredCode, visibleDisciplinas);
  }, [hoveredCode, clickedCode, visibleDisciplinas]);

  // Click highlighting takes priority over hover
  const activeHighlightedCodes = clickHighlightedCodes ?? hoverHighlightedCodes;

  // Measure node positions for SVG edges
  const measureNodes = useCallback(() => {
    if (!containerRef.current) {
      return;
    }
    const cRect = containerRef.current.getBoundingClientRect();
    setContainerRect(cRect);

    const rects = new Map<string, DOMRect>();
    nodeRefsMap.current.forEach((el, code) => {
      if (el) {
        rects.set(code, el.getBoundingClientRect());
      }
    });
    setNodeRects(rects);
  }, []);

  // biome-ignore lint/correctness/useExhaustiveDependencies: visibleDisciplinas triggers re-measurement when disciplines change
  useLayoutEffect(() => {
    measureNodes();
  }, [displayedDisciplinas, view, fitMap, showAllUnassigned, measureNodes]);

  useLayoutEffect(() => {
    const handler = () => measureNodes();
    window.addEventListener("resize", handler);
    return () => window.removeEventListener("resize", handler);
  }, [measureNodes]);

  // Clear clickedCode when it's no longer visible
  useLayoutEffect(() => {
    if (clickedCode && !visibleDisciplinas.some(d => d.codigo === clickedCode)) {
      setClickedCode(null);
    }
  }, [clickedCode, visibleDisciplinas]);

  const setNodeRef = useCallback((code: string, el: HTMLButtonElement | null) => {
    if (el) {
      nodeRefsMap.current.set(code, el);
    } else {
      nodeRefsMap.current.delete(code);
    }
  }, []);

  const handleExportImage = useCallback(
    async (mode: NonNullable<ExportMode>) => {
      if (!containerRef.current || !scrollWrapperRef.current) {
        toast.error("Erro ao exportar a grade curricular");
        return;
      }

      trackEvent("grade_curricular_export_image_click");
      setExportMode(mode);

      const wrapper = scrollWrapperRef.current;
      const originalMaxHeight = wrapper.style.maxHeight;
      const originalOverflow = wrapper.style.overflow;

      try {
        // Expand the scroll container so the full grade is visible for capture
        wrapper.style.maxHeight = "none";
        wrapper.style.overflow = "visible";

        // Double-rAF: first frame applies styles, second guarantees layout reflow
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        measureNodes();
        // Wait for React to re-render with the updated node measurements
        await new Promise(resolve => requestAnimationFrame(resolve));

        await exportGradeAsImage({
          graphElement: containerRef.current,
          cursoNome,
          curriculoCodigo,
        });
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Erro ao exportar a grade curricular");
      } finally {
        wrapper.style.maxHeight = originalMaxHeight;
        wrapper.style.overflow = originalOverflow;
        setExportMode(null);
        measureNodes();
      }
    },
    [cursoNome, curriculoCodigo, measureNodes]
  );

  const handleNodeClick = useCallback(
    (disc: GradeDisciplinaNode, e: React.MouseEvent) => {
      e.stopPropagation();
      if (canHover) {
        // Desktop: hover already shows deps, click opens dialog directly
        setSelectedDisc(disc);
        setDialogOpen(true);
      } else if (clickedCode === disc.codigo) {
        // Mobile second tap: open dialog
        setSelectedDisc(disc);
        setDialogOpen(true);
      } else {
        // Mobile first tap: highlight dependency chain
        setClickedCode(disc.codigo);
      }
    },
    [canHover, clickedCode]
  );

  const handleToggleSelect = useCallback((disciplinaId: string) => {
    hasUserEditedSelectionRef.current = true;
    setSelectionSet(prev => {
      const next = new Set(prev);
      if (next.has(disciplinaId)) {
        next.delete(disciplinaId);
      } else {
        next.add(disciplinaId);
      }
      return next;
    });
  }, []);

  // Saving as "cursando" erases the concluded record of every id sent. Fine when the
  // user picks a discipline on purpose, not when a shortcut sweeps it in.
  const bulkSkipsConcluidas =
    allowedSaveStatuses?.length === 1 && allowedSaveStatuses[0] === "cursando";

  /** Obrigatórias of a period the bulk shortcut is allowed to touch */
  const getBulkObrigatoriaIds = useCallback(
    (discs: GradeDisciplinaNode[]) =>
      discs
        .filter(d => d.natureza === "OBRIGATORIA")
        .map(d => d.disciplinaId)
        .filter(id => !bulkSkipsConcluidas || !completedDisciplinaIds?.has(id)),
    [bulkSkipsConcluidas, completedDisciplinaIds]
  );

  // Adds every eligible obrigatória of a period, or removes them all once each one
  // is selected. Only touches the selection — saving goes through the save button.
  const handleTogglePeriodoObrigatorias = useCallback(
    (discs: GradeDisciplinaNode[]) => {
      const obrigatoriaIds = getBulkObrigatoriaIds(discs);
      if (obrigatoriaIds.length === 0) {
        return;
      }
      hasUserEditedSelectionRef.current = true;
      setSelectionSet(prev => {
        const next = new Set(prev);
        const allSelected = obrigatoriaIds.every(id => prev.has(id));
        for (const id of obrigatoriaIds) {
          if (allSelected) {
            next.delete(id);
          } else {
            next.add(id);
          }
        }
        return next;
      });
    },
    [getBulkObrigatoriaIds]
  );

  /** Reads the same eligibility list the toggle writes, so the label can't lie */
  const areAllObrigatoriasSelected = (discs: GradeDisciplinaNode[]) => {
    const ids = getBulkObrigatoriaIds(discs);
    return ids.length > 0 && ids.every(id => selectionSet.has(id));
  };

  const handleContainerClick = useCallback(() => {
    setClickedCode(null);
  }, []);

  const handleSaveAs = useCallback(
    async (status: SaveStatus) => {
      if (selectionSet.size === 0) {
        return;
      }
      const saved = await onSaveWithStatus?.(Array.from(selectionSet), status);
      if (saved !== false) {
        setSelectionSet(new Set());
      }
    },
    [selectionSet, onSaveWithStatus]
  );

  // Status breakdown of the current selection — drives which save actions make sense
  const selectionStatus = useMemo(() => {
    let concluidas = 0;
    let cursando = 0;
    let marcadas = 0;
    for (const id of selectionSet) {
      const isConcluida = !!completedDisciplinaIds?.has(id);
      const isCursando = !!cursandoDisciplinaIds?.has(id);
      if (isConcluida) {
        concluidas++;
      }
      if (isCursando) {
        cursando++;
      }
      if (isConcluida || isCursando) {
        marcadas++;
      }
    }
    return { total: selectionSet.size, concluidas, cursando, marcadas };
  }, [selectionSet, completedDisciplinaIds, cursandoDisciplinaIds]);

  // Compute locked disciplines (prereqs not all completed or selected)
  // Propagates transitively: selecting A unlocks B (requires A), which unlocks C (requires B)
  const lockedCodes = useMemo(() => {
    if (!completedDisciplinaIds) {
      return new Set<string>();
    }
    // Seed with completed + selected disciplines
    const satisfiedCodes = new Set<string>();
    for (const d of disciplinas) {
      if (completedDisciplinaIds.has(d.disciplinaId) || selectionSet.has(d.disciplinaId)) {
        satisfiedCodes.add(d.codigo);
      }
    }
    // Propagate: any discipline whose prereqs are all satisfied also becomes satisfied
    let changed = true;
    while (changed) {
      changed = false;
      for (const d of disciplinas) {
        if (satisfiedCodes.has(d.codigo)) {
          continue;
        }
        if (d.preRequisitos.length === 0) {
          continue;
        }
        if (checkRequirement(disciplineRequirement(d), satisfiedCodes) === "met") {
          satisfiedCodes.add(d.codigo);
          changed = true;
        }
      }
    }
    // Now compute locked: not completed, has prereqs, and prereqs not all satisfied
    const locked = new Set<string>();
    for (const d of disciplinas) {
      if (completedDisciplinaIds.has(d.disciplinaId)) {
        continue;
      }
      if (d.preRequisitos.length === 0) {
        continue;
      }
      if (checkRequirement(disciplineRequirement(d), satisfiedCodes) === "unmet") {
        locked.add(d.codigo);
      }
    }
    return locked;
  }, [disciplinas, completedDisciplinaIds, selectionSet]);

  // Progress stats
  const progressStats = useMemo(() => {
    if (!completedDisciplinaIds) {
      return null;
    }
    const obrigatorias = visibleDisciplinas.filter(d => d.natureza === "OBRIGATORIA");
    const completedObrigatorias = obrigatorias.filter(d =>
      completedDisciplinaIds.has(d.disciplinaId)
    );
    const totalCompleted = visibleDisciplinas.filter(d =>
      completedDisciplinaIds.has(d.disciplinaId)
    ).length;
    const totalHorasCompleted = visibleDisciplinas
      .filter(d => completedDisciplinaIds.has(d.disciplinaId))
      .reduce((sum, d) => sum + (d.cargaHorariaTotal ?? 0), 0);
    const totalHoras = obrigatorias.reduce((sum, d) => sum + (d.cargaHorariaTotal ?? 0), 0);
    return {
      total: visibleDisciplinas.length,
      totalCompleted,
      obrigatorias: obrigatorias.length,
      completedObrigatorias: completedObrigatorias.length,
      percentObrigatorias:
        obrigatorias.length > 0
          ? Math.round((completedObrigatorias.length / obrigatorias.length) * 100)
          : 0,
      totalHorasCompleted,
      totalHoras,
    };
  }, [visibleDisciplinas, completedDisciplinaIds]);

  // Status colors visible in normal view + progress export mode
  const showStatus = exportMode === null || exportMode === "progress";

  const hasOptativas = disciplinas.some(d => d.natureza !== "OBRIGATORIA");

  // Determine dialog discipline status
  const dialogIsCompleted = selectedDisc
    ? !!completedDisciplinaIds?.has(selectedDisc.disciplinaId)
    : false;
  const dialogIsCursando = selectedDisc
    ? !!cursandoDisciplinaIds?.has(selectedDisc.disciplinaId)
    : false;

  // A status is hidden only when it would be a no-op for the current selection.
  // Concluída → cursando is not a no-op: it moves the discipline to the active semester.
  const statuses: SaveStatus[] = allowedSaveStatuses ?? ["concluida", "cursando", "none"];
  const hasSelection = selectionStatus.total > 0;
  const showConcluida =
    statuses.includes("concluida") &&
    (!hasSelection || selectionStatus.concluidas < selectionStatus.total);
  const showCursando =
    statuses.includes("cursando") &&
    (!hasSelection || selectionStatus.cursando < selectionStatus.total);
  const showDesmarcar = statuses.includes("none") && selectionStatus.marcadas > 0;

  const visibleStatuses = [
    showConcluida ? "concluida" : null,
    showCursando ? "cursando" : null,
    showDesmarcar ? "none" : null,
  ].filter((status): status is SaveStatus => status !== null);

  // A lone option is rendered as a direct button instead of a one-item dropdown
  const singleStatus = visibleStatuses.length === 1 ? visibleStatuses[0] : null;
  // Nothing left to do with this selection — e.g. only concluded disciplines picked
  // in a flow that doesn't allow unmarking (onboarding). Keep the button, inert.
  const noActionAvailable = hasSelection && visibleStatuses.length === 0;
  const directStatus = singleStatus ?? statuses[0] ?? "concluida";

  const usesMobileList = !browsable && mobileLayout === "list";

  const SaveActions = () => {
    if (singleStatus || noActionAvailable) {
      const DirectIcon = directStatus === "none" ? XCircle : Save;
      return (
        <Button
          size="sm"
          disabled={isSaving || !hasSelection || noActionAvailable}
          className="min-h-11 w-full gap-1.5 sm:w-auto md:min-h-9"
          onClick={() => singleStatus && void handleSaveAs(singleStatus)}
        >
          <DirectIcon aria-hidden="true" className="w-3.5 h-3.5" />
          {isSaving ? "Salvando…" : SAVE_STATUS_LABEL[directStatus]}
          {hasSelection && ` (${selectionStatus.total})`}
        </Button>
      );
    }
    return (
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            size="sm"
            disabled={isSaving || !hasSelection}
            className="min-h-11 w-full gap-1.5 sm:w-auto md:min-h-9"
          >
            <Save aria-hidden="true" className="w-3.5 h-3.5" />
            {isSaving ? "Salvando…" : "Salvar"}
            {hasSelection && ` (${selectionStatus.total})`}
            <ChevronDown className="w-3 h-3 ml-1" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {showConcluida && (
            <DropdownMenuItem onClick={() => void handleSaveAs("concluida")}>
              <Check className="w-3.5 h-3.5 mr-2 text-green-600" />
              Marcar como Concluídas
            </DropdownMenuItem>
          )}
          {showCursando && (
            <DropdownMenuItem onClick={() => void handleSaveAs("cursando")}>
              <BookOpen className="w-3.5 h-3.5 mr-2 text-purple-600" />
              Marcar como Cursando
              {activeSemestreNome ? ` (${activeSemestreNome})` : ""}
            </DropdownMenuItem>
          )}
          {showDesmarcar && (
            <DropdownMenuItem onClick={() => void handleSaveAs("none")}>
              <XCircle className="w-3.5 h-3.5 mr-2 text-muted-foreground" />
              Desmarcar
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    );
  };

  return (
    <TooltipProvider delayDuration={200}>
      <div>
        {/* Toolbar */}
        <div
          className={cn(
            "flex items-center justify-between mb-4 flex-wrap gap-4",
            usesMobileList && "hidden md:flex"
          )}
        >
          <div>
            <h2 className="text-lg font-semibold text-[#0e3a6c] dark:text-[#C8E6FA]">
              {cursoNome}
            </h2>
            <p className="text-sm text-muted-foreground">Currículo: {curriculoCodigo}</p>
          </div>
          <div className="flex items-center gap-6 flex-wrap">
            {isLoggedIn && (completedDisciplinaIds?.size || cursandoDisciplinaIds?.size) ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" size="sm" disabled={isExporting} className="gap-2">
                    <Download className="w-4 h-4" />
                    {isExporting ? "Exportando..." : "Exportar Imagem"}
                    <ChevronDown className="w-3 h-3" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onClick={() => void handleExportImage("progress")}>
                    <CheckCircle2 className="w-3.5 h-3.5 mr-2 text-green-600" />
                    Com meu progresso
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => void handleExportImage("blank")}>
                    <BookOpen className="w-3.5 h-3.5 mr-2 text-muted-foreground" />
                    Grade limpa
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            ) : (
              <Button
                variant="outline"
                size="sm"
                onClick={() => void handleExportImage("blank")}
                disabled={isExporting}
                className="gap-2"
              >
                <Download className="w-4 h-4" />
                {isExporting ? "Exportando..." : "Exportar Imagem"}
              </Button>
            )}
            {isLoggedIn && onSelectionModeChange && (
              <Button
                variant={selectionMode ? "default" : "outline"}
                size="sm"
                onClick={() => handleSelectionModeChange(!selectionMode)}
                className="gap-2"
              >
                {selectionMode ? (
                  <>
                    <X className="w-4 h-4" /> Sair do modo seleção
                  </>
                ) : (
                  <>
                    <ListChecks className="w-4 h-4" /> Selecionar cadeiras
                  </>
                )}
              </Button>
            )}
            {hasOptativas && (
              <div className="flex items-center gap-2">
                <Checkbox
                  id="show-optativas"
                  checked={showOptativas}
                  onCheckedChange={checked => setShowOptativas(checked === true)}
                />
                <Label htmlFor="show-optativas" className="text-sm cursor-pointer">
                  Mostrar optativas
                </Label>
              </div>
            )}
            {/* Legend */}
            <div className="flex items-center gap-3 text-xs flex-wrap">
              <span className="flex items-center gap-1.5">
                <span className="w-0.5 h-3 rounded-full bg-blue-400 dark:bg-blue-500" />
                Obrigatória
              </span>
              {showOptativas && (
                <>
                  <span className="flex items-center gap-1.5">
                    <span className="w-0.5 h-3 rounded-full bg-amber-400 dark:bg-amber-500" />
                    Optativa
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="w-0.5 h-3 rounded-full bg-teal-400 dark:bg-teal-500" />
                    Complementar
                  </span>
                </>
              )}
              {isLoggedIn && (
                <>
                  <span className="flex items-center gap-1.5">
                    <span className="w-0.5 h-3 rounded-full bg-green-500 dark:bg-green-400" />
                    Concluída
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="w-0.5 h-3 rounded-full bg-purple-500 dark:bg-purple-400" />
                    Cursando
                  </span>
                  <span className="flex items-center gap-1">
                    <Lock className="w-3 h-3 text-slate-400 dark:text-slate-500" />
                    Trancada
                  </span>
                </>
              )}
              {selectionMode && (
                <span className="flex items-center gap-1">
                  <CircleDot className="w-3 h-3 text-blue-600 dark:text-blue-400" />
                  Selecionada
                </span>
              )}
            </div>
          </div>
        </div>

        {browsable && (
          <div className="mb-5 space-y-3 rounded-xl border bg-card p-3 sm:p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div
                className="inline-flex rounded-lg bg-muted p-1"
                aria-label="Visualização da grade"
              >
                {(
                  [
                    ["map", "Mapa de dependências", Network],
                    ["periods", "Por período", LayoutGrid],
                  ] as const
                ).map(([value, label, Icon]) => (
                  <Button
                    key={value}
                    size="sm"
                    variant={view === value ? "default" : "ghost"}
                    aria-pressed={view === value}
                    className="gap-1.5 text-xs"
                    onClick={() => setView(value)}
                  >
                    <Icon size={14} />
                    {label}
                  </Button>
                ))}
              </div>
              <span role="status" className="text-xs text-muted-foreground">
                {displayedDisciplinas.length} de {visibleDisciplinas.length} disciplinas
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative min-w-0 flex-1 basis-48">
                <Search
                  size={15}
                  className="pointer-events-none absolute left-3 top-3 text-muted-foreground"
                />
                <Input
                  aria-label="Buscar disciplina na grade"
                  placeholder="Nome ou código da disciplina"
                  value={search}
                  onChange={event => setSearch(event.target.value)}
                  className="pl-9 pr-10"
                />
                {search && (
                  <button
                    type="button"
                    aria-label="Limpar busca na grade"
                    onClick={() => setSearch("")}
                    className="absolute right-1 top-1 rounded-md p-2 hover:bg-muted"
                  >
                    <X size={15} />
                  </button>
                )}
              </div>
              <select
                aria-label="Filtrar por período"
                value={periodFilter}
                onChange={event => setPeriodFilter(event.target.value)}
                className="h-10 max-w-full rounded-md border bg-background px-3 text-sm"
              >
                <option value="all">Todos os períodos</option>
                {periodOptions.map(period => (
                  <option key={period} value={period}>
                    {period === 0 ? "Sem período definido" : `${period}º período`}
                  </option>
                ))}
              </select>
              {view === "map" && (
                <Button
                  size="sm"
                  variant="outline"
                  aria-pressed={fitMap}
                  onClick={() => setFitMap(value => !value)}
                >
                  {fitMap ? "Tamanho original" : "Ajustar à largura"}
                </Button>
              )}
            </div>
            <p className="text-xs text-muted-foreground">
              {view === "periods"
                ? "Abra uma disciplina para ver pré-requisitos, equivalências e o que depende dela."
                : "Passe o mouse para destacar o caminho. No celular, toque para destacar e novamente para abrir. As disciplinas sem período definido aparecem na coluna 0."}
            </p>
          </div>
        )}

        {/* Progress bar + Selection action */}
        {selectionMode && progressStats && (
          <div className="mb-4 space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-white/10 dark:bg-slate-800/50">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                <span className="flex items-center gap-1.5">
                  <CheckCircle2
                    aria-hidden="true"
                    className="h-4 w-4 shrink-0 text-green-600 dark:text-green-400"
                  />
                  <span>
                    <strong>{progressStats.completedObrigatorias}</strong>/
                    {progressStats.obrigatorias} obrigatórias ({progressStats.percentObrigatorias}%)
                  </span>
                </span>
                <span className="text-muted-foreground">
                  {progressStats.totalHorasCompleted}h / {progressStats.totalHoras}h
                </span>
                {progressStats.totalCompleted > progressStats.completedObrigatorias && (
                  <span className="text-muted-foreground">
                    +{progressStats.totalCompleted - progressStats.completedObrigatorias}{" "}
                    optativa(s)
                  </span>
                )}
              </div>
              {onSaveWithStatus && (
                <div className="flex w-full flex-col gap-1.5 sm:w-auto sm:items-end">
                  <SaveActions />
                  {!hasSelection && (
                    <p className="text-xs text-muted-foreground sm:text-right">
                      Toque nas disciplinas abaixo para selecionar.
                    </p>
                  )}
                </div>
              )}
            </div>
            <Progress
              value={progressStats.percentObrigatorias}
              className="h-1.5 bg-slate-200 dark:bg-slate-700"
              indicatorClassName="bg-emerald-500 dark:bg-emerald-400"
            />
          </div>
        )}

        {usesMobileList && (
          <div className="space-y-5 md:hidden" data-testid="mobile-curriculum-list">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <h3 className="break-words text-base font-semibold text-[#0e3a6c] dark:text-[#C8E6FA]">
                  {cursoNome}
                </h3>
                <p className="text-sm text-muted-foreground">Currículo: {curriculoCodigo}</p>
              </div>
              {hasOptativas && (
                <button
                  type="button"
                  aria-pressed={showOptativas}
                  onClick={() => setShowOptativas(current => !current)}
                  className={cn(
                    "min-h-11 rounded-md border px-3 py-2 text-sm font-medium",
                    "touch-manipulation transition-colors hover:bg-accent",
                    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
                    "motion-reduce:transition-none",
                    showOptativas &&
                      "border-aquario-primary bg-aquario-primary/10 text-aquario-primary"
                  )}
                >
                  {showOptativas ? "Ocultar optativas" : "Mostrar optativas"}
                </button>
              )}
            </div>

            <p className="text-sm text-muted-foreground">
              Selecione as disciplinas na lista, organizadas por período.
            </p>

            {periods.map(([periodo, discs]) => {
              const canBulkSelect = selectionMode && getBulkObrigatoriaIds(discs).length > 0;
              const allObrigatoriasSelected = areAllObrigatoriasSelected(discs);
              // Visible text stays short; the accessible name adds the period and keeps
              // the visible text as prefix (WCAG 2.5.3).
              const bulkActionLabel = allObrigatoriasSelected
                ? "Desmarcar obrigatórias"
                : "Marcar obrigatórias";

              return (
                <section
                  key={periodo}
                  aria-labelledby={`mobile-periodo-${periodo}`}
                  className="space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3
                      id={`mobile-periodo-${periodo}`}
                      className="text-sm font-semibold text-muted-foreground"
                    >
                      {periodo}º Período
                    </h3>
                    {canBulkSelect && (
                      <button
                        type="button"
                        aria-pressed={allObrigatoriasSelected}
                        aria-label={`${bulkActionLabel} do ${periodo}º período`}
                        onClick={() => handleTogglePeriodoObrigatorias(discs)}
                        className={cn(
                          "min-h-11 shrink-0 rounded-md px-2 text-xs font-medium text-aquario-primary",
                          "touch-manipulation transition-colors hover:bg-accent",
                          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                          "motion-reduce:transition-none"
                        )}
                      >
                        {bulkActionLabel}
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {discs.map(disc => {
                      const isSelected = selectionSet.has(disc.disciplinaId);
                      const isCompleted = !!completedDisciplinaIds?.has(disc.disciplinaId);
                      const isCursando = !!cursandoDisciplinaIds?.has(disc.disciplinaId);

                      return (
                        <button
                          key={disc.id}
                          type="button"
                          aria-pressed={selectionMode ? isSelected : undefined}
                          onClick={() => {
                            if (selectionMode) {
                              handleToggleSelect(disc.disciplinaId);
                              return;
                            }
                            setSelectedDisc(disc);
                            setDialogOpen(true);
                          }}
                          className={cn(
                            "min-h-11 w-full rounded-md border bg-card px-3 py-2 text-left",
                            "touch-manipulation transition-[border-color,background-color,box-shadow,transform]",
                            "hover:border-aquario-primary/50 hover:bg-accent/50",
                            "active:scale-[0.98]",
                            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
                            "motion-reduce:transition-none motion-reduce:active:scale-100",
                            isCompleted &&
                              !isSelected &&
                              "border-emerald-500/35 bg-emerald-50/80 dark:border-emerald-400/30 dark:bg-emerald-950/30",
                            isCursando &&
                              !isSelected &&
                              !isCompleted &&
                              "border-purple-500/35 bg-purple-50/80 dark:border-purple-400/30 dark:bg-purple-950/30",
                            isSelected &&
                              "border-aquario-primary bg-aquario-primary/10 ring-2 ring-aquario-primary/30"
                          )}
                        >
                          <span className="flex min-w-0 items-start justify-between gap-3">
                            <span className="min-w-0">
                              <span className="block break-words text-sm font-medium">
                                {disc.nome}
                              </span>
                              <span className="block text-xs text-muted-foreground">
                                {disc.codigo}
                              </span>
                            </span>
                            {(isCompleted || isCursando || isSelected) && (
                              <span
                                className={cn(
                                  "shrink-0 text-xs font-medium",
                                  isSelected
                                    ? "text-aquario-primary"
                                    : isCompleted
                                      ? "text-emerald-700 dark:text-emerald-300"
                                      : "text-purple-700 dark:text-purple-300"
                                )}
                              >
                                {isSelected
                                  ? "Selecionada"
                                  : isCompleted
                                    ? "Concluída"
                                    : "Cursando"}
                              </span>
                            )}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </section>
              );
            })}
          </div>
        )}

        {browsable && !isExporting && displayedDisciplinas.length === 0 && (
          <div role="status" className="rounded-xl border border-dashed p-8 text-center">
            <p className="text-sm text-muted-foreground">
              Nenhuma disciplina encontrada com estes filtros.
            </p>
            <Button
              variant="ghost"
              size="sm"
              className="mt-2"
              onClick={() => {
                setSearch("");
                setPeriodFilter("all");
                setShowOptativas(true);
              }}
            >
              Limpar filtros
            </Button>
          </div>
        )}
        {browsable && view === "periods" && !isExporting && (
          <CurriculumPeriods
            periods={periods}
            completedIds={completedDisciplinaIds}
            cursandoIds={cursandoDisciplinaIds}
            selectionMode={!!selectionMode}
            selectedIds={selectionSet}
            onSelect={handleToggleSelect}
            onOpen={disc => {
              setSelectedDisc(disc);
              setDialogOpen(true);
            }}
            onTogglePeriod={handleTogglePeriodoObrigatorias}
            canTogglePeriod={discs => getBulkObrigatoriaIds(discs).length > 0}
            isPeriodSelected={areAllObrigatoriasSelected}
          />
        )}

        {/* Full-height map on the curriculum page; bounded graph in embedded flows. */}
        <div
          ref={scrollWrapperRef}
          className={cn(
            "relative overflow-auto rounded-lg border border-slate-200 dark:border-white/10",
            usesMobileList && "hidden md:block",
            browsable && view === "periods" && !isExporting && "hidden"
          )}
          style={{ maxHeight: browsable ? undefined : "70dvh" }}
          onScroll={measureNodes}
        >
          {isExporting && <div className="absolute inset-0 z-50 cursor-wait" />}
          <div
            ref={containerRef}
            className={`relative flex ${browsable && fitMap && !isExporting ? "gap-4" : "gap-8 min-w-max"} p-3 ${exportMode === "progress" && progressStats ? "pt-16" : isExporting ? "pt-12" : ""}`}
            style={
              browsable && fitMap && !isExporting
                ? { minWidth: Math.max(640, periods.length * 80) }
                : undefined
            }
            onClick={handleContainerClick}
          >
            {/* Export-only header: course name + stats + legend (visible only during capture) */}
            {isExporting && (
              <div className="absolute top-0 left-0 right-0 z-[2] px-3 pt-2 pb-3 min-w-max">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h2 className="text-sm font-semibold text-[#0e3a6c] dark:text-[#C8E6FA]">
                      {cursoNome}
                    </h2>
                    <p className="text-[10px] text-muted-foreground">
                      Currículo: {curriculoCodigo}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 text-[10px] flex-wrap">
                    {/* Natureza legend — always shown */}
                    <span className="flex items-center gap-1">
                      <span className="w-0.5 h-2.5 rounded-full bg-blue-400 dark:bg-blue-500" />
                      Obrigatória
                    </span>
                    {/* Uses showOptativas (not hasOptativas) because the exported image
                      only contains optativas when the toggle is active */}
                    {showOptativas && (
                      <>
                        <span className="flex items-center gap-1">
                          <span className="w-0.5 h-2.5 rounded-full bg-amber-400 dark:bg-amber-500" />
                          Optativa
                        </span>
                        <span className="flex items-center gap-1">
                          <span className="w-0.5 h-2.5 rounded-full bg-teal-400 dark:bg-teal-500" />
                          Complementar
                        </span>
                      </>
                    )}
                    {/* Status legend — progress mode */}
                    {exportMode === "progress" && (
                      <>
                        <span className="flex items-center gap-1">
                          <span className="w-0.5 h-2.5 rounded-full bg-green-500 dark:bg-green-400" />
                          Concluída
                        </span>
                        <span className="flex items-center gap-1">
                          <span className="w-0.5 h-2.5 rounded-full bg-purple-500 dark:bg-purple-400" />
                          Cursando
                        </span>
                      </>
                    )}
                  </div>
                </div>
                {/* Progress stats bar — only in progress mode */}
                {exportMode === "progress" && progressStats && (
                  <div className="mt-1.5 flex items-center gap-3 text-[10px]">
                    <span className="font-medium text-[#0e3a6c] dark:text-[#C8E6FA]">
                      {progressStats.completedObrigatorias}/{progressStats.obrigatorias}{" "}
                      obrigatórias ({progressStats.percentObrigatorias}%)
                    </span>
                    <span className="text-muted-foreground">
                      {progressStats.totalHorasCompleted}h / {progressStats.totalHoras}h
                    </span>
                    {progressStats.totalCompleted > progressStats.completedObrigatorias && (
                      <span className="text-muted-foreground">
                        +{progressStats.totalCompleted - progressStats.completedObrigatorias}{" "}
                        optativa(s)
                      </span>
                    )}
                    <div className="flex-1 h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 max-w-[200px]">
                      <div
                        className="h-full rounded-full bg-green-500 dark:bg-green-400"
                        style={{ width: `${progressStats.percentObrigatorias}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* SVG edge overlay */}
            <GraphEdges
              disciplines={displayedDisciplinas}
              nodeRefs={nodeRects}
              containerRect={containerRect}
              highlightedCodes={isExporting ? null : activeHighlightedCodes}
              hoveredCode={isExporting ? null : hoveredCode}
            />

            {/* Period columns */}
            {periods.map(([periodo, discs]) => {
              const foldUnassigned =
                browsable &&
                periodo === 0 &&
                !isExporting &&
                !search.trim() &&
                periodFilter === "all";
              const shownDiscs = foldUnassigned && !showAllUnassigned ? discs.slice(0, 6) : discs;
              const canBulkSelect =
                !isExporting && selectionMode && getBulkObrigatoriaIds(discs).length > 0;
              const allObrigatoriasSelected = areAllObrigatoriasSelected(discs);
              const bulkActionLabel = allObrigatoriasSelected
                ? "Desmarcar todas as obrigatórias"
                : "Marcar todas as obrigatórias";

              return (
                <div
                  key={periodo}
                  className={cn(
                    "relative z-[1] flex flex-col gap-4",
                    browsable && fitMap && !isExporting ? "min-w-0 flex-1" : "w-[105px] shrink-0"
                  )}
                >
                  {canBulkSelect ? (
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <button
                          type="button"
                          aria-pressed={allObrigatoriasSelected}
                          aria-label={`${bulkActionLabel} do ${periodo}º período`}
                          onClick={e => {
                            e.stopPropagation();
                            handleTogglePeriodoObrigatorias(discs);
                          }}
                          className={cn(
                            "w-full text-center text-xs font-semibold text-muted-foreground py-2 rounded-md",
                            "bg-slate-100 dark:bg-slate-800/50 cursor-pointer",
                            "transition-colors hover:bg-slate-200 dark:hover:bg-slate-700/60",
                            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                            "motion-reduce:transition-none"
                          )}
                        >
                          {browsable ? `${periodo}º Período` : `${periodo}° Período`}
                        </button>
                      </TooltipTrigger>
                      <TooltipPortal>
                        <TooltipContent side="top" className="text-xs">
                          {bulkActionLabel}
                        </TooltipContent>
                      </TooltipPortal>
                    </Tooltip>
                  ) : (
                    <div className="text-center text-xs font-semibold text-muted-foreground py-2 bg-slate-100 dark:bg-slate-800/50 rounded-md">
                      {browsable ? `${periodo}º Período` : `${periodo}° Período`}
                    </div>
                  )}
                  {shownDiscs.map(disc => (
                    <DisciplineNode
                      key={disc.id}
                      ref={el => setNodeRef(disc.codigo, el)}
                      discipline={disc}
                      isHighlighted={
                        !isExporting &&
                        activeHighlightedCodes !== null &&
                        activeHighlightedCodes.has(disc.codigo)
                      }
                      isFaded={
                        !isExporting &&
                        activeHighlightedCodes !== null &&
                        !activeHighlightedCodes.has(disc.codigo)
                      }
                      isClicked={!isExporting && clickedCode === disc.codigo}
                      isHovered={!isExporting && canHover && hoveredCode === disc.codigo}
                      isCompleted={showStatus && !!completedDisciplinaIds?.has(disc.disciplinaId)}
                      isCursando={showStatus && !!cursandoDisciplinaIds?.has(disc.disciplinaId)}
                      isLocked={showStatus && lockedCodes.has(disc.codigo)}
                      selectionMode={!isExporting && selectionMode}
                      isSelected={!isExporting && selectionSet.has(disc.disciplinaId)}
                      onClick={e => handleNodeClick(disc, e)}
                      onMouseEnter={() => {
                        if (canHover) {
                          setHoveredCode(disc.codigo);
                        }
                      }}
                      onMouseLeave={() => {
                        if (canHover) {
                          setHoveredCode(null);
                        }
                      }}
                      onToggleComplete={() => handleToggleSelect(disc.disciplinaId)}
                    />
                  ))}
                  {foldUnassigned && discs.length > 6 && (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-auto whitespace-normal px-1 py-2 text-xs"
                      onClick={event => {
                        event.stopPropagation();
                        setShowAllUnassigned(value => !value);
                      }}
                    >
                      {showAllUnassigned
                        ? "Mostrar menos"
                        : `Ver mais ${discs.length - 6} disciplinas`}
                    </Button>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Detail dialog */}
        <DisciplineDetailDialog
          discipline={selectedDisc}
          allDisciplines={disciplinas}
          open={dialogOpen}
          onOpenChange={setDialogOpen}
          isOwnCourse={isLoggedIn}
          isCompleted={dialogIsCompleted}
          isCursando={dialogIsCursando}
          importedDisciplinaIds={importedDisciplinaIds}
          isMarking={isSaving}
          activeSemestreNome={activeSemestreNome}
          onMarcar={onMarcarDisciplina}
        />
      </div>
    </TooltipProvider>
  );
}
