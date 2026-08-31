"use client";

/**
 * Workspace state.
 *
 * Holds the whole local-first workspace in memory for instant rendering and
 * writes through to the repository on every mutation. The UI never touches
 * storage directly, so moving persistence to a server later changes only the
 * repository implementation.
 */

import {
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { ApiError, requestAnalysis } from "@/lib/api/client";
import {
  completeCommitment as completeRule,
  dismissCommitment as dismissRule,
  reopenCommitment as reopenRule,
  snoozeCommitment as snoozeRule,
} from "@/lib/domain/commitments";
import type { Workspace } from "@/lib/domain/queries";
import {
  applyAnalysis,
  applyAnalysisFailure,
  commitmentsFromAnalysis,
  createSource,
  markAnalyzing,
  type CreateSourceInput,
} from "@/lib/domain/sources";
import type {
  ChatMessage,
  Commitment,
  Source,
  Workflow,
} from "@/lib/domain/types";
import {
  getRepository,
  PersistenceError,
  type Preferences,
  type StorageMode,
  type WorkspaceRepository,
} from "@/lib/storage";
import { DEFAULT_PREFERENCES } from "@/lib/storage/repository";
import { BUILT_IN_WORKFLOWS } from "@/lib/domain/workflows";
import { buildDemoWorkspace } from "@/lib/domain/demo";
import {
  WorkspaceContext,
  type WorkspaceContextValue,
} from "./workspace-context";

type LoadStatus = "loading" | "ready" | "error";

export type { WorkspaceContextValue };

export function useWorkspace(): WorkspaceContextValue {
  const value = useContext(WorkspaceContext);
  if (!value) {
    throw new Error("useWorkspace must be used inside <WorkspaceProvider>");
  }
  return value;
}

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<LoadStatus>("loading");
  const [sources, setSources] = useState<Source[]>([]);
  const [commitments, setCommitments] = useState<Commitment[]>([]);
  const [workflows, setWorkflows] = useState<Workflow[]>([]);
  const [messages, setMessagesState] = useState<ChatMessage[]>([]);
  const [preferences, setPreferencesState] = useState<Preferences>(DEFAULT_PREFERENCES);
  const [persistenceError, setPersistenceError] = useState<string | null>(null);
  const [analyzingIds, setAnalyzingIds] = useState<ReadonlySet<string>>(new Set());

  // Resolved on the client only: IndexedDB does not exist during SSR.
  const repositoryRef = useRef<WorkspaceRepository | null>(null);
  const [storageMode, setStorageMode] = useState<StorageMode>("indexeddb");
  const [durable, setDurable] = useState(true);

  /*
   * Records are mirrored into refs so that a mutation can read the current
   * collection synchronously.
   *
   * Without this, an action that adds a record and then immediately operates
   * on it — the Inbox creating a Source and analyzing it in one handler —
   * reads a closure captured before the state update and finds nothing.
   * Reading state inside a setState updater does not solve it either, because
   * the updater is not guaranteed to have run when execution continues.
   *
   * Every write goes through these helpers so the ref and the state can
   * never disagree.
   */
  const sourcesRef = useRef<Source[]>([]);
  const commitmentsRef = useRef<Commitment[]>([]);

  const updateSources = useCallback(
    (updater: (previous: Source[]) => Source[]) => {
      const next = updater(sourcesRef.current);
      sourcesRef.current = next;
      setSources(next);
    },
    [],
  );

  const updateCommitments = useCallback(
    (updater: (previous: Commitment[]) => Commitment[]) => {
      const next = updater(commitmentsRef.current);
      commitmentsRef.current = next;
      setCommitments(next);
    },
    [],
  );

  /** Runs a write, converting a persistence failure into a visible warning. */
  const persist = useCallback(
    async (operation: (repository: WorkspaceRepository) => Promise<void>) => {
      const repository = repositoryRef.current;
      if (!repository) return;
      try {
        await operation(repository);
      } catch (error) {
        setPersistenceError(
          error instanceof PersistenceError
            ? `${error.message}. Your change is visible here but was not saved, so it may be lost when you reload.`
            : "Morrow could not save that change. It may be lost when you reload.",
        );
      }
    },
    [],
  );

  useEffect(() => {
    let cancelled = false;

    (async () => {
      const selection = getRepository();
      repositoryRef.current = selection.repository;
      setStorageMode(selection.mode);
      setDurable(selection.durable);

      try {
        const [snapshot, prefs] = await Promise.all([
          selection.repository.load(),
          selection.repository.getPreferences(),
        ]);
        if (cancelled) return;

        updateSources(() => snapshot.sources);
        updateCommitments(() => snapshot.commitments);
        setWorkflows(snapshot.workflows);
        setMessagesState(snapshot.messages);
        setPreferencesState(prefs);
        setStatus("ready");
      } catch {
        if (cancelled) return;
        // A failed load still leaves a usable (empty) app rather than a
        // blank screen; the banner explains the situation.
        setPersistenceError(
          "Morrow could not open your saved workspace. You can keep working, but changes may not be saved.",
        );
        setStatus("ready");
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [updateCommitments, updateSources]);

  const workspace = useMemo<Workspace>(
    () => ({ sources, commitments }),
    [sources, commitments],
  );

  /* ---------------------------------------------------------------------
     Sources
     --------------------------------------------------------------------- */

  const addSource = useCallback(
    async (input: Omit<CreateSourceInput, "now">) => {
      const source = createSource(input);
      updateSources((prev) => [source, ...prev]);
      await persist((repository) => repository.saveSource(source));
      return source;
    },
    [persist, updateSources],
  );

  const analyzeSource = useCallback(
    async (sourceId: string) => {
      // Read through the ref so a source added moments ago in the same
      // handler is visible here.
      const target = sourcesRef.current.find((s) => s.id === sourceId);
      if (!target) return;

      updateSources((prev) =>
        prev.map((s) => (s.id === sourceId ? markAnalyzing(s) : s)),
      );
      setAnalyzingIds((prev) => new Set(prev).add(sourceId));

      try {
        const response = await requestAnalysis({
          title: target.title,
          content: target.content,
        });

        const now = new Date();
        const analyzed = applyAnalysis(
          target,
          response.result,
          { model: response.model, promptVersion: response.promptVersion },
          now,
        );
        const extracted = commitmentsFromAnalysis(response.result, sourceId, now);

        updateSources((prev) => prev.map((s) => (s.id === sourceId ? analyzed : s)));
        // Re-analysis replaces the previous extraction rather than duplicating it.
        updateCommitments((prev) => [
          ...prev.filter((c) => c.sourceId !== sourceId),
          ...extracted,
        ]);

        await persist(async (repository) => {
          await repository.deleteCommitmentsForSource(sourceId);
          await repository.saveSource(analyzed);
          await repository.saveCommitments(extracted);
        });
      } catch (error) {
        const failure =
          error instanceof ApiError
            ? error.toAnalysisError()
            : {
                code: "unknown" as const,
                message: "Analysis failed unexpectedly. Your source was kept.",
              };
        const failed = applyAnalysisFailure(target, failure);
        updateSources((prev) => prev.map((s) => (s.id === sourceId ? failed : s)));
        await persist((repository) => repository.saveSource(failed));
      } finally {
        setAnalyzingIds((prev) => {
          const next = new Set(prev);
          next.delete(sourceId);
          return next;
        });
      }
    },
    [persist, updateCommitments, updateSources],
  );

  const deleteSource = useCallback(
    async (sourceId: string) => {
      updateSources((prev) => prev.filter((s) => s.id !== sourceId));
      // Commitments are meaningless without their source, so they go too.
      updateCommitments((prev) => prev.filter((c) => c.sourceId !== sourceId));
      await persist(async (repository) => {
        await repository.deleteCommitmentsForSource(sourceId);
        await repository.deleteSource(sourceId);
      });
    },
    [persist, updateCommitments, updateSources],
  );

  /* ---------------------------------------------------------------------
     Commitments
     --------------------------------------------------------------------- */

  /**
   * Applies a domain transition to one commitment and persists the result.
   *
   * The next record is computed before updating rather than inside the
   * updater, so the value passed to the repository is always the one that
   * was actually applied.
   */
  const transition = useCallback(
    async (id: string, rule: (c: Commitment, now: Date) => Commitment) => {
      const current = commitmentsRef.current.find((c) => c.id === id);
      if (!current) return;

      const updated = rule(current, new Date());
      updateCommitments((prev) => prev.map((c) => (c.id === id ? updated : c)));
      await persist((repository) => repository.saveCommitment(updated));
    },
    [persist, updateCommitments],
  );

  const completeCommitment = useCallback(
    (id: string) => transition(id, completeRule),
    [transition],
  );
  const reopenCommitment = useCallback(
    (id: string) => transition(id, reopenRule),
    [transition],
  );
  const dismissCommitment = useCallback(
    (id: string) => transition(id, dismissRule),
    [transition],
  );
  const snoozeCommitment = useCallback(
    (id: string, days: number) =>
      transition(id, (c, now) => snoozeRule(c, days, now)),
    [transition],
  );

  /* ---------------------------------------------------------------------
     Chat
     --------------------------------------------------------------------- */

  const setMessages = useCallback(
    (updater: (previous: ChatMessage[]) => ChatMessage[]) => {
      setMessagesState(updater);
    },
    [],
  );

  const persistMessages = useCallback(
    async (toSave: ChatMessage[]) => {
      await persist((repository) => repository.saveMessages(toSave));
    },
    [persist],
  );

  const clearMessages = useCallback(async () => {
    setMessagesState([]);
    await persist((repository) => repository.clearMessages());
  }, [persist]);

  /* ---------------------------------------------------------------------
     Workflows
     --------------------------------------------------------------------- */

  /**
   * Importing a workflow creates a real source whose content is the checklist,
   * then commitments for each step. It goes through the same pipeline as any
   * other source so provenance still works — there is no special-case state.
   */
  const importWorkflow = useCallback(
    async (workflow: Workflow) => {
      const now = new Date();
      const content = [
        workflow.title,
        "",
        workflow.description,
        "",
        ...workflow.steps.map((s) => `- ${s.title}${s.note ? ` — ${s.note}` : ""}`),
      ].join("\n");

      const source = createSource({
        content,
        title: workflow.title,
        kind: "text",
        now,
      });

      // A workflow is a known structure, so its steps become commitments
      // directly. No model call, and confidence is 1 because nothing was
      // inferred — the user chose these steps explicitly.
      const timestamp = now.toISOString();
      const steps: Commitment[] = workflow.steps.map((step, index) => ({
        id: `${source.id}_step${index}`,
        sourceId: source.id,
        title: step.title,
        description: step.note,
        type: "task",
        priority: "medium",
        confidence: 1,
        evidence: [{ text: step.title, sourceReference: workflow.title }],
        status: "open",
        createdAt: timestamp,
        updatedAt: timestamp,
      }));

      const analyzed: Source = {
        ...source,
        analysis: {
          status: "analyzed",
          summary: `Imported from the "${workflow.title}" community workflow. ${workflow.steps.length} steps were added as actions.`,
          attentionItems: [],
          questions: [],
          analyzedAt: timestamp,
        },
      };

      updateSources((prev) => [analyzed, ...prev]);
      updateCommitments((prev) => [...prev, ...steps]);
      await persist(async (repository) => {
        await repository.saveSource(analyzed);
        await repository.saveCommitments(steps);
      });

      return analyzed;
    },
    [persist, updateCommitments, updateSources],
  );

  const publishWorkflow = useCallback(
    async (workflow: Workflow) => {
      setWorkflows((prev) => [workflow, ...prev]);
      await persist((repository) => repository.saveWorkflow(workflow));
    },
    [persist],
  );

  const deleteWorkflow = useCallback(
    async (id: string) => {
      setWorkflows((prev) => prev.filter((w) => w.id !== id));
      await persist((repository) => repository.deleteWorkflow(id));
    },
    [persist],
  );

  /* ---------------------------------------------------------------------
     Demo data and reset
     --------------------------------------------------------------------- */

  const setPreferences = useCallback(
    async (next: Partial<Preferences>) => {
      const merged = { ...preferences, ...next };
      setPreferencesState(merged);
      await persist((repository) => repository.savePreferences(merged));
    },
    [persist, preferences],
  );

  const loadDemoWorkspace = useCallback(async () => {
    const demo = buildDemoWorkspace(new Date());

    updateSources((prev) => [...demo.sources, ...prev]);
    updateCommitments((prev) => [...prev, ...demo.commitments]);

    const merged = { ...preferences, demoLoaded: true, onboarded: true };
    setPreferencesState(merged);

    await persist(async (repository) => {
      for (const source of demo.sources) await repository.saveSource(source);
      await repository.saveCommitments(demo.commitments);
      await repository.savePreferences(merged);
    });
  }, [persist, preferences, updateCommitments, updateSources]);

  const resetWorkspace = useCallback(async () => {
    updateSources(() => []);
    updateCommitments(() => []);
    setWorkflows([]);
    setMessagesState([]);
    setPreferencesState(DEFAULT_PREFERENCES);
    await persist((repository) => repository.clearAll());
  }, [persist, updateCommitments, updateSources]);

  const dismissPersistenceError = useCallback(
    () => setPersistenceError(null),
    [],
  );

  // Built-in templates are presented alongside anything the user published.
  const allWorkflows = useMemo(
    () => [...workflows, ...BUILT_IN_WORKFLOWS],
    [workflows],
  );

  const value = useMemo<WorkspaceContextValue>(
    () => ({
      status,
      workspace,
      workflows: allWorkflows,
      messages,
      preferences,
      storageMode,
      durable,
      persistenceError,
      dismissPersistenceError,
      addSource,
      analyzeSource,
      deleteSource,
      analyzingIds,
      completeCommitment,
      reopenCommitment,
      snoozeCommitment,
      dismissCommitment,
      setMessages,
      persistMessages,
      clearMessages,
      importWorkflow,
      publishWorkflow,
      deleteWorkflow,
      loadDemoWorkspace,
      resetWorkspace,
      setPreferences,
    }),
    [
      status,
      workspace,
      allWorkflows,
      messages,
      preferences,
      storageMode,
      durable,
      persistenceError,
      dismissPersistenceError,
      addSource,
      analyzeSource,
      deleteSource,
      analyzingIds,
      completeCommitment,
      reopenCommitment,
      snoozeCommitment,
      dismissCommitment,
      setMessages,
      persistMessages,
      clearMessages,
      importWorkflow,
      publishWorkflow,
      deleteWorkflow,
      loadDemoWorkspace,
      resetWorkspace,
      setPreferences,
    ],
  );

  return (
    <WorkspaceContext.Provider value={value}>
      {children}
    </WorkspaceContext.Provider>
  );
}

export { WorkspaceContext };
