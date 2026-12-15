import { getPagePhoto } from '@/data/page-photos'
import { currentPerson } from '@/lib/session'

// The photo across the head of a project's or a team's page (rule 74; data/page-photos.ts),
// which its `HeadPhoto` loads: for whoever may open the page, and to anybody else not found, as
// an id nobody has. Served as a picture in a text is (app/api/pictures/[id]/route.ts): a new
// upload has a new address, so the browser keeps each for its own person alone.

export const dynamic = 'force-dynamic'

export async function GET(_: Request, { params }: RouteContext<'/api/page-photos/[id]'>) {
  const person = await currentPerson()
  const photo = person && (await getPagePhoto(person, (await params).id))
  if (!photo) return new Response(null, { status: 404, headers: { 'Cache-Control': 'no-store' } })
  return new Response(photo.bytes, {
    headers: {
      'Content-Type': photo.type,
      'Cache-Control': 'private, max-age=31536000, immutable',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; sandbox",
    },
  })
}
