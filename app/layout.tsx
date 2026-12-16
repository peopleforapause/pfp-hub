import type { Metadata } from 'next'
import localFont from 'next/font/local'
import { cookies } from 'next/headers'
import { themeOf, THEME_COOKIE } from '@/lib/theme'
import './globals.css'

// The website's two typefaces (peopleforapause.net), under the Open Font License (public/fonts/,
// where the materials maker's canvases load them too: lib/materials/fonts.ts).
const grotesk = localFont({
  src: '../public/fonts/schibsted-grotesk.woff2',
  weight: '400 900',
  variable: '--font-grotesk',
})
const sourceSerif = localFont({
  src: '../public/fonts/source-serif-4.woff2',
  weight: '200 900',
  variable: '--font-source-serif',
})

export const metadata: Metadata = {
  title: 'Volunteer hub · People for a Pause',
  // Everything here is behind sign-in.
  robots: { index: false, follow: false },
}

// Every page is one person's view of the database: rendered per request, never at build time.
export const dynamic = 'force-dynamic'

// Light or dark as the person chose it with the switch at the foot (components/theme-switch.tsx);
// without a choice, the device's setting (app/globals.css).
export default async function RootLayout({ children }: LayoutProps<'/'>) {
  const theme = themeOf((await cookies()).get(THEME_COOKIE)?.value)
  return (
    <html lang="en" className={`${grotesk.variable} ${sourceSerif.variable}`} data-theme={theme}>
      <body className="font-sans antialiased">{children}</body>
    </html>
  )
}
