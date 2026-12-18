import Link from 'next/link'
import { notFound } from 'next/navigation'
import { NOT_BLANK, TextField } from '@/components/form'
import { HubFrame } from '@/components/hub-frame'
import { Crumb } from '@/components/crumb'
import { button, Empty, PageHead } from '@/components/ui'
import { getManaged } from '@/data/manage'
import { teamName } from '@/lib/teams'
import { addsTo, listAddable, listMembers } from '@/data/memberships'
import { milesLabel } from '@/lib/format'
import { addMemberPath, managePath, profilePath } from '@/lib/links'
import { readSought } from '@/lib/profile'
import { requireInHub } from '@/lib/session'
import { addToGroup } from '../actions'

// "Add a member" (rule 51; since 2026-11-29, of a project since 2026-12-04), from the members in
// the Manage of a team, for admins, or of a project, for whoever manages it (since 2026-12-04;
// before, admins alone): a name, or a part of one, and Find; then whoever is in the hub by that
// name and not in it yet (of a team's project: in its team), by name as the person reads it
// (rule 6), each with where they live as the person may see it (an admin the town, anybody else
// the miles from them) and Add, which makes them a member at once, emails them
// (since 2026-11-29), and comes back here with the same name, saying whom it added, or, for
// whoever is no admin and added 50 people in 24 hours, that it added nobody (`ADDS_PER_DAY`,
// since 2026-12-04); of a team's project, where it finds nobody, it names the team. Not for a hidden one, which whoever was
// added could not open (rule 14), nor for what takes nobody: a project nobody joins, a template,
// a project that has ended.
export default async function AddMemberPage({
  params,
  searchParams,
}: PageProps<'/manage/[slug]/add-member'>) {
  const person = await requireInHub()
  const group = await getManaged(person, { slug: (await params).slug })
  if (!group || !(await addsTo(person, group.id))) notFound()
  const query = await searchParams
  const name = readSought(query.name)
  const [found, members] = await Promise.all([
    name ? listAddable(person, group.id, name) : null,
    typeof query.added === 'string' ? listMembers(person, group.id) : null,
  ])
  const added = members?.find(({ id }) => id === query.added)

  return (
    <HubFrame person={person}>
      <Crumb href={`${managePath(group)}#members`}>Manage</Crumb>
      <PageHead title="Add a member" />
      <form
        action={addMemberPath(group)}
        className="flex flex-wrap items-end gap-3 panel p-[18px] sm:p-6"
        data-testid="find-member"
      >
        <div className="min-w-0 flex-1 basis-[220px]">
          <TextField name="name" label="Name" defaultValue={name} required pattern={NOT_BLANK} />
        </div>
        <button className={button.ink} data-testid="find">
          Find
        </button>
      </form>
      {added && (
        <p role="status" className="mt-5 border-l-4 border-blue pl-3 font-bold" data-testid="added">
          Added {added.name}.
        </p>
      )}
      {query.limit === '1' && (
        <p role="status" className="mt-5 border-l-4 border-red pl-3 font-bold" data-testid="limit">
          Not added: too many people added today. Try again tomorrow.
        </p>
      )}
      {found &&
        (found.length > 0 ? (
          <ul className="mt-5 panel" data-testid="addable">
            {found.map((one) => {
              const place = one.place ?? (one.miles === null ? null : milesLabel(one.miles))
              return (
                <li
                  key={one.id}
                  className="flex flex-wrap items-center gap-x-3 gap-y-1 border-line px-4 py-2.5 not-first:border-t"
                  data-testid="addable-person"
                >
                  <span>
                    <Link href={profilePath(one.id)} className="font-bold hover:underline">
                      {one.name}
                    </Link>
                    {place && <span className="text-muted"> · {place}</span>}
                  </span>
                  <form action={addToGroup.bind(null, one.id)} className="ml-auto">
                    <input type="hidden" name="group" value={group.id} />
                    <input type="hidden" name="name" value={name} />
                    <button className={button.tool} data-testid="add">
                      Add
                    </button>
                  </form>
                </li>
              )
            })}
          </ul>
        ) : (
          <div className="mt-5">
            <Empty testId="nobody-found">
              {group.team
                ? `Nobody in ${teamName(group.team)} to add by that name.`
                : 'Nobody to add by that name.'}
            </Empty>
          </div>
        ))}
    </HubFrame>
  )
}
