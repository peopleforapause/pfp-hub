import { describe, expect, it } from 'vitest'
import { isPicturePath, PICTURE_MAX, picturePath, pictureType, readPicture } from './pictures'

const ID = 'aPictureOfTheHub_12345'

describe('pictures (rule 68)', () => {
  it('knows a picture of the hub by its whole address alone', () => {
    expect(isPicturePath(picturePath(ID))).toBe(true)
    for (const src of [
      `https://hub.peopleforapause.net/api/pictures/${ID}`,
      `//evil.example/api/pictures/${ID}`,
      `/api/pictures/${ID}?x=1`,
      `/api/pictures/${ID}/`,
      `/api/pictures/${ID}x`,
      `/api/pictures/../${ID.slice(3)}`,
      '/api/pictures/short',
      `/photos/${ID}`,
      `${'/api/pictures/'.repeat(100_000)}${ID}`,
    ]) {
      expect(isPicturePath(src), src.slice(0, 80)).toBe(false)
    }
  })

  it('tells a JPEG, a PNG and a WebP by their first bytes, and nothing else', () => {
    const bytes = (...values: number[]) => new Uint8Array(values)
    expect(pictureType(bytes(0xff, 0xd8, 0xff, 0xdb))).toBe('image/jpeg')
    expect(pictureType(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a))).toBe('image/png')
    expect(pictureType(new TextEncoder().encode('RIFF1234WEBPVP8L'))).toBe('image/webp')
    for (const text of [
      'RIFF1234WAVEfmt ',
      'GIF89a',
      '<svg/>',
      '<!doctype html>',
      '%PDF-1.7',
      '',
    ]) {
      expect(pictureType(new TextEncoder().encode(text)), text).toBeNull()
    }
    expect(pictureType(bytes(0xff, 0xd8))).toBeNull()
  })

  it('reads the picture a form sent, and no more of one that is too large', async () => {
    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1])
    expect(await readPicture(new Blob([jpeg]))).toEqual(jpeg)
    expect(await readPicture(new Blob([new Uint8Array(PICTURE_MAX + 1)]))).toBe('large')
    for (const none of [null, 'text', new Blob([]), new Blob(['<svg onload="alert(1)"/>'])]) {
      expect(await readPicture(none)).toBeNull()
    }
  })
})
