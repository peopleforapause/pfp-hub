import Link from 'next/link'
import { notFound } from 'next/navigation'
import {
  CheckBox,
  Choice,
  FormActions,
  FormCard,
  Marks,
  NOT_BLANK,
  NotSaved,
  TextArea,
  TextField,
} from '@/components/form'
import { HubFrame } from '@/components/hub-frame'
import { Crumb } from '@/components/crumb'
import { StarterLines } from '@/components/starter-lines'
import { button, MarkdownLink, PageHead, quietAction } from '@/components/ui'
import { getManaged, type ManagedGroup } from '@/data/manage'
import { listMembers } from '@/data/memberships'
import { starterOf } from '@/data/projects'
import { keptFor } from '@/lib/kept'
import { isProject } from '@/lib/kinds'
import { groupPath, managePath } from '@/lib/links'
import { holdersOf, WHO } from '@/lib/manage'
import { requireInHub } from '@/lib/session'
import { deleteTask, saveTask } from '../actions'

// A project's task's form in Manage (the project ",create hub v2", Spec 14.1; rule 45), while
// the project runs: its title, and who does it (since 2026-12-10, in place of the box "Several
// people can claim it" and of a quest's step's form of its own: the vault's item "consider
// revamping projects so it's not project level quest vs collab but task level", Spec 2), one
// choice of three; its due date; its how-to, which its page shows; and its steps, one to a
// line, which whoever does it ticks on its page (the vault's project ",get protest project
// template live on the hub", Spec 17), each member for themselves on a task for everyone. A
// task for one or several people has besides, while who does it is not "Everyone" (CSS alone:
// `group/who`), whose it is ("Claimed by", a box for each of the project's members; since
// 2026-12-04, the vault's item "let several people claim one hub task and replace Open with a
// Claim button"), whether it is done, and where its result is, which whoever marked it done
// wrote and ticking Done here needs none of (Spec 11 and 18 there). Every task has that one
// form since round 2 of the item first named (Spec 7 and 8), when a task for everyone lost the
// minutes it took, its button, its question to report back on and being an event. A task of
// Get started, which admins alone manage, is for everyone: its form has no choice of who does
// it.
// A template's task is nobody's and not done, and its copies get no due date: its form has none
// of that (since 2026-11-28), and saving it makes it not done, as one of a project that was
// made a template may not be (nobody has one of its tasks: rule 47). With `?id=` the task of
// that id, to change or to remove; without, a new one, which goes to the end of the list and is
// not done. With `?from=page` it was opened by "Add a task" on the project's page, and leads
// back there. A form that was not saved comes back as it was sent (`?kept=`, lib/kept.ts),
// saying why; where it can no longer be shown (the project has ended, the task is gone), what
// was typed stands to copy (`NotSaved`).
const TEXTS = {
  title: 'Title',
  result: 'Result',
  body: 'How-to',
  steps: 'Steps',
}

// The note above "Steps": how its lines are read, and what ticking one does (rule 5; since
// 2026-11-29, Simon: "not entirely sure whether steps is well enough documented on how it
// works"; shortened on 2026-12-10 at his word).
const STEPS_NOTE =
  'One to a line. Ticking them doesn’t mark the task done, and on a task for everyone each person ticks their own.'

// What shows while "Who does it" is not "Everyone".
const FOR_PEOPLE = 'flex flex-col gap-5 group-has-[[value=everyone]:checked]/who:hidden'

/** Who does the task, as "Who does it" says it (`WHO`); a new one is one person's. */
function whoOf(task: ManagedGroup['tasks'][number] | null): keyof typeof WHO {
  return task?.everyone ? 'everyone' : task?.several ? 'several' : 'one'
}

export default async function TaskFormPage({
  params,
  searchParams,
}: PageProps<'/manage/[slug]/task'>) {
  const person = await requireInHub()
  const group = await getManaged(person, { slug: (await params).slug })
  const { id, kept: keptId, from } = await searchParams
  const kept = keptFor(person, keptId)
  const tasks = group?.tasks ?? []
  const index = tasks.findIndex((task) => task.id === id)
  const task = index < 0 ? null : tasks[index]
  if (!group || !isProject(group.kind) || group.ended || (id !== undefined && !task)) {
    if (kept) return <NotSaved person={person} kept={kept} fields={TEXTS} />
    notFound()
  }
  // Get started's tasks are for everyone (Spec 14.2).
  const fixed = group.enrolls === 'everyone'
  // Whose it is, its due date, whether it is done and its result: a project's, not a template's.
  const status = !group.template
  const people = status && !fixed
  const members = people ? ((await listMembers(person, group.id)) ?? []) : []
  const has = task?.people.map(({ id }) => id) ?? []
  const ticked = kept ? kept.values('person') : has
  // A box for each member, and for whoever did the task and has left the project since, who
  // keeps it (rule 38).
  const left = (task?.people ?? []).filter(({ id }) => !members.some((one) => one.id === id))
  const boxes = [
    ...members.map((one) => ({ ...one, left: false })),
    ...left.map((one) => ({ ...one, left: true })),
  ]
  const fromPage = from === 'page'
  const back = `${fromPage ? groupPath(group) : managePath(group)}#tasks`

  return (
    <HubFrame person={person}>
      <Crumb href={back}>{fromPage ? group.name : 'Manage'}</Crumb>
      <PageHead title={task ? task.title : 'New task'} />
      <StarterLines starter={starterOf(group)} />
      <FormCard action={saveTask} kept={kept} testId="task-form">
        <input type="hidden" name="group" value={group.id} />
        {task && <input type="hidden" name="task" value={task.id} />}
        {fromPage && <input type="hidden" name="from" value="page" />}
        {task && (
          <Marks
            kept={kept}
            of={{
              title: task.title,
              body: task.body,
              everyone: task.everyone,
              several: task.several,
              steps: task.steps,
              ...(status && { due: task.due }),
              ...(people && {
                people: holdersOf(has).join(','),
                done: task.done,
                result: task.result,
              }),
            }}
          />
        )}
        <TextField
          name="title"
          label={TEXTS.title}
          defaultValue={task?.title ?? ''}
          kept={kept}
          required
          pattern={NOT_BLANK}
        />
        <div className="group/who flex flex-col gap-5">
          {!fixed && (
            <Choice
              name="who"
              legend="Who does it"
              options={WHO}
              defaultValue={whoOf(task)}
              kept={kept}
              testId="task-who"
            />
          )}
          {people && boxes.length > 0 && (
            <div className={FOR_PEOPLE} data-testid="for-people">
              <fieldset>
                <legend className="mb-2 text-[17px] font-bold">Claimed by</legend>
                <div className="flex flex-col gap-2" data-testid="task-people-field">
                  {boxes.map((one) => (
                    <label key={one.id} className="flex cursor-pointer items-center gap-3">
                      <input
                        type="checkbox"
                        name="person"
                        value={one.id}
                        defaultChecked={ticked.includes(one.id)}
                        className="size-5 flex-none accent-ink"
                      />
                      <span>
                        {one.name}
                        {one.left && <span className="text-muted"> · left the project</span>}
                      </span>
                    </label>
                  ))}
                </div>
              </fieldset>
            </div>
          )}
          {status && (
            <TextField
              name="due"
              label="Due date"
              type="date"
              optional
              defaultValue={task?.due ?? ''}
              kept={kept}
            />
          )}
          {people && task && (
            <div className={FOR_PEOPLE} data-testid="task-status">
              <CheckBox
                name="done"
                label="Done"
                defaultChecked={task.done}
                kept={kept}
                testId="task-done"
              />
              <TextArea
                name="result"
                label={TEXTS.result}
                optional
                rows={2}
                defaultValue={task.result}
                kept={kept}
                markdown
                testId="task-result-field"
              />
            </div>
          )}
          <TextArea
            name="body"
            label={TEXTS.body}
            rows={8}
            defaultValue={task?.body ?? ''}
            kept={kept}
            markdown
            testId="task-body"
          />
          <TextArea
            name="steps"
            label={TEXTS.steps}
            optional
            rows={3}
            note={STEPS_NOTE}
            defaultValue={task?.steps ?? ''}
            kept={kept}
            testId="task-steps-field"
          />
        </div>
        <FormActions>
          <button className={button.ink} data-testid="save-task">
            Save
          </button>
          <Link href={back} className={`${quietAction} px-1.5`}>
            Cancel
          </Link>
          <MarkdownLink />
        </FormActions>
      </FormCard>
      {task && (
        <details className="mt-5" data-testid="remove">
          <summary className={`${quietAction} text-red`}>Remove this task</summary>
          <form action={deleteTask} className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
            <input type="hidden" name="task" value={task.id} />
            <button className={button.danger} data-testid="remove-confirm">
              Remove
            </button>
            <p className="text-[15px] text-muted" data-testid="remove-what">
              {task.everyone ? `“${task.title}”, with who has done it.` : `“${task.title}”.`}
            </p>
          </form>
        </details>
      )}
    </HubFrame>
  )
}
