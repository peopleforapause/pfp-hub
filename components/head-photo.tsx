// A photo of us across the head of a page (`PageHead` in components/ui.tsx; Matilda and Simon,
// 2026-12-06: the hub should show the people behind it). It spans the window below the top bar
// and fades into the page from the middle of its height, wholly gone at 85%, so that the title,
// which stands on the fade, and what follows it are ink on the page's own paper in either mode.
// It comes from the hub itself (`public/photos`), as the content security policy asks; a
// project's or a team's, which whoever edits its texts uploaded (rule 74), from
// /api/page-photos/<id>.

/** `wide` is shown from 640 px, `narrow` (5:4) below, and with none `wide` everywhere. What
 * matters stands in the upper half. Where the band is flatter than the photo its middle shows,
 * or its foot (`foot`). */
export type Photo = { wide: string; narrow?: string; alt: string; foot?: boolean }

// From our protest in Washington, DC, on 2026-09-19: cut from the website's photos and from the
// originals in the event's media folder, saved without their metadata (where and with which
// phone they were taken).
export const HEAD_PHOTOS = {
  crowd: {
    wide: '/photos/dc-crowd-wide.jpg',
    narrow: '/photos/dc-crowd-narrow.jpg',
    alt: 'Volunteers with their signs listen to a speaker at our protest in Washington, DC',
  },
  faces: {
    wide: '/photos/dc-faces-wide.jpg',
    narrow: '/photos/dc-faces-narrow.jpg',
    alt: 'Volunteers with their signs at our protest in Washington, DC',
    foot: true,
  },
  banner: {
    wide: '/photos/dc-banner-painting-wide.jpg',
    narrow: '/photos/dc-banner-painting-narrow.jpg',
    alt: 'Volunteers paint the letters of a banner on the grass before our protest in Washington, DC',
  },
} satisfies Record<string, Photo>

/** A page's own photo, at `path` (rule 74): one for every width, and decoration (`alt=""`). */
export function pagePhoto(path: string | null): Photo | undefined {
  return path ? { wide: path, alt: '' } : undefined
}

export function HeadPhoto({ photo }: { photo: Photo }) {
  return (
    <picture className="mx-[calc(50%-50vw)] -mt-6 block sm:-mt-8" data-testid="head-photo">
      {photo.narrow && <source media="(min-width: 640px)" srcSet={photo.wide} />}
      <img
        src={photo.narrow ?? photo.wide}
        alt={photo.alt}
        fetchPriority="high"
        className={`h-[300px] w-full object-cover mask-b-from-50% mask-b-to-85% sm:h-[clamp(340px,31vw,520px)] ${photo.foot ? 'sm:object-bottom' : ''} dark:brightness-[.8]`}
      />
    </picture>
  )
}
