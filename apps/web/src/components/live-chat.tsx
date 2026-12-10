import { AppShell } from './shell/app-shell';
import { useArtifactCanvas } from './shell/artifact-canvas';
import type { ThreadSummary } from './shell/thread-sidebar';
import {
  ActionBarPrimitive,
  AssistantRuntimeProvider,
  BranchPickerPrimitive,
  ComposerPrimitive,
  MessagePrimitive,
  ThreadPrimitive,
  useAui,
  useAuiState,
} from '@assistant-ui/react';
import { ArtifactPart } from './parts/artifact-part';
import { useChatRuntime } from '@assistant-ui/react-ai-sdk';
import { DefaultChatTransport } from 'ai';
import { PencilIcon, SplitIcon, SquareIcon } from 'lucide-react';
import type { AgentUIMessage } from '@agent-chat/contract';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { RouteDecisionChip } from './RouteDecisionChip';
import { ApprovalPart } from './parts/approval-part';
import { CitationPart } from './parts/citation-part';
import { PlanPart } from './parts/plan-part';
import { RunResume } from './parts/run-resume';
import { StepPart } from './parts/step-part';
import { AGENT_URL, fetchThread, useThreads } from '@/lib/use-threads';
import { rememberRun, useRunResume } from '@/lib/use-run-resume';

/**
 * Real chat: assistant-ui runtime over the contract's `/chat` stream, inside
 * the Instrument Panel shell. Fixture-driven states live in StatePreview.
 * Threads come from the agent's CRUD routes; selecting one remounts the
 * runtime with that thread's persisted history.
 */
export function LiveChat() {
  const { threads, activeId, select, create, refresh } = useThreads();
  // The run param is only honoured when it belongs to the selected thread;
  // switching threads clears it below so a stale run never follows us.
  const resume = useRunResume(activeId);
  // Fresh visits start on an unsent local draft; reloads restore the selected
  // thread from the URL. Loading the list must not change the current thread
  // under a user who is already typing.
  const [draftId] = useState(() => `thr_web_${crypto.randomUUID()}`);
  const selectedId = activeId ?? draftId;

  const onSelectThread = useCallback(
    (id: string) => {
      if (id === 'new') {
        void create().then(() => refresh());
        return;
      }
      resume.clear();
      select(id);
    },
    [create, refresh, resume, select],
  );

  return (
    <LiveRuntime
      key={selectedId}
      threadId={selectedId}
      threads={threads}
      resume={resume}
      onSelectThread={onSelectThread}
    />
  );
}

type Resume = ReturnType<typeof useRunResume>;

/** One runtime instance per selected thread, seeded with its history. */
function LiveRuntime(props: {
  threadId: string;
  threads: ReturnType<typeof useThreads>['threads'];
  resume: Resume;
  onSelectThread: (id: string) => void;
}) {
  // Start empty on both server and client so hydration matches; once the
  // history request resolves, the keyed runtime remounts with saved messages.
  // useChatRuntime reads `messages` only at creation time.
  const [history, setHistory] = useState<AgentUIMessage[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setHistory([]);
    void fetchThread(props.threadId)
      .then(detail => {
        if (!cancelled) setHistory(detail.messages);
      })
      .catch(() => {
        if (!cancelled) {
          setHistory([]);
          setLoadError('History could not be loaded.');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [props.threadId]);

  return (
    <SeededRuntime
      key={`${props.threadId}:${history.length}`}
      {...props}
      history={history}
      loadError={loadError}
    />
  );
}

function SeededRuntime({
  threadId,
  threads,
  resume,
  onSelectThread,
  history,
  loadError,
}: {
  threadId: string;
  threads: ReturnType<typeof useThreads>['threads'];
  resume: Resume;
  onSelectThread: (id: string) => void;
  history: AgentUIMessage[];
  loadError: string | null;
}) {
  const transport = useMemo(() => {
    // Capture the server-allocated chat run id from /chat's response header.
    // It belongs to ThreadStore; GET /chat/:id/stream replays it after reload.
    const observedFetch: typeof fetch = async (input, init) => {
      const response = await fetch(input, init);
      const runId = response.headers.get('x-run-id');
      if (runId) rememberRun(runId, threadId);
      return response;
    };
    return new DefaultChatTransport({
      api: `${AGENT_URL}/chat`,
      credentials: 'include',
      fetch: observedFetch,
      // assistant-ui's runtime id is a local id (__LOCALID_*), not the agent
      // thread id. Always send the selected thread so /chat persists history
      // under the thread shown in the sidebar.
      prepareSendMessagesRequest: ({ messages }) => ({
        body: { id: threadId, messages, trigger: 'submit-message' },
      }),
    });
  }, [threadId]);

  const runtime = useChatRuntime({ transport, messages: history });

  return (
    <AssistantRuntimeProvider runtime={runtime}>
      <LiveShell
        threadId={threadId}
        threads={threads}
        resume={resume}
        loadError={loadError}
        onSelectThread={onSelectThread}
      />
    </AssistantRuntimeProvider>
  );
}

/** Inside the provider so runtime state/actions are available to the shell. */
function LiveShell({
  threadId,
  threads,
  resume,
  loadError,
  onSelectThread,
}: {
  threadId: string;
  threads: ReturnType<typeof useThreads>['threads'];
  resume: Resume;
  loadError: string | null;
  onSelectThread: (id: string) => void;
}) {
  const aui = useAui();
  const isRunning = useAuiState(s => s.thread.isRunning);
  const artifactCanvas = useArtifactCanvas(threadId);
  const active = threads.find(thread => thread.threadId === threadId);
  const thread: ThreadSummary = {
    id: threadId,
    title: active?.title ?? 'Agent session',
    updated: active?.updatedAt.slice(0, 10) ?? 'now',
    status: isRunning || resume.resumable ? 'running' : 'idle',
  };
  const state = useMemo(
    () => ({
      label: isRunning ? 'Running' : resume.resumable ? 'Resuming' : 'Ready',
      status: (isRunning || resume.resumable ? 'running' : 'idle') as
        'running' | 'idle',
      messages: [],
    }),
    [isRunning, resume.resumable],
  );

  const threadStatus = (id: string): 'running' | 'idle' =>
    id === threadId && (isRunning || resume.resumable) ? 'running' : 'idle';

  return (
    <AppShell
      thread={thread}
      threads={
        threads.length
          ? threads.map(item => ({
              id: item.threadId,
              title: item.title,
              updated: item.updatedAt.slice(0, 10),
              status: threadStatus(item.threadId),
            }))
          : [thread]
      }
      state={state}
      messages={[]}
      onSend={() => {}}
      onStop={() => aui.thread.cancelRun()}
      onSelectThread={onSelectThread}
      onBranch={() => {}}
      onEdit={() => {}}
      composer={<LiveComposer />}
      artifactCanvas={artifactCanvas}
    >
      {loadError ? (
        <p role='status' className='m-3 text-sm text-err'>
          {loadError}
        </p>
      ) : null}
      {resume.snapshot ? (
        <RunResume snapshot={resume.snapshot} live={resume.resumable} />
      ) : null}
      <ThreadPrimitive.Root className='h-full'>
        <ThreadPrimitive.Viewport className='h-full overflow-y-auto'>
          <ThreadPrimitive.Empty>
            <div className='p-8 text-center text-sm text-fg-muted'>
              Send a message to start the run.
            </div>
          </ThreadPrimitive.Empty>
          <ThreadPrimitive.Messages
            components={{
              UserMessage: LiveUser,
              AssistantMessage: LiveAssistant,
            }}
          />
        </ThreadPrimitive.Viewport>
      </ThreadPrimitive.Root>
      <p data-testid='thread-id' className='sr-only'>
        Thread: {threadId}
      </p>
    </AppShell>
  );
}

function LiveUser() {
  return (
    <MessagePrimitive.Root className='m-3 ml-auto max-w-[85%] rounded-lg border border-border bg-surface-2 p-3 text-sm'>
      <MessagePrimitive.Content />
      <div className='mt-2 flex justify-end gap-1'>
        <ActionBarPrimitive.Root>
          <ActionBarPrimitive.Edit
            aria-label='Edit message'
            className='rounded p-1 text-fg-muted hover:bg-accent hover:text-fg'
          >
            <PencilIcon className='size-3.5' aria-hidden />
          </ActionBarPrimitive.Edit>
        </ActionBarPrimitive.Root>
        <BranchPickerPrimitive.Root>
          <BranchPickerPrimitive.Next
            aria-label='Branch to next version'
            className='rounded p-1 text-fg-muted hover:bg-accent hover:text-fg'
          >
            <SplitIcon className='size-3.5' aria-hidden />
          </BranchPickerPrimitive.Next>
        </BranchPickerPrimitive.Root>
      </div>
    </MessagePrimitive.Root>
  );
}

function LiveAssistant() {
  return (
    <MessagePrimitive.Root className='m-3 rounded-lg border border-border bg-surface p-3 text-sm'>
      <MessagePrimitive.Parts
        components={{
          data: {
            by_name: {
              'approval-request': ApprovalPart,
              'route-decision': RouteDecisionChip,
              artifact: ArtifactPart,
              plan: PlanPart,
              step: StepPart,
              citation: CitationPart,
            },
          },
        }}
      />
    </MessagePrimitive.Root>
  );
}

function LiveComposer() {
  return (
    <div className='border-t border-border bg-bg p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]'>
      {/* Root renders the form assistant-ui uses for Enter-to-submit. */}
      <ComposerPrimitive.Root className='flex items-end gap-2'>
        <ComposerPrimitive.Input
          aria-label='Message'
          placeholder='Ask the agent…'
          rows={2}
          className='min-h-11 flex-1 resize-none rounded border border-border bg-surface p-2 text-sm'
        />
        <ComposerPrimitive.Cancel className='flex min-h-11 items-center gap-1.5 rounded border border-border px-3 text-sm hover:bg-surface-2'>
          <SquareIcon className='size-3.5 fill-current' aria-hidden /> Stop
        </ComposerPrimitive.Cancel>
        <ComposerPrimitive.Send className='min-h-11 rounded bg-signal px-3 text-sm font-medium text-signal-contrast disabled:opacity-40'>
          Send message
        </ComposerPrimitive.Send>
      </ComposerPrimitive.Root>
    </div>
  );
}
