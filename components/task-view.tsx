import Link from 'next/link'
import { Fragment } from 'react'
import {
  giveTaskBack,
  markDone,
  markTaskDone,
  takeTask,
  tickTaskStep,
  tickTaskStepOf,
  undoDone,
  undoTaskDone,
} from '@/app/projects/actions'
import type { Discussion } from '@/data/messages'
import type { Person } from '@/data/people'
import type { ProjectPage, ProjectTask } from '@/data/projects'
import { env } from '@/lib/env'
import { DID_THIS, dueLabel, EVERYONE, whoHasLabel } from '@/lib/format'
import type { Kept } from '@/lib/kept'
import { groupPath, profilePath, taskPath, taskFormPath } from '@/lib/links'
import { KeptTexts, Refused, TextArea } from './form'
import { HubFrame } from './hub-frame'
import { Icon } from './icon'
import { Markdown } from './markdown'
import { TaskDiscussion } from './messages/view'
import { SizeCheck } from './size-check'
import { tabOf, TaskFacts } from './project-view'
import { Crumb } from './crumb'
import { button, DoneLine, Empty, MetaItem, MetaList, PageHead, quietAction, textLink } from './ui'

// A task's page (the project ",create hub v2", Spec 14.1; P 15.2), for whoever may open its
// project: its title, whose it is, the day it is due, its how-to, and its steps (since 2026-11-28, the vault's project ",get protest project template
// live on the hub", Spec 17 and 18), which whoever has it ticks while the project runs, and so
// does whoever manages it (`TaskSteps`). Whose it is names each of its people (rule 36). A
// member of the project claims it while it has nobody, or any time where several people can
// claim it ("Claim this task", since 2026-12-04: the vault's item "let several people claim one
// hub task and replace Open with a Claim button"); whoever has it marks it done, for all its people,
// saying where its result is (the field above Mark done, filled in with what they wrote before,
// if anything), which then says so on that line, with Undo, and offers below it the next task:
// their own next one, else the first they may claim. Where the result is shows on a task that
// is done, to the project's members and to whoever manages it (Spec 11 there). Until it is
// done, "Give this task back" stands beside Mark done, where "Claim this task" stood: their
// place on it is free again, and its other people keep theirs (Spec 11.1 there). Nothing changes once the
// project has ended, and whoever left the project changes nothing of the tasks they had done
// there (rule 36); nobody is in a template, so its tasks' pages offer nobody any of it (rule
// 30), and say nothing of whose a task is, whether it is done, or of its steps' ticks (since
// 2026-11-28).
// Whoever manages it gets Edit, the task's form in Manage, while it runs. The address is the
// task's number among its project's tasks, from 1 (components/task-page.tsx). Where the result
// is, if it was not saved, comes back in its field, or, where the task can no longer be marked
// done, to copy (`kept`, lib/kept.ts); so does what was typed there when a step above it is
// ticked, or the task given back (since 2026-11-29). At its foot, for whoever opens its
// project's channel, its discussion (`discussion`; the vault's project ",implement messaging in
// the hub", Spec 8 and 31: components/messages/view.tsx, `TaskDiscussion`), whose thread the
// tab's count then leaves out, as the page shows it. Its way back leads to its project's page,
// or to the conversation it was opened from (`back`, lib/links.ts: "Messages").
// A task for everyone has the same page (since 2026-12-10, round 2 of the vault's item
// "consider revamping projects so it's not project level quest vs collab but task level", Spec
// 7 and 9): "Everyone" as whose it is, and nobody claims it; each member of the project marks it
// done for themselves alone, without a result, which then says "You did this", with Undo, and
// ticks its steps for themselves alone (rule 8). Whoever manages it ticks none of them.

/** The label of the field where whoever marks a task done says where its result is. */
const WHERE = 'Where is the result?'

/** A task's discussion, with what its page knows of it (components/messages/view.tsx). */
export type DiscussionOnPage = {
  talk: Discussion
  now: Date
  zone: string
  here: string
  earlier: (replyId: string) => string
  open: boolean
  edit: string | null
}

export function TaskView({
  person,
  project,
  task,
  kept,
  discussion = null,
  back = null,
  taken = false,
}: {
  person: Person
  project: ProjectPage
  task: ProjectTask
  kept?: Kept | null
  discussion?: DiscussionOnPage | null
  back?: string | null
  /** The person has just claimed it (`?taken=1`). */
  taken?: boolean
}) {
  const runs = !project.ended
  const { everyone } = task
  const isMember = project.membership === 'member'
  // Of a task for everyone each member, for themselves (rule 8); of one for people its people.
  const acts = runs && isMember && (everyone || task.mine)
  // Nobody ticks a template's steps (rule 30), whoever manages it neither; nor anybody else's
  // of a task for everyone.
  const ticks = acts || (runs && !everyone && project.canManage && !project.template)
  const others = project.tasks.filter((other) => other.id !== task.id)
  const next = others.find((other) => other.toDo) ?? others.find((other) => other.claims)
  const pathOf = (one: ProjectTask) => taskPath(project, project.tasks.indexOf(one) + 1)
  const taskId = <input type="hidden" name="task" value={task.id} />
  // Whoever has a task for people writes where its result is, in the form whose buttons are
  // Mark done and "Give this task back", and, above the field, its steps.
  const writes = acts && !task.done && !everyone
  const steps = task.steps.length > 0 && (
    <TaskSteps steps={task.steps} ticks={ticks} inForm={writes} marks={!project.template} />
  )

  let actions = null
  if (acts && task.done) {
    actions = (
      <DoneLine
        label={everyone ? DID_THIS : undefined}
        undo={
          <form action={everyone ? undoDone : undoTaskDone}>
            {taskId}
            <button className={`${quietAction} min-h-11 px-1.5`} data-testid="undo">
              Undo
            </button>
          </form>
        }
        next={
          next && (
            <Link href={pathOf(next)} className={button.primary} data-testid="next-task">
              Next: {next.title} <Icon name="right" />
            </Link>
          )
        }
      />
    )
  } else if (acts && everyone) {
    actions = (
      <form action={markDone} data-testid="mark-form">
        {taskId}
        <button className={button.primary} data-testid="mark-done">
          <Icon name="check" /> Mark done
        </button>
      </form>
    )
  } else if (acts) {
    // The buttons of the form around the result's field, below; giving it back needs no result.
    actions = (
      <div className="flex flex-wrap items-center gap-3">
        <button className={button.primary} data-testid="mark-done">
          <Icon name="check" /> Mark done
        </button>
        <button
          formAction={giveTaskBack}
          formNoValidate
          className={button.secondary}
          data-testid="give-back"
        >
          Give this task back
        </button>
      </div>
    )
  } else if (task.claims) {
    actions = (
      <form action={takeTask}>
        {taskId}
        <button className={button.primary} data-testid="claim-task">
          Claim this task
        </button>
      </form>
    )
  }

  const bar = actions && (
    <div className="mt-8 border-t border-line pt-6" data-testid="task-actions">
      {actions}
    </div>
  )

  return (
    <HubFrame
      person={person}
      tab={tabOf(project)}
      reading={discussion?.talk.thread?.first.id ?? null}
    >
      <Crumb
        href={back ?? groupPath(project)}
        aside={
          // Not of a project that follows a template, whose tasks are the template's (rule 67).
          project.canManage &&
          runs &&
          !project.follows && (
            <Link href={taskFormPath(project, task.id)} className={button.tool} data-testid="edit">
              Edit
            </Link>
          )
        }
      >
        {back ? 'Messages' : project.name}
      </Crumb>
      <PageHead title={task.title}>
        <MetaList>
          <MetaItem>
            Task {project.tasks.indexOf(task) + 1} of {project.tasks.length}
          </MetaItem>
          {everyone && (
            <MetaItem icon="users">
              <span data-testid="task-people">{EVERYONE}</span>
            </MetaItem>
          )}
          {!project.template && (
            <>
              {!everyone && (
                <MetaItem icon="user">
                  <span data-testid="task-people">
                    {task.people.length === 0
                      ? whoHasLabel([])
                      : task.people.map((one, index) => (
                          <Fragment key={one.id}>
                            {index > 0 && ', '}
                            <Link href={profilePath(one.id)} className={textLink}>
                              {whoHasLabel([one])}
                            </Link>
                          </Fragment>
                        ))}
                  </span>
                </MetaItem>
              )}
              {task.several && !task.done && (
                // As its facts in a list say it (lib/format.ts, `taskFactsLabel`).
                <MetaItem icon="users">
                  <span data-testid="several">Several people can claim it</span>
                </MetaItem>
              )}
              {task.due && (
                <MetaItem icon="calendar">
                  <span data-testid="due">{dueLabel(task.due, task.dueToday)}</span>
                </MetaItem>
              )}
              {task.done && !acts && (
                <MetaItem icon="check">{everyone ? DID_THIS : 'Done'}</MetaItem>
              )}
            </>
          )}
        </MetaList>
      </PageHead>
      {taken && writes && (
        // An exception to CLAUDE.md, rule 5, that Matilda asked for (the vault's item `prompt
        // volunteers to book diary time when they claim a hub task`): whoever has just taken a
        // task reads it once, on the page that taking it leads to, so that it gets done. The
        // address is the task's own, without `?taken=1`, which would bring this back from the
        // calendar.
        <p role="status" className="mb-7 border-l-4 border-blue pl-3" data-testid="book-time">
          This task is yours. Book time for it in your calendar now, and leave some buffer. So that
          your future self knows exactly what to do, write your first step in the event and paste in
          this page’s address:
          <span className="mt-1 block font-bold break-all" data-testid="book-time-address">
            {env.BETTER_AUTH_URL}
            {pathOf(task)}
          </span>
        </p>
      )}
      {task.body && (
        <div data-testid="how-to">
          <Markdown>{task.body}</Markdown>
        </div>
      )}
      {writes ? (
        // The steps are buttons of the result's form, so that ticking one keeps what was typed
        // there (since 2026-11-29).
        <form action={markTaskDone}>
          {taskId}
          {steps}
          <div className="mt-9">
            <Refused kept={kept} className="mb-5" />
            <SizeCheck className="mb-5" />
            <TextArea
              name="result"
              label={WHERE}
              defaultValue={task.result ?? ''}
              kept={kept}
              rows={2}
              required
              markdown
              testId="result"
            />
          </div>
          {bar}
        </form>
      ) : (
        <>
          {steps}
          {task.done && task.result && !project.template && <TaskResult result={task.result} />}
          {kept && (
            <div className="mt-9">
              <KeptTexts kept={kept} fields={{ result: WHERE }} />
            </div>
          )}
          {bar}
        </>
      )}
      {discussion && (
        <TaskDiscussion
          discussion={discussion.talk}
          task={task}
          person={person}
          now={discussion.now}
          zone={discussion.zone}
          here={discussion.here}
          earlier={discussion.earlier}
          open={discussion.open}
          edit={discussion.edit}
        />
      )}
    </HubFrame>
  )
}

/**
 * Where a task's result is, on a task that is done, to whoever reads results (rule 31). Ink,
 * as what is done is (app/globals.css).
 */
export function TaskResult({ result }: { result: string }) {
  return (
    <div className="mt-9 border-l-4 border-line-strong pl-4" data-testid="task-result">
      <p className="text-[17px] font-bold">Result</p>
      <div className="mt-1.5">
        <Markdown>{result}</Markdown>
      </div>
    </div>
  )
}

/**
 * A task's steps, short lines with no pages of their own, each with its mark (the vault's
 * project ",get protest project template live on the hub", Spec 17), but a template's, which
 * nobody ticks (`marks`: since 2026-11-28). Where the person ticks them (`ticks`), each is a
 * button, which ticks it or unticks it and leads back here, to the steps (`id`; none where
 * several tasks stand on one page): of a form of its own, or, above the field of the task's
 * result (`inForm`), of that field's form, which sends what was typed there along to come back
 * with the page (since 2026-11-29). Ticking them marks nothing done.
 */
export function TaskSteps({
  steps,
  ticks,
  inForm = false,
  marks = true,
  id = 'steps',
}: {
  steps: ProjectTask['steps']
  ticks: boolean
  inForm?: boolean
  marks?: boolean
  id?: string
}) {
  return (
    <section id={id || undefined} className="mt-9 scroll-mt-24" data-testid="task-steps">
      <p className="text-[17px] font-bold">Steps</p>
      <ul className="mt-2 panel overflow-hidden">
        {steps.map((step) => {
          const done = marks && step.done
          const tick = {
            'aria-pressed': step.done,
            className:
              'flex w-full cursor-pointer items-start gap-3 px-4 py-3 text-left hover:bg-paper-2',
            'data-testid': 'tick',
          }
          const line = (
            <>
              {marks && (
                <span
                  className={`grid size-6 flex-none place-items-center rounded-full border-2 bg-paper ${done ? 'border-ink text-ink' : 'border-line-strong'}`}
                >
                  {done && <Icon name="check" />}
                </span>
              )}
              <span className={done ? 'text-muted' : undefined}>{step.title}</span>
            </>
          )
          return (
            <li
              key={step.id}
              className="border-line not-first:border-t"
              data-testid={done ? 'task-step-done' : 'task-step'}
            >
              {ticks && inForm ? (
                // Bound: React takes a button's own name for the action it names. The result
                // may be empty for it.
                <button
                  formAction={tickTaskStepOf.bind(null, step.id, !step.done)}
                  formNoValidate
                  {...tick}
                >
                  {line}
                </button>
              ) : ticks ? (
                <form action={tickTaskStep}>
                  <input type="hidden" name="step" value={step.id} />
                  {!step.done && <input type="hidden" name="done" value="on" />}
                  <button {...tick}>{line}</button>
                </form>
              ) : (
                <div className="flex items-start gap-3 px-4 py-3">{line}</div>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}

/**
 * A project's tasks all in full, one below the other, to read (the vault's project ",get
 * protest project template live on the hub", Spec 19; since 2026-11-28), for whoever may open
 * the project, a template's too (`allTasksPath`): each task's title, which opens its page, whose
 * it is ("Everyone" of a task for everyone, and whether the reader did it), whether it is done
 * or else the day it is due, its how-to, its steps, ticked or not, and where its result is, to
 * whoever reads results (rule 31); of a template's, as on their pages, none of whose they are,
 * done or ticked. Nothing is done here: a task is claimed, ticked and marked done on its own
 * page. The project's page leads here from below its tasks.
 */
export function AllTasksView({ person, project }: { person: Person; project: ProjectPage }) {
  const { tasks, template } = project

  return (
    <HubFrame person={person} tab={tabOf(project)}>
      <Crumb href={groupPath(project)}>{project.name}</Crumb>
      <PageHead title="All tasks" />
      {tasks.length === 0 && <Empty testId="no-tasks">No tasks yet.</Empty>}
      <div data-testid="all-tasks">
        {tasks.map((task, index) => (
          <section
            key={task.id}
            className="border-line not-first:mt-10 not-first:border-t not-first:pt-8"
            data-testid="all-tasks-task"
          >
            <h2 className="text-2xl leading-[1.2] font-extrabold tracking-[-0.02em]">
              <Link href={taskPath(project, index + 1)} className="hover:underline">
                {index + 1}. {task.title}
              </Link>
            </h2>
            {(!template || task.everyone) && (
              <div className="mt-1.5">
                <TaskFacts task={task} />
              </div>
            )}
            {task.body && (
              <div className="mt-4">
                <Markdown>{task.body}</Markdown>
              </div>
            )}
            {task.steps.length > 0 && (
              <TaskSteps steps={task.steps} ticks={false} marks={!template} id="" />
            )}
            {task.done && task.result && !template && <TaskResult result={task.result} />}
          </section>
        ))}
      </div>
    </HubFrame>
  )
}
