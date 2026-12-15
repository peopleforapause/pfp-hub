import { headers } from 'next/headers'
import Link from 'next/link'
import type { ReactNode } from 'react'
import { BACK_HEADER, backName, backTarget, pathOf } from '@/lib/back'
import { Icon } from './icon'
import { button } from './ui'

/**
 * The link back, above a page's head: to the page one came from (lib/back.ts, which proxy.ts
 * names), by its name where it is a tab or a list of the hub's, else "Back"; to `href`, the
 * page's own parent, by `children`, where none is known, and by `children` too where one came
 * from that parent. `aside` stands at the other end of its row: the tool a lead or an admin has
 * for this page (Manage, Edit). On a photo (`onPhoto`: a project's or a team's, rule 74) the
 * link is a button, as Manage is, which the photo leaves readable.
 */
export async function Crumb({
  href,
  aside,
  onPhoto = false,
  children,
}: {
  href: string
  aside?: ReactNode
  onPhoto?: boolean
  children: ReactNode
}) {
  const back = backTarget((await headers()).get(BACK_HEADER))
  const parent = back !== null && pathOf(back) === pathOf(href)
  // Back at the parent, at the place in it that the parent's link names (`#members`).
  const hash = parent && href.includes('#') ? href.slice(href.indexOf('#')) : ''
  return (
    <div className="mb-6 flex items-center justify-between gap-4">
      <Link
        href={back ? back + hash : href}
        className={
          onPhoto
            ? `${button.tool} gap-1.5`
            : 'inline-flex items-center gap-1.5 text-[15px] font-semibold hover:underline'
        }
        data-testid="back"
      >
        <Icon name="left" /> {!back || parent ? children : backName(back)}
      </Link>
      {aside}
    </div>
  )
}
