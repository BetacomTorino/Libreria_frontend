import {
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  effect,
  inject,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { BookService } from '../../../core/services/book-service';
import type { CatalogBook } from '../../../shared/models/shelf.model';
import {
  createBookCoverCanvas,
  createBookSpineCanvas,
  createSeededRng,
  formatEuro,
  waitForBrandFonts,
} from '../../../shared/utils/book-cover.util';

interface RoomController {
  step(delta: number): void;
  select(genreIndex: number, walk: boolean, focus: boolean): void;
}

interface TooltipState {
  title: string;
  subtitle: string;
  x: number;
  y: number;
}

/* eslint-disable @typescript-eslint/no-explicit-any */
function loadThreeJs(): Promise<any> {
  const win = window as unknown as { THREE?: any };
  if (win.THREE) {
    return Promise.resolve(win.THREE);
  }

  return new Promise((resolve, reject) => {
    const existing = document.querySelector('script[src*="three"]') as HTMLScriptElement | null;
    if (existing) {
      existing.addEventListener(
        'load',
        () => (win.THREE ? resolve(win.THREE) : reject(new Error('Three.js non disponibile'))),
        { once: true }
      );
      existing.addEventListener('error', () => reject(new Error('Errore rete Three.js')), {
        once: true,
      });
      if (win.THREE) {
        resolve(win.THREE);
      }
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.min.js';
    script.async = true;
    script.onload = () =>
      win.THREE ? resolve(win.THREE) : reject(new Error('Three.js non disponibile'));
    script.onerror = () => reject(new Error('Errore rete Three.js'));
    document.head.appendChild(script);
  });
}

@Component({
  selector: 'app-sala-3d',
  templateUrl: './sala-3d.html',
  styleUrl: './sala-3d.css',
})
export class Sala3d {
  readonly bookService = inject(BookService);
  private readonly destroyRef = inject(DestroyRef);

  readonly scrollToBooks = output<void>();

  private readonly salaHostRef = viewChild.required<ElementRef<HTMLElement>>('salaHost');
  private readonly hudRef = viewChild.required<ElementRef<HTMLElement>>('hudEl');
  private readonly tipRef = viewChild<ElementRef<HTMLElement>>('tipEl');

  readonly loading = signal<boolean>(true);
  readonly unavailable = signal<boolean>(false);
  readonly tooltip = signal<TooltipState | null>(null);

  readonly prevShelfName = computed(() => {
    const shelves = this.bookService.shelves;
    const current = this.bookService.selectedShelf().index;
    return shelves[(current - 1 + shelves.length) % shelves.length].name;
  });

  readonly nextShelfName = computed(() => {
    const shelves = this.bookService.shelves;
    const current = this.bookService.selectedShelf().index;
    return shelves[(current + 1) % shelves.length].name;
  });

  private room: RoomController | null = null;
  private destroyed = false;

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.destroyed = true;
    });

    afterNextRender(() => {
      Promise.all([waitForBrandFonts(), loadThreeJs()])
        .then(([, THREE]) => {
          if (this.destroyed) {
            return;
          }
          this.initScene(THREE);
          this.loading.set(false);
        })
        .catch(() => {
          if (!this.destroyed) {
            this.unavailable.set(true);
          }
        });
    });

    // Sincronizza la telecamera 3D quando cambia il genere/scaffale selezionato
    effect(() => {
      const cmd = this.bookService.walkTrigger();
      this.room?.select(cmd.genreIndex, cmd.walk, cmd.focus);
    });
  }

  walkStep(delta: number): void {
    if (this.room) {
      this.room.step(delta);
    } else {
      this.bookService.selectShelf(this.bookService.selectedShelf().index + delta, false, false);
    }
  }

  onHostKeydown(event: KeyboardEvent): void {
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      this.walkStep(event.key === 'ArrowLeft' ? -1 : 1);
    }
  }

  private initScene(T: any): void {
    const host = this.salaHostRef().nativeElement;
    const hud = this.hudRef().nativeElement;
    const shelves = this.bookService.shelves;
    const genres = this.bookService.genres;

    const SP = 4.6;
    const W = 3.2;
    const D = 0.36;
    const R0 = 0.42;
    const RH = 0.74;
    const TH = 0.12;
    const TOP = R0 + RH * 3;
    const N = shelves.length;
    const EYE = 1.74;
    const mod = (i: number) => ((i % N) + N) % N;

    const ren = new T.WebGLRenderer({ antialias: true });
    ren.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    ren.shadowMap.enabled = true;
    ren.shadowMap.type = T.PCFSoftShadowMap;
    ren.shadowMap.autoUpdate = false;

    const cv: HTMLCanvasElement = ren.domElement;
    host.prepend(cv);

    const sc = new T.Scene();
    const cam = new T.PerspectiveCamera(50, 1, 0.1, 60);
    const aniso = ren.capabilities.getMaxAnisotropy();

    const tex = (c: HTMLCanvasElement) => {
      const t = new T.CanvasTexture(c);
      t.colorSpace = T.SRGBColorSpace;
      t.anisotropy = aniso;
      return t;
    };

    const can = (w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void) => {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const ctx = c.getContext('2d');
      if (ctx) {
        draw(ctx);
      }
      return c;
    };

    const mat = (color: string, opts: Record<string, unknown> = {}) =>
      new T.MeshStandardMaterial({ color, roughness: 0.7, ...opts });

    const put = (
      parent: any,
      geom: any,
      material: any,
      px: number,
      py: number,
      pz: number,
      shadow = true
    ) => {
      const mesh = new T.Mesh(geom, material);
      mesh.position.set(px, py, pz);
      mesh.castShadow = mesh.receiveShadow = shadow;
      parent.add(mesh);
      return mesh;
    };

    const box = (p: any, w: number, h: number, d: number, m: any, px: number, py: number, pz: number) =>
      put(p, new T.BoxGeometry(w, h, d), m, px, py, pz);
    const cyl = (
      p: any,
      a: number,
      b: number,
      h: number,
      m: any,
      px: number,
      py: number,
      pz: number,
      seg = 32
    ) => put(p, new T.CylinderGeometry(a, b, h, seg), m, px, py, pz);
    const ball = (p: any, r: number, m: any, px: number, py: number, pz: number) =>
      put(p, new T.SphereGeometry(r, 32, 20), m, px, py, pz);

    const hemi = new T.HemisphereLight('#fff6e6', '#c9a08a', 1.9);
    const sun = new T.DirectionalLight('#fff1d2', 2);
    sun.castShadow = true;
    sun.shadow.mapSize.set(4096, 1024);
    sun.shadow.radius = 3;
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.012;
    Object.assign(sun.shadow.camera, {
      left: (-SP * N) / 2 - 1,
      right: (SP * N) / 2 + 1,
      top: 4,
      bottom: -4,
      near: 1,
      far: 16,
    });
    sc.add(hemi, sun, sun.target);

    const geo = new T.BoxGeometry(1, 1, 1);
    const dummy = new T.Object3D();
    const page = mat('#f7ecd2');
    const plain = mat('#fff');
    const cream = mat('#fff3d9');
    const flame = new T.MeshBasicMaterial({ color: '#ffc53d' });

    const band = mat('#fff', {
      map: tex(
        can(64, 384, (ctx) => {
          ctx.fillStyle = '#fff';
          ctx.fillRect(0, 0, 64, 384);
          ctx.fillStyle = '#8a8a8a';
          ctx.fillRect(0, 40, 64, 10);
          ctx.fillRect(0, 334, 64, 10);
          const g = ctx.createLinearGradient(0, 0, 64, 0);
          g.addColorStop(0, '#0005');
          g.addColorStop(0.35, '#0000');
          g.addColorStop(1, '#0005');
          ctx.fillStyle = g;
          ctx.fillRect(0, 0, 64, 384);
        })
      ),
    });

    // Illustrazioni dipinte sulle pareti dietro i cinque scaffali
    const M = 222;
    const wx = (val: number) => (val + SP / 2) * M;
    const wy = (val: number) => (4.4 - val) * M;
    const wallArt: Array<(ctx: CanvasRenderingContext2D) => void> = [
      () => undefined,
      (ctx) => {
        ctx.fillStyle = '#ffe9a8';
        ctx.beginPath();
        ctx.arc(wx(-1.97), wy(2.75), 0.22 * M, 0, 7);
        ctx.fill();
        ctx.fillStyle = '#2b160d';
        const bats: Array<[number, number, number]> = [
          [1.92, 2.95, 1],
          [2.08, 2.45, 0.7],
          [1.88, 2.05, 0.55],
          [-0.9, 3.5, 0.8],
          [1, 3.42, 0.7],
        ];
        for (const [bx, by, scale] of bats) {
          ctx.save();
          ctx.translate(wx(bx), wy(by));
          ctx.scale(scale, scale);
          ctx.beginPath();
          ctx.moveTo(0, -10);
          ctx.quadraticCurveTo(26, -34, 56, -12);
          ctx.quadraticCurveTo(40, -10, 38, 6);
          ctx.quadraticCurveTo(24, -4, 14, 10);
          ctx.lineTo(0, 22);
          ctx.lineTo(-14, 10);
          ctx.quadraticCurveTo(-24, -4, -38, 6);
          ctx.quadraticCurveTo(-40, -10, -56, -12);
          ctx.quadraticCurveTo(-26, -34, 0, -10);
          ctx.fill();
          ctx.restore();
        }
      },
      (ctx) => {
        const r = createSeededRng(5);
        ctx.fillStyle = '#fff';
        for (let i = 0; i < 150; i++) {
          ctx.globalAlpha = 0.4 + r() * 0.6;
          ctx.beginPath();
          ctx.arc(r() * 1021, r() * 977, 1 + r() * 3, 0, 7);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
        ctx.fillStyle = '#f0bd6a';
        ctx.beginPath();
        ctx.arc(wx(-1.97), wy(2.6), 0.17 * M, 0, 7);
        ctx.fill();
        ctx.fillStyle = '#7a4426';
        ctx.beginPath();
        ctx.arc(wx(1.98), wy(2.75), 0.11 * M, 0, 7);
        ctx.fill();
      },
      (ctx) => {
        ctx.strokeStyle = ctx.fillStyle = '#f4f1dccc';
        ctx.lineWidth = 4;
        ctx.textAlign = 'center';
        ctx.font = '600 46px "Montserrat", sans-serif';
        ctx.fillText('E = mc²', wx(-1.95), wy(2.85));
        ctx.fillText('a² + b²', wx(1.95), wy(2.95));
        ctx.fillText('= c²', wx(1.95), wy(2.7));
        ctx.beginPath();
        ctx.moveTo(wx(1.75), wy(2.1));
        ctx.lineTo(wx(2.15), wy(2.1));
        ctx.lineTo(wx(1.75), wy(2.5));
        ctx.closePath();
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(wx(-1.95), wy(2.4), 0.18 * M, 0, 7);
        ctx.moveTo(wx(-1.95), wy(2.4));
        ctx.lineTo(wx(-1.77), wy(2.4));
        ctx.stroke();
        ctx.fillText('π', wx(-1.95), wy(1.9));
      },
      (ctx) => {
        ctx.fillStyle = '#e9a263';
        for (let j = 0; j < 32; j++) {
          for (let i = 0; i < 34; i++) {
            ctx.beginPath();
            ctx.arc(i * 32 + (j % 2) * 16, j * 32, 7, 0, 7);
            ctx.fill();
          }
        }
      },
    ];

    const plate = (label: string, bg: string, fg: string) =>
      tex(
        can(768, 128, (ctx) => {
          ctx.fillStyle = bg;
          ctx.fillRect(0, 0, 768, 128);
          ctx.fillStyle = fg;
          ctx.font = '700 80px "Libre Baskerville", Georgia, serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(label, 384, 68, 710);
        })
      );

    // Oggetti decorativi 3D sopra e ai lati di ciascuno scaffale
    const H = TOP + 0.3;
    const props: Array<(g: any) => void> = [
      (g) => {
        const s = new T.Shape();
        s.moveTo(-1.8, 0);
        s.lineTo(1.8, 0);
        s.lineTo(0, 0.42);
        s.closePath();
        put(g, new T.ExtrudeGeometry(s, { depth: D + 0.06, bevelEnabled: false }), cream, 0, H + 0.06, 0);
        box(g, 3.62, 0.07, D + 0.12, cream, 0, H + 0.03, D / 2 + 0.03);
        for (const k of [-1, 1]) {
          cyl(g, 0.085, 0.095, H - 0.2, cream, k * 1.66, H / 2, D + 0.04);
          box(g, 0.26, 0.1, 0.26, cream, k * 1.66, 0.05, D + 0.04);
          box(g, 0.26, 0.1, 0.26, cream, k * 1.66, H - 0.05, D + 0.04);
        }
        cyl(g, 0.15, 0.17, 0.04, mat('#4a2414'), -2, 0.02, 0.5);
        cyl(g, 0.014, 0.014, 1.6, mat('#4a2414'), -2, 0.8, 0.5);
        cyl(g, 0.1, 0.21, 0.26, mat('#c2591c'), -2, 1.68, 0.5);
        cyl(g, 0.16, 0.12, 0.3, mat('#c2591c'), 2, 0.15, 0.45);
        const leaf = mat('#7b7440');
        for (const [a, b, r] of [
          [0, 0.62, 0.2],
          [-0.06, 0.86, 0.16],
          [0.05, 1.04, 0.11],
        ]) {
          ball(g, r, leaf, 2 + a, b, 0.45);
        }
      },
      (g) => {
        const k = mat('#2b160d');
        const black = mat('#120804');
        for (const px of [-1.6, -0.8, 0.8, 1.6]) {
          box(g, 0.2, 0.14, 0.2, k, px, H + 0.07, D - 0.12);
          put(g, new T.ConeGeometry(0.13, 0.34, 4), k, px, H + 0.31, D - 0.12).rotation.y =
            Math.PI / 4;
        }
        const catBody = ball(g, 0.14, black, 0.05, H + 0.15, D - 0.1);
        catBody.scale.set(1.15, 1.15, 0.8);
        ball(g, 0.095, black, -0.06, H + 0.35, D - 0.04);
        for (const ear of [-1, 1]) {
          put(g, new T.ConeGeometry(0.035, 0.08, 4), black, -0.06 + ear * 0.055, H + 0.45, D - 0.04);
          ball(g, 0.016, flame, -0.06 + ear * 0.034, H + 0.37, D + 0.046);
        }
        const tail = put(
          g,
          new T.TorusGeometry(0.12, 0.022, 10, 24, Math.PI * 1.1),
          black,
          0.27,
          H + 0.13,
          D - 0.1
        );
        tail.rotation.z = -1.7;
        for (const side of [-1, 1]) {
          for (const [a, h, pz] of [
            [1.86, 0.85, 0.35],
            [2.02, 0.55, 0.55],
            [2.12, 1.15, 0.3],
          ]) {
            cyl(g, 0.05, 0.055, h, cream, side * a, h / 2, pz, 20);
            const f = ball(g, 0.03, flame, side * a, h + 0.06, pz);
            f.scale.y = 1.9;
            f.castShadow = false;
          }
        }
      },
      (g) => {
        const red = mat('#bf5320');
        const white = mat('#fff', { roughness: 0.4 });
        ball(g, 0.2, mat('#8f4320'), 0, H + 0.27, D / 2);
        const ring = put(
          g,
          new T.TorusGeometry(0.33, 0.022, 8, 56),
          mat('#f0bd6a'),
          0,
          H + 0.27,
          D / 2
        );
        ring.rotation.set(1.25, 0.25, 0);
        const pts = [
          [0, 0],
          [0.13, 0],
          [0.19, 0.35],
          [0.18, 0.75],
          [0.11, 1.08],
          [0, 1.3],
        ].map((p) => new T.Vector2(p[0], p[1]));
        put(
          g,
          new T.LatheGeometry(new T.SplineCurve(pts).getPoints(30), 40),
          white,
          1.98,
          0.28,
          0.55
        );
        put(g, new T.ConeGeometry(0.125, 0.34, 32), red, 1.98, 1.5, 0.55);
        for (let i = 0; i < 3; i++) {
          const a = i * 2.1 + 0.5;
          const fin = box(
            g,
            0.17,
            0.4,
            0.03,
            red,
            1.98 + Math.cos(a) * 0.2,
            0.34,
            0.55 + Math.sin(a) * 0.2
          );
          fin.rotation.y = -a;
        }
        put(g, new T.TorusGeometry(0.07, 0.02, 10, 28), red, 1.98, 0.98, 0.735);
        ball(g, 0.062, mat('#6e361d'), 1.98, 0.98, 0.69);
        for (const [a, h, q, pz] of [
          [-1.94, 0.72, 0.23, 0.4],
          [-2.08, 0.36, 0.14, 0.68],
        ]) {
          cyl(g, q * 0.22, q * 0.34, h, cream, a, h / 2, pz);
          put(g, new T.SphereGeometry(q, 32, 16, 0, 7, 0, Math.PI / 2), red, a, h - 0.02, pz);
          for (const [u, v] of [
            [-0.5, 0.5],
            [0.1, 0.75],
            [0.55, 0.35],
            [0, 0.25],
          ]) {
            const n = new T.Vector3(u, v, 0.75).normalize().multiplyScalar(q);
            ball(g, q * 0.13, white, a + n.x, h - 0.02 + n.y, pz + n.z);
          }
        }
      },
      (g) => {
        const steel = mat('#fbf5dd');
        const red = mat('#b8481a');
        ball(g, 0.07, red, 0, H + 0.28, D / 2);
        for (const a of [0, 1.05, -1.05]) {
          const orbit = put(g, new T.TorusGeometry(0.27, 0.011, 8, 56), steel, 0, H + 0.28, D / 2);
          orbit.scale.y = 0.38;
          orbit.rotation.z = a;
        }
        const wood = mat('#6b3a17');
        const globe = tex(
          can(512, 256, (ctx) => {
            ctx.fillStyle = '#a86f3a';
            ctx.fillRect(0, 0, 512, 256);
            ctx.fillStyle = '#f3e1ba';
            const lands: Array<[number, number, number, number, number]> = [
              [90, 80, 44, 32, 0.4],
              [130, 165, 24, 46, -0.3],
              [265, 75, 40, 28, 0],
              [275, 145, 32, 48, 0.2],
              [370, 80, 66, 36, 0.1],
              [430, 175, 30, 18, 0],
              [10, 90, 26, 24, 0],
            ];
            for (const [a, b, c, d, r] of lands) {
              ctx.beginPath();
              ctx.ellipse(a, b, c, d, r, 0, 7);
              ctx.fill();
            }
          })
        );
        ball(g, 0.25, mat('#fff', { map: globe, roughness: 0.4 }), -1.98, 1.02, 0.5).rotation.y =
          -1.2;
        const arc = put(
          g,
          new T.TorusGeometry(0.285, 0.014, 8, 40, Math.PI),
          wood,
          -1.98,
          1.02,
          0.5
        );
        arc.rotation.z = Math.PI / 2 + 0.35;
        cyl(g, 0.025, 0.04, 0.72, wood, -1.98, 0.37, 0.5);
        cyl(g, 0.18, 0.2, 0.05, wood, -1.98, 0.025, 0.5);
        ['#8a5a30', '#e0a040', '#c4502b', '#fbf5dd', '#5a2e1a', '#8a5a30'].forEach((col, i) => {
          box(g, 0.4 - 0.02 * (i % 3), 0.09, 0.3, mat(col), 1.98, 0.045 + i * 0.09, 0.45).rotation.y =
            ((i % 3) - 1) * 0.14;
        });
        ball(g, 0.085, red, 1.98, 0.62, 0.45);
        cyl(g, 0.007, 0.007, 0.07, wood, 1.98, 0.72, 0.45);
      },
      (g) => {
        const red = mat('#b8501a');
        const white = mat('#fff');
        const count = 10;
        const stripeW = 3.5 / count;
        for (let i = 0; i < count; i++) {
          const m = i % 2 ? white : red;
          const sx = -1.75 + stripeW * (i + 0.5);
          const a = box(g, stripeW, 0.035, 0.52, m, sx, H + 0.2, D / 2 + 0.16);
          a.rotation.x = 0.62;
          const e = put(
            g,
            new T.CylinderGeometry(stripeW / 2, stripeW / 2, 0.03, 28, 1, false, -Math.PI / 2, Math.PI),
            m,
            sx,
            H + 0.055,
            D / 2 + 0.37
          );
          e.rotation.x = Math.PI / 2;
        }
        const yel = mat('#f0bd6a');
        cyl(g, 0.12, 0.12, 1.35, yel, 1.98, 0.93, 0.45, 6);
        cyl(g, 0.12, 0.012, 0.28, mat('#f3cf9e'), 1.98, 0.14, 0.45, 6);
        cyl(g, 0.122, 0.122, 0.1, mat('#c9ced6'), 1.98, 1.65, 0.45);
        cyl(g, 0.115, 0.12, 0.15, mat('#a8542f'), 1.98, 1.77, 0.45);
        const potMat = mat('#7a4426', { roughness: 0.35 });
        cyl(g, 0.22, 0.22, 0.05, mat('#c98a4b'), -1.98, 0.62, 0.5);
        for (const a of [0.6, 2.7, 4.7]) {
          cyl(
            g,
            0.02,
            0.02,
            0.6,
            mat('#c98a4b'),
            -1.98 + Math.cos(a) * 0.15,
            0.3,
            0.5 + Math.sin(a) * 0.13
          );
        }
        cyl(g, 0.2, 0.19, 0.27, potMat, -1.98, 0.78, 0.5);
        cyl(g, 0.21, 0.21, 0.025, white, -1.98, 0.925, 0.5);
        ball(g, 0.03, red, -1.98, 0.96, 0.5);
        for (const s of [-1, 1]) {
          box(g, 0.07, 0.03, 0.06, white, -1.98 + s * 0.22, 0.84, 0.5);
        }
      },
    ];

    const feats: any[] = [];
    const hits: any[] = [];
    const plates: any[] = [];
    const walls: any[] = [];

    const groups = shelves.map((shelf, i) => {
      const g = new T.Group();
      const th = shelf.theme;
      const wood = mat(th.wood, { roughness: 0.55 });
      sc.add(g);

      const wm = mat('#fff', {
        map: tex(
          can(1021, 977, (ctx) => {
            ctx.fillStyle = th.wall;
            ctx.fillRect(0, 0, 1021, 977);
            wallArt[i](ctx);
          })
        ),
      });
      walls.push(wm);
      put(g, new T.PlaneGeometry(SP, 4.4), wm, 0, 2.2, 0).castShadow = false;

      const fl = put(g, new T.PlaneGeometry(SP, 9), mat(th.floor), 0, 0, 4.5);
      fl.rotation.x = -Math.PI / 2;
      fl.castShadow = false;

      const ru = put(g, new T.CircleGeometry(1.4, 64), mat(th.rug, { roughness: 1 }), 0, 0.006, 1.5);
      ru.rotation.x = -Math.PI / 2;
      ru.scale.y = 0.6;
      ru.castShadow = false;

      box(g, 0.14, 4.4, 0.12, cream, -SP / 2, 2.2, 0.06);
      box(g, 0.14, 0.02, 9, cream, -SP / 2, 0.005, 4.5);

      box(g, W, H, 0.03, mat(th.back), 0, H / 2, 0.03);
      for (const s of [-1, 1]) {
        box(g, 0.09, H, D + 0.02, wood, s * (W / 2 + 0.02), H / 2, D / 2);
      }
      box(g, W, 0.3, D, wood, 0, TOP + 0.15, D / 2);
      box(g, W, R0, D - 0.03, wood, 0, R0 / 2, D / 2 - 0.02);

      const sign = put(
        g,
        new T.PlaneGeometry(2.24, 0.28),
        mat('#fff', {
          transparent: true,
          map: tex(
            can(1024, 128, (ctx) => {
              ctx.fillStyle = th.sign;
              ctx.font = '700 98px "Libre Baskerville", Georgia, serif';
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillText(shelf.name, 512, 68);
            })
          ),
        }),
        0,
        TOP + 0.15,
        D + 0.006
      );
      sign.castShadow = false;
      props[i](g);
      return g;
    });

    genres.forEach((genre, gi) => {
      const parent = groups[genre.shelfIndex];
      const th = shelves[genre.shelfIndex].theme;
      const shelfY = R0 + (2 - genre.rowIndex) * RH;
      const rng = createSeededRng(gi * 31 + 7);
      const baseY = shelfY + TH / 2;
      const inner = W - 0.2;
      const fillers: Array<{ x: number; y: number; w: number; h: number; c: string }> = [];

      const items = genre.books.map((book, k) => {
        const face = k === genre.rowIndex || k === (genre.rowIndex + 3) % 6;
        return { book, face, w: face ? 0.45 : 0.1 };
      });

      const packs: Array<Array<{ w: number; book?: CatalogBook; face?: boolean; gap?: number }>> =
        Array.from({ length: 7 }, () => []);
      let used = items.reduce((sum, item) => sum + item.w, 0);

      while (true) {
        const w = 0.055 + rng() * 0.035;
        if (used + w > inner - 0.36) {
          break;
        }
        packs[Math.floor(rng() * 7)].push({ w });
        used += w;
      }

      const gap = (inner - used) / 3;
      const ga = 1 + Math.floor(rng() * 2);
      const gb = 4 + Math.floor(rng() * 2);
      const order: Array<{ w: number; book?: CatalogBook; face?: boolean; gap?: number }> = [];

      packs.forEach((pack, idx) => {
        order.push(...pack);
        if (idx === ga || idx === gb) {
          order.push({ gap: 1, w: gap });
        }
        if (items[idx]) {
          order.push(items[idx]);
        }
      });

      let cursorX = -inner / 2 + gap / 2;
      for (const it of order) {
        const mx = cursorX + it.w / 2;
        cursorX += it.w;
        if (it.gap) {
          continue;
        }
        if (it.book) {
          const h = it.face ? 0.57 : 0.54;
          const w = it.face ? 0.395 : 0.094;
          const d = it.face ? 0.05 : 0.26;
          const colMat = mat(genre.palette[it.book.indexInGenre % 4]);
          const coverTex = tex(
            it.face
              ? createBookCoverCanvas(it.book, genre.palette)
              : createBookSpineCanvas(it.book, genre.palette)
          );
          const mesh = put(
            parent,
            geo,
            [
              it.face ? page : colMat,
              colMat,
              page,
              colMat,
              mat('#fff', { map: coverTex, roughness: 0.55 }),
              colMat,
            ],
            mx,
            baseY + h / 2,
            0
          );
          const posZ = it.face ? D - 0.07 : D - 0.02 - d / 2;
          mesh.scale.set(w, h, d);
          mesh.position.z = posZ;
          if (it.face) {
            mesh.rotation.x = -0.07;
          }
          mesh.userData = { book: it.book, gi, z: posZ, pull: it.face ? 0.04 : 0.06 };
          feats.push(mesh);
        } else {
          const h = 0.42 + Math.floor(rng() * 3) * 0.05;
          fillers.push({
            x: mx,
            y: baseY + h / 2,
            w: it.w - 0.004,
            h,
            c: genre.palette[Math.floor(rng() * 4)],
          });
        }
      }

      const instanced = new T.InstancedMesh(
        geo,
        [plain, plain, plain, plain, band, plain],
        fillers.length
      );
      const color = new T.Color();
      instanced.castShadow = instanced.receiveShadow = true;
      fillers.forEach((f, idx) => {
        dummy.position.set(f.x, f.y, D - 0.17);
        dummy.scale.set(f.w, f.h, 0.23);
        dummy.updateMatrix();
        instanced.setMatrixAt(idx, dummy.matrix);
        instanced.setColorAt(idx, color.set(f.c));
      });
      parent.add(instanced);

      box(parent, W, TH, D, mat(th.wood, { roughness: 0.55 }), 0, shelfY, D / 2);

      const off = plate(genre.name, th.tag, '#fff');
      const pl = put(
        parent,
        new T.PlaneGeometry(1.02, 0.17),
        mat('#fff', { map: off, roughness: 0.4 }),
        0,
        shelfY - 0.035,
        D + 0.07
      );
      pl.userData = { off, on: plate(genre.name, '#fff', th.tag) };
      plates.push(pl);

      const hit = put(
        parent,
        new T.BoxGeometry(W, RH, 0.1),
        new T.MeshBasicMaterial({ visible: false }),
        0,
        shelfY + RH / 2 - TH / 2,
        D + 0.02,
        false
      );
      hit.userData = { gi };
      hits.push(hit);
    });

    const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
    const tan = Math.tan((25 * Math.PI) / 180);
    let sel = this.bookService.selectedGenreIndex();
    let x = genres[sel].shelfIndex * SP;
    let tx = x;
    let y = EYE;
    let ty = y;
    let z = 5;
    let near = 0;
    let far = 4.6;
    let ax = 0;
    let ay = 0;
    let tax = 0;
    let tay = 0;
    let vis = true;
    let last = 0;
    let rafId = 0;
    let cur: number | null = null;
    let hov = -1;
    let hovB: any = null;
    let focus = true;
    let drag: {
      x: number;
      y: number;
      tx: number;
      moved: number;
      v: number;
      px: number;
      t: number;
    } | null = null;

    const at = () => Math.round(tx / SP);
    const closest = (targetShelf: number) => {
      const a = at();
      let d = mod(targetShelf - a);
      if (d > N / 2) {
        d -= N;
      }
      return a + d;
    };

    const around = (c: number) => {
      cur = c;
      groups.forEach((grp, i) => {
        let d = mod(i - c);
        if (d > N / 2) {
          d -= N;
        }
        grp.position.x = (c + d) * SP;
      });
      sun.position.set(c * SP - 2.4, 6.4, 6);
      sun.target.position.set(c * SP, 1, 0);
      sun.target.updateMatrixWorld();
      ren.shadowMap.needsUpdate = true;

      const idx = mod(c);
      const t = shelves[idx].theme;
      const st = document.documentElement.style;
      st.setProperty('--wall', `light-dark(${t.wall}, ${t.night})`);
      st.setProperty('--wallink', `light-dark(${t.ink}, ${t.inkN})`);
    };

    const ray = new T.Raycaster();
    const pt = new T.Vector2();

    const aim = () => {
      far = Math.max(3.72 / 2 / tan, 3.5 / 2 / tan / cam.aspect) + D;
      const g = genres[sel];
      near = focus && mod(at()) === g.shelfIndex ? 1 : 0;
      ty = near ? EYE + (R0 + (2 - g.rowIndex) * RH + 0.35 - EYE) * 0.3 : EYE;
    };

    const tick = (now: number) => {
      if (this.destroyed) {
        return;
      }
      const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
      last = now;
      const k = calm.matches ? 1 : 1 - Math.exp(-dt * 5.5);
      const x0 = x;
      const tz = near ? far * 0.95 : far;
      x += (tx - x) * k;
      y += (ty - y) * k;
      z += (tz - z) * k;
      ax += (tax - ax) * k;
      ay += (tay - ay) * k;
      const vel = calm.matches ? 0 : (x - x0) / dt;

      let moving =
        Math.abs(tx - x) +
          Math.abs(ty - y) +
          Math.abs(tz - z) +
          Math.abs(tax - ax) +
          Math.abs(tay - ay) >
        0.002;
      let shadowDirty = false;

      for (const o of feats) {
        const u = o.userData;
        const targetZ =
          u.z + (u.gi === sel ? u.pull : 0) + (o === hovB && u.gi === sel ? 0.04 : 0);
        const diff = targetZ - o.position.z;
        if (Math.abs(diff) > 0.0008) {
          o.position.z += diff * (calm.matches ? 1 : 1 - Math.exp(-dt * 9));
          moving = shadowDirty = true;
        }
      }
      if (shadowDirty) {
        ren.shadowMap.needsUpdate = true;
      }

      const c = Math.round(x / SP);
      if (c !== cur) {
        around(c);
      }

      cam.position.set(x + ax * 0.18, y + Math.sin(x * 4.2) * 0.022 * Math.min(1, Math.abs(vel)), z);
      cam.lookAt(x + ax * 0.5 + T.MathUtils.clamp(vel * 0.13, -0.7, 0.7), y - ay * 0.2, 0);
      ren.render(sc, cam);

      rafId = (moving || drag) && vis ? requestAnimationFrame(tick) : 0;
    };

    const wake = () => {
      if (!rafId && vis && !this.destroyed) {
        last = performance.now();
        rafId = requestAnimationFrame(tick);
      }
    };

    const lit = () => {
      plates.forEach((p, i) => {
        const m = i === sel || i === hov ? p.userData.on : p.userData.off;
        if (p.material.map !== m) {
          p.material.map = m;
        }
      });
    };

    const walk = (targetPosIndex: number) => {
      tx = targetPosIndex * SP;
      const shelfIdx = mod(targetPosIndex);
      if (genres[sel].shelfIndex !== shelfIdx) {
        const nextGenre = this.bookService.getRememberedGenreForShelf(shelfIdx);
        this.bookService.selectGenre(nextGenre, false, false);
      } else {
        focus = true;
        aim();
        wake();
      }
    };

    const pick = (e: PointerEvent) => {
      const r = cv.getBoundingClientRect();
      pt.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(pt, cam);
      const f = ray.intersectObjects(feats)[0];
      const h = ray.intersectObjects(hits)[0];
      return {
        b: f?.object ?? null,
        gi: h ? (h.object.userData.gi as number) : f ? (f.object.userData.gi as number) : -1,
      };
    };

    const free = () => {
      near = 0;
      ty = EYE;
    };

    const updateTip = (e: PointerEvent, rect: DOMRect, picked: { b: any; gi: number }) => {
      if (picked.gi < 0) {
        this.tooltip.set(null);
        return;
      }
      const book: CatalogBook | null =
        picked.gi === sel && picked.b?.userData.gi === sel ? picked.b.userData.book : null;

      const title = book ? book.title : genres[picked.gi].name;
      const subtitle = book
        ? `${book.author}, ${formatEuro(book.purchasePrice)}. Clicca per aprire la scheda`
        : picked.gi === sel
          ? 'Clicca un titolo per aprirlo'
          : 'Clicca per scegliere questo genere';

      const tipEl = this.tipRef()?.nativeElement;
      const tipW = tipEl?.offsetWidth || 230;
      const tipH = tipEl?.offsetHeight || 56;
      const relX = e.clientX - rect.left;
      const relY = e.clientY - rect.top;

      this.tooltip.set({
        title,
        subtitle,
        x: Math.min(relX + 16, rect.width - tipW - 8),
        y: Math.max(8, relY - tipH - 12),
      });
    };

    cv.onpointerdown = (e: PointerEvent) => {
      if (e.button) {
        return;
      }
      this.tooltip.set(null);
      drag = {
        x: e.clientX,
        y: e.clientY,
        tx: x,
        moved: 0,
        v: 0,
        px: e.clientX,
        t: e.timeStamp,
      };
      cv.setPointerCapture(e.pointerId);
      wake();
    };

    cv.onpointermove = (e: PointerEvent) => {
      const r = cv.getBoundingClientRect();
      if (drag) {
        const dx = e.clientX - drag.x;
        drag.moved = Math.max(drag.moved, Math.hypot(dx, e.clientY - drag.y));
        if (drag.moved > 7) {
          cv.classList.add('drag');
          free();
          tx = drag.tx - ((dx * 2 * tan * (z - D)) / r.height) * 1.25;
          const dt = e.timeStamp - drag.t;
          if (dt > 0) {
            drag.v = 0.6 * drag.v + (0.4 * (e.clientX - drag.px)) / dt;
          }
          drag.px = e.clientX;
          drag.t = e.timeStamp;
        }
      } else if (e.pointerType === 'mouse') {
        tax = ((e.clientX - r.left) / r.width) * 2 - 1;
        tay = ((e.clientY - r.top) / r.height) * 2 - 1;
        const p = pick(e);
        cv.classList.toggle('point', p.gi >= 0);
        hov = p.gi;
        hovB = p.b;
        lit();
        updateTip(e, r, p);
      }
      wake();
    };

    cv.onpointerup = (e: PointerEvent) => {
      if (!drag) {
        return;
      }
      const d = drag;
      drag = null;
      cv.classList.remove('drag');
      if (d.moved > 7) {
        const c0 = Math.round(d.tx / SP);
        const dx = tx - d.tx;
        let c = at();
        if (c === c0 && (Math.abs(dx) > 0.5 || Math.abs(d.v) > 0.5)) {
          c = c0 + Math.sign(dx);
        }
        walk(c);
        return;
      }
      const p = pick(e);
      if (p.gi < 0) {
        return;
      }
      if (p.gi === sel && p.b && p.b.userData.gi === sel) {
        this.bookService.openPreview(p.b.userData.book as CatalogBook);
      } else {
        this.bookService.selectGenre(p.gi, true, true);
      }
    };

    cv.onpointercancel = () => {
      if (drag) {
        drag = null;
        cv.classList.remove('drag');
        walk(at());
      }
    };

    cv.onpointerleave = () => {
      this.tooltip.set(null);
      tax = 0;
      tay = 0;
      hov = -1;
      hovB = null;
      lit();
      wake();
    };

    let wheelTimer: ReturnType<typeof setTimeout> | null = null;
    const onWheel = (e: WheelEvent) => {
      const delta = e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX;
      if (Math.abs(delta) <= Math.abs(e.deltaY) && !e.shiftKey) {
        return;
      }
      e.preventDefault();
      free();
      tx += delta * 0.006;
      wake();
      if (wheelTimer) {
        clearTimeout(wheelTimer);
      }
      wheelTimer = setTimeout(() => walk(at()), 180);
    };
    cv.addEventListener('wheel', onWheel, { passive: false });

    const size = () => {
      const w = host.clientWidth;
      const h = host.clientHeight;
      if (!w || !h) {
        return;
      }
      ren.setSize(w, h, false);
      cam.aspect = w / h;
      cam.setViewOffset(w, h, 0, hud.offsetHeight > 70 ? 58 : 30, w, h);
      aim();
      if (!rafId) {
        z = near ? far * 0.95 : far;
      }
      ren.shadowMap.needsUpdate = true;
      wake();
    };

    const ro = new ResizeObserver(size);
    ro.observe(host);

    const io = new IntersectionObserver((entries) => {
      vis = entries[0]?.isIntersecting ?? true;
      if (vis) {
        wake();
      }
    });
    io.observe(host);

    const dq = window.matchMedia('(prefers-color-scheme: dark)');
    const applyLightingTheme = () => {
      const attr = document.documentElement.getAttribute('data-theme');
      const isNight = attr ? attr === 'dark' : dq.matches;
      hemi.intensity = isNight ? 1.15 : 1.9;
      sun.intensity = isNight ? 1.5 : 2;
      sun.color.set(isNight ? '#ffe2bd' : '#fff1d2');
      walls.forEach((w) => w.color.set(isNight ? '#94745c' : '#fff'));
      wake();
    };

    dq.addEventListener('change', applyLightingTheme);
    const mo = new MutationObserver(applyLightingTheme);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

    this.room = {
      step: (delta: number) => walk(at() + delta),
      select: (genreIndex: number, shouldWalk: boolean, shouldFocus: boolean) => {
        sel = genreIndex;
        if (shouldWalk) {
          tx = closest(genres[genreIndex].shelfIndex) * SP;
        }
        focus = shouldFocus;
        aim();
        lit();
        wake();
      },
    };

    applyLightingTheme();
    lit();
    size();

    this.destroyRef.onDestroy(() => {
      if (rafId) {
        cancelAnimationFrame(rafId);
      }
      if (wheelTimer) {
        clearTimeout(wheelTimer);
      }
      cv.removeEventListener('wheel', onWheel);
      ro.disconnect();
      io.disconnect();
      mo.disconnect();
      dq.removeEventListener('change', applyLightingTheme);
      ren.dispose();
    });
  }
}