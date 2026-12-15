import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Crumb } from '@/components/crumb'
import { Marks } from '@/components/form'
import { HubFrame } from '@/components/hub-frame'
import { Block, button, Empty, ManageRow, ManageRows, PageHead } from '@/components/ui'
import { listCircleTemplates, listEnrolling } from '@/data/projects'
import { requireInHub } from '@/lib/session'
import { saveCircleTemplates } from './actions'

// "Advanced" (the project ",create hub v2", Spec 18; "Add to the hub" until 2026-12-04, when the
// announcements moved beside the title of Projects: the vault's task "make Advanced replace Add
// to the hub, with Announcements on Projects"; at /manage until then, which leads here now),
// from Projects, where only admins have it; anybody else finds nothing here. On it: the way to
// the direct links (Spec 8), which have their own page, with a line on what one is. A team is
// not added here: "New national team" and "New local circle or group" beside the title of Teams
// open its form (app/teams/new/page.tsx). Nor is a project: an admin creates one like anyone, with
// "Create a project", and lists it, recommends it or makes it a template in its Manage. Below
// stands the project nobody joins (Spec 12), Get started, which no list of Projects has for an
// admin, with the way to its Manage (until 2026-12-04 also the quest that came with a local
// community, a template since). The templates stand on Resources since 2026-11-28 (the project
// ",get protest project template live on the hub", Spec 14), and "Create a template" below
// them since 2026-11-29; at the foot here, those that show to everyone, to pick the ones that
// every new local circle gets a project of (rule 67; since 2026-12-04, Simon's word in the
// vault's item "give every new local circle a starter project on local organizing", which asks
// for this section and its title): one form, whose Save changes the boxes that were changed.

const ENROLLS = { everyone: 'everyone in the hub' }

export default async function AdvancedPage({ searchParams }: PageProps<'/advanced'>) {
  const person = await requireInHub()
  if (!person.isAdmin) notFound()
  const enrolling = await listEnrolling(person)
  const templates = (await listCircleTemplates(person)) ?? []
  const saved = (await searchParams).saved === '1'

  return (
    <HubFrame person={person}>
      <Crumb href="/">Projects</Crumb>
      <PageHead title="Advanced" />
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Link href="/direct-links" className={button.tool} data-testid="direct-links-link">
          Direct links
        </Link>
        <p className="text-[15px] text-muted" data-testid="direct-links-line">
          Let people someone on the team has vetted, such as a workshop’s attendees, into the hub
          without applying.
        </p>
      </div>
      {enrolling && enrolling.length > 0 && (
        <Block title="Projects everyone is in" testId="enrolling">
          <ManageRows>
            {enrolling.map((project) => (
              <ManageRow
                key={project.slug}
                of={project}
                fact={ENROLLS[project.enrolls]}
                testId="enrolls"
              />
            ))}
          </ManageRows>
        </Block>
      )}
      <Block title="Default templates for new local circles" testId="circle-templates">
        {saved && (
          <p role="status" className="mb-4 font-bold" data-testid="circle-templates-saved">
            Saved.
          </p>
        )}
        {templates.length > 0 ? (
          <form action={saveCircleTemplates} className="flex flex-col items-start gap-4">
            <Marks of={Object.fromEntries(templates.map(({ slug, picked }) => [slug, picked]))} />
            <ul className="panel w-full">
              {templates.map((template) => (
                <li
                  key={template.slug}
                  className="border-line px-4 py-2.5 not-first:border-t"
                  data-testid="circle-template"
                >
                  <label className="flex cursor-pointer items-center gap-3">
                    <input
                      type="checkbox"
                      name={`pick.${template.slug}`}
                      defaultChecked={template.picked}
                      className="size-5 flex-none accent-ink"
                      data-testid="circle-template-box"
                    />
                    <span className="font-bold">{template.name}</span>
                  </label>
                </li>
              ))}
            </ul>
            <button type="submit" className={button.ink} data-testid="save-circle-templates">
              Save
            </button>
          </form>
        ) : (
          <Empty testId="no-circle-templates">No template shows to everyone.</Empty>
        )}
      </Block>
    </HubFrame>
  )
}
