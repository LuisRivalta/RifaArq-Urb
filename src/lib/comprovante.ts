export const MAX_BYTES = 5 * 1024 * 1024
const INVALIDO = 'Arquivo inválido: envie uma foto (JPG, PNG, WEBP, HEIC) ou PDF.'
const MARCAS_HEIC = ['heic', 'heix', 'hevc', 'heim', 'heis', 'hevm', 'hevs', 'mif1', 'msf1']

type Resultado = { ok: true; tipo: string; ext: string } | { ok: false; erro: string }

// Tipo e extensao saem dos bytes do arquivo, nunca do nome nem do file.type declarado.
function detectar(b: Uint8Array): { tipo: string; ext: string } | null {
  const txt = (i: number, n: number) => String.fromCharCode(...b.subarray(i, i + n))
  const comeca = (...s: number[]) => s.every((v, i) => b[i] === v)
  if (comeca(0xff, 0xd8, 0xff)) return { tipo: 'image/jpeg', ext: 'jpg' }
  if (comeca(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return { tipo: 'image/png', ext: 'png' }
  if (txt(0, 4) === 'RIFF' && txt(8, 4) === 'WEBP') return { tipo: 'image/webp', ext: 'webp' }
  if (txt(0, 5) === '%PDF-') return { tipo: 'application/pdf', ext: 'pdf' }
  if (txt(4, 4) === 'ftyp' && MARCAS_HEIC.includes(txt(8, 4))) return { tipo: 'image/heic', ext: 'heic' }
  return null
}

export async function validarComprovante(file: File): Promise<Resultado> {
  if (file.size === 0) return { ok: false, erro: 'O comprovante está vazio.' }
  if (file.size > MAX_BYTES) return { ok: false, erro: 'O comprovante deve ter no máximo 5 MB.' }
  const d = detectar(new Uint8Array(await file.slice(0, 16).arrayBuffer()))
  return d ? { ok: true, ...d } : { ok: false, erro: INVALIDO }
}
