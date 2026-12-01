export function layoutGrade(total: number, largura: number, margem = 64, gap = 10) {
  // 320 → 16 colunas; poucos números → 10 (ou menos, se nem enchem uma linha); muitos → até 25 (célula ≥ 28px em 1080).
  // ponytail: a altura cresce com o total; acima de ~9.500 números passa do limite de canvas do iOS (16,7 Mpx)
  // e a geração falha com "Tentar de novo". Se isso importar, reduzir a largura ou paginar a imagem.
  const max = largura >= 900 ? 25 : 10
  const colunas = Math.min(total, Math.max(10, Math.min(max, Math.ceil(Math.sqrt(total * 0.8)))))
  const linhas = Math.ceil(total / colunas)
  const tamanho = Math.min(120, Math.floor((largura - 2 * margem - gap * (colunas - 1)) / colunas))
  const larguraGrade = colunas * tamanho + (colunas - 1) * gap
  return {
    colunas, linhas, tamanho, gap,
    x0: Math.round((largura - larguraGrade) / 2),
    alturaGrade: linhas * tamanho + (linhas - 1) * gap,
  }
}

const TEMAS = {
  escuro: { fundo: ['#061230', '#071f44', '#073848'], texto: '#e6f2f7', suave: '#86a3bd', realce: '#7fe6d6', vendido: '#0a1428', borda: 'rgba(255,255,255,0.10)' },
  claro: { fundo: ['#f3f7fd', '#eaf3f8', '#e6f5f6'], texto: '#0d1b3d', suave: '#5a6f86', realce: '#0b6b72', vendido: '#e3e9f1', borda: '#d6e3ee' },
}

const doisDig = (n: number) => String(n).padStart(2, '0')

export async function gerarImagemRifa(
  nome: string,
  total: number,
  vendidos: Set<number>,
  opcoes: { tema?: 'escuro' | 'claro' } = {}): Promise<Blob> {
  const t = TEMAS[opcoes.tema ?? 'escuro']
  await Promise.all([document.fonts?.load('700 20px Inter'), document.fonts?.load('700 60px "Playfair Display"')]).catch(() => {})
  await document.fonts?.ready
  const titulo = document.fonts?.check('48px "Playfair Display"') ? '"Playfair Display", serif' : 'Georgia, serif'
  const corpo = 'Inter, system-ui, sans-serif'
  const L = 1080
  const g = layoutGrade(total, L)
  const topoGrade = 330
  const H = topoGrade + g.alturaGrade + 200

  const canvas = document.createElement('canvas')
  canvas.width = L
  canvas.height = H
  const c = canvas.getContext('2d')
  if (!c) throw new Error('Canvas indisponível')

  const bg = c.createLinearGradient(0, 0, L, H)
  t.fundo.forEach((cor, i) => bg.addColorStop(i / 2, cor))
  c.fillStyle = bg
  c.fillRect(0, 0, L, H)

  c.textAlign = 'center'
  c.textBaseline = 'alphabetic'
  c.fillStyle = t.texto
  let fonte = 88
  c.font = `600 ${fonte}px ${titulo}`
  while (fonte > 40 && c.measureText(nome).width > L - 120) c.font = `600 ${(fonte -= 4)}px ${titulo}`
  c.fillText(nome, L / 2, 140, L - 120)
  c.fillStyle = t.suave
  c.font = `400 26px ${corpo}`
  c.fillText('LOTE DA SORTE', L / 2, 190)
  const vend = [...vendidos].filter((n) => n >= 1 && n <= total).length
  c.fillStyle = t.realce
  c.font = `600 34px ${corpo}`
  c.fillText(`${vend} de ${total} vendidos · ${total - vend} livres`, L / 2, 262)

  const raio = Math.round(g.tamanho * 0.18)
  c.textBaseline = 'middle'
  // Fonte encolhe com os dígitos para 4–5 algarismos caberem na célula.
  const escala = Math.min(1, 3 / String(total).length)
  for (let i = 0; i < total; i++) {
    const n = i + 1
    const x = g.x0 + (i % g.colunas) * (g.tamanho + g.gap)
    const y = topoGrade + Math.floor(i / g.colunas) * (g.tamanho + g.gap)
    c.beginPath()
    c.roundRect(x, y, g.tamanho, g.tamanho, raio)
    const cx = x + g.tamanho / 2
    const cy = y + g.tamanho / 2
    if (vendidos.has(n)) {
      c.fillStyle = t.vendido
      c.fill()
      c.strokeStyle = t.borda
      c.lineWidth = 1.5
      c.stroke()
      c.fillStyle = t.suave
      c.font = `500 ${Math.round(g.tamanho * 0.36 * escala)}px ${corpo}`
      c.fillText(String(n), cx, cy)
      c.strokeStyle = t.suave
      c.globalAlpha = 0.55
      c.lineWidth = 1.5
      c.beginPath()
      c.moveTo(x + g.tamanho * 0.22, cy)
      c.lineTo(x + g.tamanho * 0.78, cy)
      c.stroke()
      c.globalAlpha = 1
    } else {
      const gr = c.createLinearGradient(x, y, x + g.tamanho, y + g.tamanho)
      gr.addColorStop(0, '#1e4fd8')
      gr.addColorStop(1, '#0e7f86')
      c.fillStyle = gr
      c.fill()
      c.fillStyle = '#fff'
      c.font = `700 ${Math.round(g.tamanho * 0.38 * escala)}px ${corpo}`
      c.fillText(String(n), cx, cy)
    }
  }

  const yLeg = topoGrade + g.alturaGrade + 70
  const sw = 28
  c.font = `400 26px ${corpo}`
  c.textAlign = 'left'
  const legenda = (x: number, livre: boolean, rotulo: string) => {
    c.beginPath()
    c.roundRect(x, yLeg - sw / 2, sw, sw, 6)
    if (livre) {
      const gr = c.createLinearGradient(x, yLeg - sw / 2, x + sw, yLeg + sw / 2)
      gr.addColorStop(0, '#1e4fd8')
      gr.addColorStop(1, '#0e7f86')
      c.fillStyle = gr
      c.fill()
    } else {
      c.fillStyle = t.vendido
      c.fill()
      c.strokeStyle = t.suave
      c.lineWidth = 1.5
      c.stroke()
    }
    c.fillStyle = t.texto
    c.fillText(rotulo, x + sw + 12, yLeg + 1)
  }
  legenda(L / 2 - 190, true, 'livre')
  legenda(L / 2 + 30, false, 'vendido')

  const d = new Date()
  c.textAlign = 'center'
  c.fillStyle = t.suave
  c.font = `400 22px ${corpo}`
  c.fillText(
    `Atualizado em ${doisDig(d.getDate())}/${doisDig(d.getMonth() + 1)}/${d.getFullYear()} ${doisDig(d.getHours())}:${doisDig(d.getMinutes())}`,
    L / 2, H - 76,
  )
  c.globalAlpha = 0.75
  c.font = `400 20px ${corpo}`
  c.fillText('Site feito por Luis Gustavo Rivalta · @luis_rivalta', L / 2, H - 38)
  c.globalAlpha = 1

  return new Promise((ok, falha) =>
    canvas.toBlob((b) => (b ? ok(b) : falha(new Error('Falha ao gerar imagem'))), 'image/png'),
  )
}
