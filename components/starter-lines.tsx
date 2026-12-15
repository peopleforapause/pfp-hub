import type { Starter } from '@/data/projects'

// Rule 67: what a template that new local teams get means for whoever edits it, at the top of
// its page, of its Manage and of its task form. Simon asked for these lines (`CLAUDE.md`, rule
// 5; 2026-12-15: make it very clear to whoever edits such a template that it changes every
// circle's project, and that a group's is its own). Only whoever manages the template sees them.

export function StarterLines({ starter }: { starter: Starter | null }) {
  if (!starter) return null
  const { circles, groups, followers } = starter
  const all =
    followers === 1 ? 'in the 1 circle that has it' : `in all ${followers} circles at once`
  return (
    <div
      className="mb-5 flex flex-col gap-2 border-l-4 border-ink pl-3 font-bold"
      data-testid="starter"
    >
      {circles ? (
        <p data-testid="starter-circles">
          Every local circle gets this project, and every circle’s copy follows this template: what
          you change here changes {followers > 0 ? all : 'in every circle’s copy at once'}.
        </p>
      ) : (
        followers > 0 && (
          <p data-testid="starter-circles">
            {followers === 1
              ? '1 circle’s project follows'
              : `${followers} circles’ projects follow`}{' '}
            this template: what you change here changes there at once.
          </p>
        )
      )}
      {groups && (
        <p data-testid="starter-groups">
          Every new local group gets its own copy of this project, which its lead can then change.
          What you change here reaches only groups made from now on.
        </p>
      )}
    </div>
  )
}
