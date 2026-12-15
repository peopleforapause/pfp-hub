import { describe, expect, it } from 'vitest'
import { videoOf, withScheme } from './videos'

// Videos in texts (the vault's item "let project and team leads add an onboarding video to their
// hub page"): the links that are a video of YouTube, Loom or Vimeo, and the player each loads.
describe('videoOf', () => {
  it('knows YouTube’s links, and plays them from youtube-nocookie.com', () => {
    const youTube = {
      service: 'YouTube',
      player: 'https://www.youtube-nocookie.com/embed/udDZDFlZW8U?autoplay=1&rel=0',
      link: 'https://youtu.be/udDZDFlZW8U',
    }
    for (const link of [
      'https://www.youtube.com/watch?v=udDZDFlZW8U',
      'https://youtube.com/watch?v=udDZDFlZW8U&t=42s',
      'https://m.youtube.com/watch?feature=share&v=udDZDFlZW8U',
      'http://www.youtube.com/watch?v=udDZDFlZW8U',
      'https://youtu.be/udDZDFlZW8U?si=AbCdEfGh12345678',
      'https://www.youtube.com/shorts/udDZDFlZW8U',
      'https://www.youtube.com/live/udDZDFlZW8U?feature=shared',
      'https://www.youtube.com/embed/udDZDFlZW8U',
      'https://www.youtube-nocookie.com/embed/udDZDFlZW8U',
      'https://WWW.YOUTUBE.COM/watch?v=udDZDFlZW8U',
    ]) {
      expect(videoOf(link), link).toEqual(youTube)
    }
    expect(videoOf('https://youtu.be/-O19OFtLTWY')?.link).toBe('https://youtu.be/-O19OFtLTWY')
  })

  it('knows Loom’s links, with the video’s title in them or without', () => {
    const loom = {
      service: 'Loom',
      player: 'https://www.loom.com/embed/e5b8c04bca094dd8a5507925ab887002?autoplay=1',
      link: 'https://www.loom.com/share/e5b8c04bca094dd8a5507925ab887002',
    }
    for (const link of [
      'https://www.loom.com/share/e5b8c04bca094dd8a5507925ab887002',
      'https://loom.com/share/e5b8c04bca094dd8a5507925ab887002?sid=0f136068-cf47-494a',
      'https://www.loom.com/share/Our-weekly-call-e5b8c04bca094dd8a5507925ab887002',
      'https://www.loom.com/embed/e5b8c04bca094dd8a5507925ab887002?hideEmbedTopBar=true',
    ]) {
      expect(videoOf(link), link).toEqual(loom)
    }
  })

  it('knows Vimeo’s links, an unlisted one’s with its key, and asks Vimeo not to track', () => {
    const listed = {
      service: 'Vimeo',
      player: 'https://player.vimeo.com/video/76979871?autoplay=1&dnt=1',
      link: 'https://vimeo.com/76979871',
    }
    expect(videoOf('https://vimeo.com/76979871')).toEqual(listed)
    expect(videoOf('https://vimeo.com/76979871?share=copy')).toEqual(listed)
    expect(videoOf('https://player.vimeo.com/video/76979871')).toEqual(listed)
    const unlisted = {
      service: 'Vimeo',
      player: 'https://player.vimeo.com/video/76979871?h=913062c8ff&autoplay=1&dnt=1',
      link: 'https://vimeo.com/76979871/913062c8ff',
    }
    expect(videoOf('https://vimeo.com/76979871/913062c8ff')).toEqual(unlisted)
    expect(videoOf('https://player.vimeo.com/video/76979871?h=913062c8ff')).toEqual(unlisted)
  })

  it('is no video of any other link, nor of a link that only looks like one', () => {
    for (const link of [
      'https://drive.google.com/file/d/1AbCdEfGh/view',
      'https://us02web.zoom.us/rec/share/AbCdEf',
      'https://example.org/watch?v=udDZDFlZW8U',
      'https://youtube.com.example.org/watch?v=udDZDFlZW8U',
      'https://www.youtube.com/watch?v=udDZDFlZW8',
      'https://www.youtube.com/watch?v=udDZDFlZW8U"x',
      'https://www.youtube.com/@PauseAI',
      'https://www.youtube.com/playlist?list=PL123',
      'https://youtu.be/',
      'https://www.loom.com/share/e5b8c04bca094dd8a5507925ab88700',
      'https://www.loom.com/share/Xe5b8c04bca094dd8a5507925ab887002',
      'https://www.loom.com/looms/videos',
      'https://vimeo.com/channels/staffpicks/76979871',
      'https://player.vimeo.com/video/abc',
      'https://vimeo.com/76979871/not-its-key',
      'javascript:alert(1)//https://youtu.be/udDZDFlZW8U',
      'ftp://youtu.be/udDZDFlZW8U',
      'youtu.be/udDZDFlZW8U',
      'not a link',
      '',
    ]) {
      expect(videoOf(link), link).toBeNull()
    }
  })

  it('reads a link typed without https://, as one copies it from the address bar', () => {
    expect(withScheme('youtu.be/udDZDFlZW8U')).toBe('https://youtu.be/udDZDFlZW8U')
    expect(withScheme('HTTP://vimeo.com/1')).toBe('HTTP://vimeo.com/1')
    expect(
      videoOf(withScheme('www.loom.com/share/e5b8c04bca094dd8a5507925ab887002'))?.service,
    ).toBe('Loom')
  })

  it('reads a long link at once', () => {
    const started = Date.now()
    expect(videoOf(`https://www.loom.com/share/${'-'.repeat(1_000_000)}`)).toBeNull()
    expect(videoOf(`https://youtu.be/${'a'.repeat(1_000_000)}`)).toBeNull()
    expect(videoOf(`https://vimeo.com/1/${'0'.repeat(1_000_000)}`)).toBeNull()
    expect(Date.now() - started).toBeLessThan(1000)
  })
})
