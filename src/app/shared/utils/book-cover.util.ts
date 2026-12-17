import type { CatalogBook } from '../models/shelf.model';

/** Generatore pseudocasuale deterministico (stesso seme -> stessa copertina) */
export function createSeededRng(seed: number): () => number {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Formatta un numero in Euro secondo la convenzione italiana */
export function formatEuro(amount: number): string {
  return amount.toLocaleString('it-IT', { style: 'currency', currency: 'EUR' });
}

let fontsReadyPromise: Promise<void> | null = null;

/** Attende il caricamento dei font tipografici prima di disegnare sui canvas */
export function waitForBrandFonts(): Promise<void> {
  if (typeof document === 'undefined' || !('fonts' in document)) {
    return Promise.resolve();
  }
  if (!fontsReadyPromise) {
    const loadFonts = Promise.all([
      document.fonts.load('700 40px "Libre Baskerville"'),
      document.fonts.load('600 17px "Montserrat"'),
    ]).then(() => undefined, () => undefined);

    const timeout = new Promise<void>((resolve) => {
      window.setTimeout(resolve, 1800);
    });

    fontsReadyPromise = Promise.race([loadFonts, timeout]);
  }
  return fontsReadyPromise;
}

function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  return (0.3 * (n >> 16) + 0.59 * ((n >> 8) & 255) + 0.11 * (n & 255)) / 255;
}

function contrastInk(hex: string): string {
  return luminance(hex) > 0.5 ? '#2e160b' : '#fff6e2';
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(' ')) {
    const candidate = line ? `${line} ${word}` : word;
    if (ctx.measureText(candidate).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = candidate;
    }
  }
  lines.push(line);
  return lines;
}

/** Disegna su un elemento <canvas> la copertina illustrata di un libro */
export function createBookCoverCanvas(
  book: CatalogBook,
  palette: string[],
  width = 320
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  const height = Math.round(width * 1.45);
  canvas.width = width;
  canvas.height = height;
  canvas.className = 'cover';

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return canvas;
  }

  const n = palette.length;
  const k = book.indexInGenre;
  const gi = book.genreIndex;
  const rng = createSeededRng(gi * 97 + k * 13 + 5);
  const bg = palette[k % n];
  const fg = palette[(k + 1) % n];
  const hl = palette[(k + 2) % n];
  const scale = width / 320;

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Illustrazione geometrica nella metà inferiore
  ctx.save();
  ctx.scale(scale, scale);
  ctx.beginPath();
  ctx.rect(0, 170, 320, 294);
  ctx.clip();
  ctx.fillStyle = fg;

  const motif = (gi + k * 2) % 7;
  const disc = (cx: number, cy: number, radius: number, color: string) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, 7);
    ctx.fill();
  };

  if (motif === 0) {
    disc(160, 330, 112, fg);
    disc(205, 300, 70, hl);
  } else if (motif === 1) {
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = i % 2 ? hl : fg;
      ctx.beginPath();
      ctx.moveTo(0, 250 + i * 38);
      for (let x = 0; x <= 320; x += 8) {
        ctx.lineTo(x, 250 + i * 38 + Math.sin(x / 46 + i) * 17);
      }
      ctx.lineTo(320, 470);
      ctx.lineTo(0, 470);
      ctx.fill();
    }
  } else if (motif === 2) {
    disc(228, 240, 38, hl);
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.moveTo(-20, 464);
    ctx.lineTo(110, 235);
    ctx.lineTo(240, 464);
    ctx.fill();
    ctx.fillStyle = hl;
    ctx.beginPath();
    ctx.moveTo(130, 464);
    ctx.lineTo(235, 305);
    ctx.lineTo(345, 464);
    ctx.fill();
  } else if (motif === 3) {
    for (let i = 5; i > 0; i--) {
      disc(160, 464, i * 42, i % 2 ? fg : hl);
    }
  } else if (motif === 4) {
    for (let i = 0; i < 7; i++) {
      const barH = 90 + rng() * 170;
      ctx.fillStyle = i % 3 === 1 ? hl : fg;
      ctx.fillRect(22 + i * 40, 464 - barH, 32, barH);
    }
  } else if (motif === 5) {
    for (let i = 0; i < 4; i++) {
      for (let j = 0; j < 3; j++) {
        ctx.fillStyle = (i + j) % 2 ? fg : hl;
        ctx.beginPath();
        const cx = 40 + i * 80;
        const cy = 220 + j * 80;
        const angle = Math.floor(rng() * 4) * (Math.PI / 2);
        ctx.arc(cx, cy, 38, angle, angle + Math.PI);
        ctx.fill();
      }
    }
  } else if (motif === 6) {
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.moveTo(60, 464);
    ctx.lineTo(60, 300);
    ctx.arc(160, 300, 100, Math.PI, 0);
    ctx.lineTo(260, 464);
    ctx.fill();
    ctx.fillStyle = hl;
    ctx.beginPath();
    ctx.moveTo(105, 464);
    ctx.lineTo(105, 310);
    ctx.arc(160, 310, 55, Math.PI, 0);
    ctx.lineTo(215, 464);
    ctx.fill();
  }
  ctx.restore();

  // Tipografia del titolo e dell'autore + piega della rilegatura
  ctx.save();
  ctx.scale(scale, scale);
  ctx.fillStyle = contrastInk(bg);
  ctx.textBaseline = 'top';

  let fontSize = 42;
  let lines: string[] = [];
  do {
    ctx.font = `700 ${fontSize}px "Libre Baskerville", Georgia, serif`;
    lines = wrapText(ctx, book.title, 276);
    fontSize -= 2;
  } while (
    fontSize > 20 &&
    (lines.length * fontSize * 1.06 > 112 || lines.some((l) => ctx.measureText(l).width > 278))
  );

  const step = (fontSize + 2) * 1.06;
  lines.forEach((line, index) => {
    ctx.fillText(line, 22, 24 + index * step);
  });

  ctx.font = '600 17px "Montserrat", sans-serif';
  ctx.fillText(book.author, 22, 34 + lines.length * step, 276);

  const edge = ctx.createLinearGradient(0, 0, 20, 0);
  edge.addColorStop(0, '#0003');
  edge.addColorStop(0.6, '#fff3');
  edge.addColorStop(1, '#0000');
  ctx.fillStyle = edge;
  ctx.fillRect(0, 0, 20, 464);
  ctx.restore();

  return canvas;
}

/** Disegna il dorso (costa) del libro per gli scaffali 3D */
export function createBookSpineCanvas(book: CatalogBook, palette: string[]): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 112;
  canvas.height = 768;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return canvas;
  }

  const k = book.indexInGenre;
  const bg = palette[k % 4];
  const fg = palette[(k + 1) % 4];

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 112, 768);
  ctx.fillStyle = fg;
  ctx.fillRect(0, 0, 112, 46);
  ctx.fillRect(0, 722, 112, 46);

  ctx.translate(56, 384);
  ctx.rotate(Math.PI / 2);
  ctx.fillStyle = contrastInk(bg);
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';

  let fontSize = 66;
  do {
    ctx.font = `700 ${fontSize}px "Libre Baskerville", Georgia, serif`;
    fontSize -= 2;
  } while (ctx.measureText(book.title).width > 640 && fontSize > 30);

  ctx.fillText(book.title, 0, 2, 650);

  const shading = ctx.createLinearGradient(0, -56, 0, 56);
  shading.addColorStop(0, '#0004');
  shading.addColorStop(0.3, '#fff2');
  shading.addColorStop(1, '#0004');
  ctx.fillStyle = shading;
  ctx.fillRect(-384, -56, 768, 112);

  return canvas;
}