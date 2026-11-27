import { describe, expect, it } from 'vitest'
import { validarComprovante } from './comprovante'

const bytes = (...partes: (number[] | string)[]) =>
  new Uint8Array(partes.flatMap((p) => (typeof p === 'string' ? [...p].map((c) => c.charCodeAt(0)) : p)))
const arq = (conteudo: BlobPart, nome = 'x.bin', type = '') => new File([conteudo], nome, { type })
const INVALIDO = 'Arquivo inválido: envie uma foto (JPG, PNG, WEBP, HEIC) ou PDF.'

describe('validarComprovante', () => {
  it.each([
    ['jpeg', bytes([0xff, 0xd8, 0xff, 0xe0, 0, 0x10]), 'image/jpeg', 'jpg'],
    ['png', bytes([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0]), 'image/png', 'png'],
    ['webp', bytes('RIFF', [1, 2, 3, 4], 'WEBPVP8 '), 'image/webp', 'webp'],
    ['heic', bytes([0, 0, 0, 0x18], 'ftypheic', [0, 0, 0, 0]), 'image/heic', 'heic'],
    ['heif mif1', bytes([0, 0, 0, 0x18], 'ftypmif1', [0, 0, 0, 0]), 'image/heic', 'heic'],
    ['pdf', bytes('%PDF-1.7\n'), 'application/pdf', 'pdf'],
  ])('aceita %s', async (_n, b, tipo, ext) => {
    expect(await validarComprovante(arq(b))).toEqual({ ok: true, tipo, ext })
  })

  it('tipo e extensão vêm dos bytes, não do nome nem do type declarado', async () => {
    const png = bytes([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
    expect(await validarComprovante(arq(png, 'foto.pdf', 'application/pdf'))).toEqual({
      ok: true,
      tipo: 'image/png',
      ext: 'png',
    })
  })

  it.each([
    ['svg', arq('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>', 'a.svg', 'image/svg+xml')],
    ['exe renomeado', arq(bytes('MZ', [0x90, 0, 3]), 'foto.jpg', 'image/jpeg')],
    ['pdf com cabeçalho errado', arq('PDF-1.7 sem o %', 'a.pdf', 'application/pdf')],
    ['ftyp com marca de vídeo', arq(bytes([0, 0, 0, 0x18], 'ftypisom'), 'a.heic', 'image/heic')],
  ])('recusa %s', async (_n, f) => {
    expect(await validarComprovante(f)).toEqual({ ok: false, erro: INVALIDO })
  })

  it('recusa vazio e maior que 5 MB', async () => {
    expect(await validarComprovante(arq(''))).toMatchObject({ ok: false, erro: expect.stringMatching(/vazio/) })
    const grande = new Uint8Array(5 * 1024 * 1024 + 1)
    grande.set([0xff, 0xd8, 0xff])
    expect(await validarComprovante(arq(grande))).toMatchObject({ ok: false, erro: expect.stringMatching(/5 MB/) })
  })
})
