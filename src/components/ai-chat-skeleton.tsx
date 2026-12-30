// src/components/ai-chat-skeleton.tsx

export function AiChatMessagesSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading chat messages"
      className="flex flex-col gap-5 shrink-0"
    >
      {/* Assistant bubble 1 */}
      <div className="flex flex-col items-start gap-1.5 max-w-[82%]">
        <div className="w-full rounded-2xl rounded-tl-md border border-[var(--border-surface)] bg-[var(--bg-supporting)] p-3.5 space-y-2 animate-pulse">
          <div className="h-3 w-48 max-w-full rounded-full bg-[var(--progress-track)]" />
          <div className="h-3 w-36 max-w-full rounded-full bg-[var(--progress-track)]/75" />
        </div>
        <div className="h-2.5 w-24 rounded-full bg-[var(--bg-supporting)] ml-1 animate-pulse" />
      </div>

      {/* User bubble 1 */}
      <div className="flex flex-col items-end gap-1.5 self-end max-w-[72%]">
        <div className="w-full rounded-2xl rounded-tr-md border border-[var(--border-surface)] bg-[var(--bg-supporting)]/80 p-3 space-y-2 animate-pulse">
          <div className="h-3 w-40 max-w-full rounded-full bg-[var(--progress-track)]" />
        </div>
        <div className="h-2.5 w-10 rounded-full bg-[var(--bg-supporting)] mr-1 animate-pulse" />
      </div>

      {/* Assistant bubble 2 */}
      <div className="flex flex-col items-start gap-1.5 max-w-[88%]">
        <div className="w-full rounded-2xl rounded-tl-md border border-[var(--border-surface)] bg-[var(--bg-supporting)] p-3.5 space-y-2 animate-pulse">
          <div className="h-3 w-56 max-w-full rounded-full bg-[var(--progress-track)]" />
          <div className="h-3 w-48 max-w-full rounded-full bg-[var(--progress-track)]/80" />
          <div className="h-3 w-32 max-w-full rounded-full bg-[var(--progress-track)]/65" />
        </div>
        <div className="h-2.5 w-32 rounded-full bg-[var(--bg-supporting)] ml-1 animate-pulse" />
      </div>

      {/* User bubble 2 */}
      <div className="flex flex-col items-end gap-1.5 self-end max-w-[60%]">
        <div className="w-full rounded-2xl rounded-tr-md border border-[var(--border-surface)] bg-[var(--bg-supporting)]/80 p-3 animate-pulse">
          <div className="h-3 w-28 max-w-full rounded-full bg-[var(--progress-track)]" />
        </div>
        <div className="h-2.5 w-10 rounded-full bg-[var(--bg-supporting)] mr-1 animate-pulse" />
      </div>
    </div>
  );
}
