import { Injectable, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import type {
  BookFormat,
  CatalogBook,
  ReadingEvent,
  SearchSuggestions,
  ShelfCase,
  ShelfGenre,
  ShelfTheme,
} from '../../shared/models/shelf.model';

type RawGenreTuple = [name: string, lead: string, paletteCsv: string, booksRaw: string[]];
type RawShelfTuple = [shelfName: string, genres: RawGenreTuple[]];

const SHELF_THEMES: ShelfTheme[] = [
  {
    wall: '#e6cb9b',
    night: '#4a2c1a',
    ink: '#3a1c0e',
    inkN: '#f6e6cb',
    wood: '#6e361d',
    back: '#47200f',
    sign: '#f6d9a2',
    tag: '#b34d14',
    floor: '#c99a64',
    rug: '#8f4320',
  },
  {
    wall: '#54301f',
    night: '#2a150c',
    ink: '#fbeed6',
    inkN: '#fbeed6',
    wood: '#2b160d',
    back: '#150a05',
    sign: '#f09a45',
    tag: '#a8420f',
    floor: '#8a6444',
    rug: '#b34d14',
  },
  {
    wall: '#b07c45',
    night: '#573618',
    ink: '#2e160b',
    inkN: '#fbeed6',
    wood: '#f3e4c6',
    back: '#cfae7c',
    sign: '#6e361d',
    tag: '#b34d14',
    floor: '#d8ba8c',
    rug: '#6e361d',
  },
  {
    wall: '#74492a',
    night: '#3b2313',
    ink: '#fbeed6',
    inkN: '#fbeed6',
    wood: '#cf9556',
    back: '#8d5a2c',
    sign: '#3a1c0e',
    tag: '#5a2e1a',
    floor: '#dcc094',
    rug: '#b34d14',
  },
  {
    wall: '#de8d4b',
    night: '#6f3616',
    ink: '#2e160b',
    inkN: '#fbeed6',
    wood: '#fbefd8',
    back: '#e3c090',
    sign: '#a8420f',
    tag: '#a8420f',
    floor: '#ecd0a0',
    rug: '#6e361d',
  },
];

const RAW_CASES: RawShelfTuple[] = [
  [
    'Letteratura',
    [
      [
        'Classici',
        'Quelli che si rileggono e ogni volta dicono altro.',
        '#7a2f1c,#e0b060,#4a3524,#f3e3c3',
        [
          'La stanza delle bussole|Ottavia Brinzetti|1998|14|Un cartografo scopre che tutte le sue mappe portano alla stessa porta.',
          "Il conte senza ombrello|Corrado Pennalunga|1999|12|Un nobile orgoglioso affronta vent'anni di pioggia.",
          'Le sorelle di Valdinebbia|Amalia Sottovento|2001|15|Tre eredità, due segreti e una casa troppo grande.',
          'Memorie di un campanaro|Tullio Bracefreda|2000|11|Un paese raccontato da chi ne ha suonato tutte le ore.',
          "L'inverno dei Malaspada|Ines Malavoglio|2003|16|Una famiglia in rovina decide di dare un ultimo ballo.",
          'Il giardino in prestito|Elio Vastarossa|2002|13|Due vicini coltivano lo stesso orto senza parlarsi mai.',
        ],
      ],
      [
        'Romanzi italiani',
        'Scritti nella nostra lingua, ambientati dietro casa.',
        '#8a5a30,#d9752f,#f5e6c8,#54331f',
        [
          'Pane e tramontana|Nives Trambusti|2012|14|Un forno riapre e il paese ricomincia a litigare.',
          "Le chiavi di zia Ersilia|Bianca Fermaglio|2016|13|Ventisei chiavi, nessuna serratura e un'estate per capire.",
          "L'ultimo traghetto per Cala Muta|Remo Caldaquara|2019|15|Chi resta sull'isola deve raccontare perché.",
          "Condominio Primavera|Bianca Fermaglio|2021|12|Nove famiglie, un ascensore rotto e un'assemblea infinita.",
          "La maestra di Borgosasso|Nives Trambusti|2014|14|Una supplenza di tre giorni dura trent'anni.",
          'Vino rosso in bicicletta|Ivo Carteglia|2018|13|Due fratelli consegnano bottiglie e vecchi rancori.',
        ],
      ],
      [
        'Poesia',
        'Libri sottili che occupano molto spazio.',
        '#d9a27c,#f4dfc4,#6b3a2a,#fbf0dc',
        [
          'Sillabe di ruggine|Petra Lungofiume|2011|11|Versi trovati in un deposito di treni.',
          'Manuale del buio gentile|Mira Stellacci|2017|12|Quaranta poesie da leggere a luce spenta.',
          'Ortica e miele|Petra Lungofiume|2020|11|Ciò che punge e ciò che consola.',
          'Quaderno delle maree|Livia Tessiforte|2015|13|Un anno sulla riva, una pagina al giorno.',
          'Le nuvole a credito|Dario Quintalume|2013|10|Ironia e cielo coperto.',
          "Piccola grammatica dell'attesa|Mira Stellacci|2022|12|Poesie scritte nelle sale d'aspetto.",
        ],
      ],
    ],
  ],
  [
    'Brivido',
    [
      [
        'Gialli',
        'Un morto, qualche bugia, qualcuno che fa domande.',
        '#e3a33a,#33190d,#b9481c,#f7e4b8',
        [
          'Delitto al mercato coperto|Gualtiero Nebbiolini|2010|13|Il pescivendolo sapeva tutto, per questo non parla più.',
          'Il caso della vedova daltonica|Gualtiero Nebbiolini|2013|13|Un dettaglio rosso che lei giura fosse verde.',
          'Sette sedie vuote|Selma Ortigara|2018|14|Una cena, sette inviti, nessun ospite.',
          "L'orologiaio di via Storta|Gualtiero Nebbiolini|2016|13|Tutti gli orologi si fermano alla stessa ora.",
          'Chi ha spento il faro|Remo Caldaquara|2020|12|Una notte senza luce e una barca di troppo.',
          'La commissaria Trombetta|Selma Ortigara|2022|14|Prima indagine, primo errore, secondo cadavere.',
        ],
      ],
      [
        'Thriller',
        'Da iniziare solo se domani non ci si alza presto.',
        '#c2501e,#2b1810,#cbb08a,#f2e4cc',
        [
          'Codice Maestrale|Oreste Candelora|2017|15|Un meteorologo riceve previsioni che si avverano tutte.',
          'Dodici minuti|Selma Ortigara|2021|14|Il tempo fra la telefonata e lo sparo.',
          "La passeggera del 4B|Oreste Candelora|2019|14|Nessuno l'ha vista salire, tutti l'hanno vista scendere.",
          'Password: silenzio|Zeno Marzapani|2023|13|Un archivio si cancella da solo, un nome alla volta.',
          'Il secondo testimone|Oreste Candelora|2014|14|Il primo mentiva. Il secondo non esiste.',
          'Frequenza morta|Zeno Marzapani|2020|13|Una radio trasmette da una casa vuota.',
        ],
      ],
      [
        'Horror',
        'Meglio leggerli con la porta chiusa. O aperta?',
        '#4a2014,#d9822b,#1d0f08,#a33a1a',
        [
          'La cantina respira|Fosco Dentiverdi|2015|12|Comprare casa a quel prezzo era sospetto.',
          'Bambole di cera persa|Fosco Dentiverdi|2018|13|Un artigiano non ricorda di averle fatte.',
          "Il coro sotto il lago|Ines Malavoglio|2021|14|D'inverno, dal ghiaccio, si sente cantare.",
          'Dentro il muro|Fosco Dentiverdi|2012|11|Qualcuno bussa. Da dentro.',
          'Nonna Crisalide|Agata Pomarancio|2023|12|Ogni primavera torna più giovane.',
          "L'ospite delle tre e un quarto|Fosco Dentiverdi|2020|13|Puntuale, educato, morto da un secolo.",
        ],
      ],
    ],
  ],
  [
    'Altrove',
    [
      [
        'Fantascienza',
        'Futuri possibili, scritti per capire il presente.',
        '#b8672e,#f0a050,#3d2416,#ecdcbc',
        [
          'Orbita di cortesia|Zeno Marzapani|2016|15|Due astronavi bloccate dalle buone maniere.',
          "Il bibliotecario di Titano|Dario Quintalume|2019|14|L'ultimo libro di carta è su una luna ghiacciata.",
          'Ruggine su Marte Sud|Mira Stellacci|2014|13|Meccanici, polvere rossa e uno sciopero.',
          'Manuale per androidi timidi|Zeno Marzapani|2022|14|Un robot impara a chiedere scusa.',
          'La città che si piegava|Livia Tessiforte|2018|15|Strade che cambiano forma ogni notte.',
          'Domani è già passato|Dario Quintalume|2011|13|Una postina consegna lettere dal futuro.',
        ],
      ],
      [
        'Fantasy',
        "Mappe all'inizio, mondi interi subito dopo.",
        '#6e6134,#d9a441,#5c351d,#efe0be',
        [
          'La spada di Marzolina|Agata Pomarancio|2015|14|Una lama parlante con pessime idee.',
          "I nani non prendono l'ascensore|Ivo Carteglia|2020|13|Una miniera, una modernizzazione, una rivolta.",
          'Il regno delle soglie|Livia Tessiforte|2013|18|Ogni porta è un confine, ogni chiave una guerra.',
          'La strega contabile|Agata Pomarancio|2021|13|Gli incantesimi vanno fatturati.',
          'Drago a chilometro zero|Ivo Carteglia|2023|12|Alleva bestiario locale, con certificazione.',
          'Le rune di Passolargo|Livia Tessiforte|2017|17|Un alfabeto proibito riscrive le montagne.',
        ],
      ],
      [
        'Avventura',
        'Mari, foreste e piani andati storti.',
        '#946a35,#eeb45e,#b5491d,#f6e8cc',
        [
          'La mappa strappata due volte|Remo Caldaquara|2011|12|Due metà, tre cercatori, nessuna bussola.',
          'Il capitano Semprestorto|Remo Caldaquara|2015|12|Non ha mai raggiunto la destinazione giusta.',
          'Oltre il passo del Gufo|Elio Vastarossa|2018|13|Una spedizione di quattro persone e un mulo geniale.',
          'Corsari di acqua dolce|Remo Caldaquara|2022|12|La pirateria, sul lago, è questione di stile.',
          'Sabbia nelle tasche|Elio Vastarossa|2010|13|Un deserto attraversato per una scommessa.',
          'La giungla dietro la stazione|Nives Trambusti|2019|12|Due ragazzi trovano un sentiero che non finisce.',
        ],
      ],
    ],
  ],
  [
    'Sapere',
    [
      [
        'Storia',
        'Come siamo arrivati fin qui, in versione immaginaria.',
        '#704223,#d2a566,#47391f,#efdcb8',
        [
          "Breve storia del cucchiaio|Corrado Pennalunga|2014|16|Dall'osso all'acciaio, passando per la minestra.",
          'La repubblica di Pontevecchiolo|Tullio Bracefreda|2017|18|Uno Stato durato undici giorni.',
          "Mercanti, muli e monete|Tullio Bracefreda|2009|17|I commerci di una valle che non c'è.",
          "L'anno senza domeniche|Corrado Pennalunga|2020|15|Un calendario sbagliato e le sue conseguenze.",
          'Le guerre del formaggio|Tullio Bracefreda|2013|16|Tre assedi e una ricetta contesa.',
          'Archivio delle cose perdute|Amalia Sottovento|2022|17|Inventario ragionato di ciò che manca.',
        ],
      ],
      [
        'Scienza',
        'Domande semplici con risposte che non lo sono.',
        '#a35a26,#f5ead6,#e08a3c,#5b3a24',
        [
          'Perché il pane cade dal lato del burro|Dario Quintalume|2016|14|Fisica domestica per persone sfortunate.',
          'Il cervello in ciabatte|Livia Tessiforte|2021|15|Che cosa pensiamo quando non pensiamo.',
          'Lezioni di polvere|Dario Quintalume|2012|12|Un granello alla volta, fino alle stelle.',
          'Vita segreta dei licheni|Petra Lungofiume|2019|16|I vicini di casa più pazienti del mondo.',
          'Numeri che mordono|Dario Quintalume|2023|14|Matematica selvatica, spiegata con calma.',
          'Atlante dei rumori|Mira Stellacci|2018|18|Dal ronzio del frigo al tuono.',
        ],
      ],
      [
        'Filosofia',
        "Per chi risponde a una domanda con un'altra.",
        '#5a3826,#e2ad58,#ecdfc8,#33211a',
        [
          'Elogio della fila|Elio Vastarossa|2015|12|Aspettare il proprio turno come pratica morale.',
          'Dialoghi con un termosifone|Corrado Pennalunga|2019|11|Tiepido, ma fermo sulle sue posizioni.',
          'Etica del vicino di ombrellone|Elio Vastarossa|2022|12|Confini, sabbia e tolleranza.',
          'Il dubbio e la marmellata|Amalia Sottovento|2016|13|Due cose che si conservano bene.',
          'Trattato sul quasi|Ottavia Brinzetti|2013|14|Tutto ciò che è mancato di poco.',
          "Filosofia per mancini|Amalia Sottovento|2020|12|Il mondo visto dall'altro lato.",
        ],
      ],
    ],
  ],
  [
    'Figure e sapori',
    [
      [
        'Ragazzi',
        'Da leggere a otto anni, o di nuovo a quaranta.',
        '#e37d35,#f2c063,#8d5b34,#fdeed2',
        [
          'Il calzino astronauta|Agata Pomarancio|2017|10|Ecco dove finisce quello che manca.',
          'Gelsomina e il lupo vegetariano|Bianca Fermaglio|2014|11|Lui vuole solo la ricetta delle zucchine.',
          'La scuola sottosopra|Nives Trambusti|2020|11|I banchi sul soffitto e la maestra che plana.',
          'Tito non ha paura. Quasi|Agata Pomarancio|2022|10|Coraggio in dosi piccole.',
          "Il club dei nonni pirati|Bianca Fermaglio|2018|11|La merenda è alle cinque, l'arrembaggio alle sei.",
          'Una balena in vasca|Agata Pomarancio|2011|10|Il problema è spiegarlo alla mamma.',
        ],
      ],
      [
        'Fumetti',
        'Storie che si leggono anche guardando.',
        '#cc4e1a,#8a6a48,#efb044,#2a1710',
        [
          'Capitan Moka|Ivo Carteglia|2016|18|Salva il quartiere, ma solo dopo il caffè.',
          'Gatto Nebbia|Mira Stellacci|2019|20|Un investigatore a quattro zampe in una città umida.',
          'Le zie volanti|Bianca Fermaglio|2021|19|Superpoteri, borsette e consigli non richiesti.',
          'Robottino Ruspante|Zeno Marzapani|2013|17|Un automa cresce in una fattoria.',
          "Periferia Galattica|Ivo Carteglia|2023|21|L'ultimo autobus passa ogni cento anni.",
          'Lisca, pirata magrissima|Agata Pomarancio|2018|18|Pochi chili, molte bandiere.',
        ],
      ],
      [
        'Cucina',
        'Le pagine macchiate sono le migliori.',
        '#b5441d,#eda04a,#7d7038,#f9ebcf',
        [
          'Il brodo non mente|Ines Malavoglio|2015|24|Ricette lente per giornate corte.',
          'Cucina per un solo fornello|Bianca Fermaglio|2020|19|Ottanta piatti e nessuna scusa.',
          'Dolci che non lievitano|Ines Malavoglio|2018|22|E va benissimo così.',
          'La dispensa di Passolargo|Ivo Carteglia|2022|23|Conserve di un paese immaginario.',
          "Polenta, istruzioni per l'uso|Ines Malavoglio|2011|18|Mescolare, aspettare, litigare.",
          'Merende illegali|Nives Trambusti|2023|17|Da preparare quando nessuno guarda.',
        ],
      ],
    ],
  ],
];

const PUBLISHERS = ['Edizioni Lanternino', 'Moscardino Editore', 'Casa Tipografica Zefiro'];
const FORMAT_PATTERN = 'PEPAPP';
const FORMAT_MAP: Record<string, BookFormat> = {
  P: 'PHYSICAL',
  E: 'EBOOK',
  A: 'AUDIOBOOK',
};

export const FORMAT_LABELS: Record<BookFormat, string> = {
  PHYSICAL: 'Libro',
  EBOOK: 'Ebook',
  AUDIOBOOK: 'Audiolibro',
};

function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

@Injectable({
  providedIn: 'root',
})
export class BookService {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly isBrowser = isPlatformBrowser(this.platformId);

  readonly shelves: ShelfCase[];
  readonly genres: ShelfGenre[];
  readonly books: CatalogBook[];
  readonly authors: string[];

  readonly events: ReadingEvent[] = [
    {
      schedule: 'Martedì, 18.30',
      title: 'Gruppo di lettura',
      description:
        'Un romanzo al mese, scelto a votazione. Si può venire anche senza averlo finito.',
    },
    {
      schedule: 'Giovedì, 19.00',
      title: 'Giallo a voce alta',
      description: 'Leggiamo un caso fino al penultimo capitolo, poi ognuno accusa qualcuno.',
    },
    {
      schedule: 'Sabato, 10.30',
      title: 'Storie per piccoli',
      description:
        'Letture dai quattro agli otto anni, con fogli e matite per disegnare il finale.',
    },
  ];

  private readonly lastGenreByShelf = new Map<number, number>();

  /** Indice del genere attivo nella Home (0..14), di default 3 = "Gialli" */
  readonly selectedGenreIndex = signal<number>(3);

  /** Segnale incrementato quando l'utente sceglie esplicitamente uno scaffale o genere */
  readonly walkTrigger = signal<{ genreIndex: number; walk: boolean; focus: boolean }>({
    genreIndex: 3,
    walk: false,
    focus: true,
  });

  /** Libro attualmente aperto nell'anteprima rapida (modale) */
  readonly previewBook = signal<CatalogBook | null>(null);

  readonly selectedGenre = computed<ShelfGenre>(() => this.genres[this.selectedGenreIndex()]);
  readonly selectedShelf = computed<ShelfCase>(() => this.shelves[this.selectedGenre().shelfIndex]);

  constructor() {
    const shelves: ShelfCase[] = [];
    const genres: ShelfGenre[] = [];
    const books: CatalogBook[] = [];
    const authorSet = new Set<string>();

    RAW_CASES.forEach(([shelfName, rawGenres], shelfIndex) => {
      const shelfGenres: ShelfGenre[] = [];

      rawGenres.forEach(([genreName, lead, paletteCsv, rawBooks], rowIndex) => {
        const genreIndex = genres.length;
        const palette = paletteCsv.split(',');

        const genreBooks: CatalogBook[] = rawBooks.map((entry, k) => {
          const [title, author, year, rawPrice, description] = entry.split('|');
          const globalIndex = genreIndex * 6 + k;
          const basePrice = Number(rawPrice) + 0.5;
          const code = FORMAT_PATTERN[(k + genreIndex) % 6];
          const format = FORMAT_MAP[code];
          const purchasePrice =
            code === 'P' ? basePrice : Math.round(basePrice * 0.6 * 2) / 2;
          const rentalPrice = Math.round(basePrice * 0.5) / 2;

          authorSet.add(author);

          const book: CatalogBook = {
            id: globalIndex + 1,
            isbn: '000' + String(1_000_000_000 + globalIndex * 7919),
            title,
            author,
            year,
            description,
            format,
            publisher: PUBLISHERS[globalIndex % PUBLISHERS.length],
            language: 'Italiano',
            pageCount: code === 'A' ? null : 96 + ((globalIndex * 37) % 420),
            durationMinutes: code === 'A' ? 180 + ((globalIndex * 29) % 500) : null,
            purchasePrice,
            rentalPrice,
            availableCopies:
              code === 'P' ? (globalIndex % 11 === 6 ? 0 : 2 + (globalIndex % 7)) : null,
            genreIndex,
            genreName,
            shelfIndex,
            shelfName,
            indexInGenre: k,
          };

          books.push(book);
          return book;
        });

        const genre: ShelfGenre = {
          index: genreIndex,
          shelfIndex,
          rowIndex,
          name: genreName,
          lead,
          palette,
          books: genreBooks,
        };

        genres.push(genre);
        shelfGenres.push(genre);
      });

      shelves.push({
        index: shelfIndex,
        name: shelfName,
        theme: SHELF_THEMES[shelfIndex],
        genres: shelfGenres,
      });
    });

    this.shelves = shelves;
    this.genres = genres;
    this.books = books;
    this.authors = [...authorSet].sort((a, b) => a.localeCompare(b, 'it'));

    if (this.isBrowser) {
      try {
        const saved = Number(window.localStorage.getItem('ocraGenere'));
        if (!Number.isNaN(saved) && saved >= 0 && saved < this.genres.length) {
          this.selectedGenreIndex.set(saved);
          this.lastGenreByShelf.set(this.genres[saved].shelfIndex, saved);
        }
      } catch {
        // Ignora errori di accesso a localStorage
      }
    }
  }

  selectGenre(genreIndex: number, walk = true, focus = true): void {
    const safeIndex = Math.min(this.genres.length - 1, Math.max(0, genreIndex));
    const genre = this.genres[safeIndex];
    this.lastGenreByShelf.set(genre.shelfIndex, safeIndex);
    this.selectedGenreIndex.set(safeIndex);
    this.walkTrigger.set({ genreIndex: safeIndex, walk, focus });

    if (this.isBrowser) {
      try {
        window.localStorage.setItem('ocraGenere', String(safeIndex));
      } catch {
        // Ignora errori di salvataggio
      }
    }
  }

  selectShelf(shelfIndex: number, walk = true, focus = false): void {
    const n = this.shelves.length;
    const wrapped = ((shelfIndex % n) + n) % n;
    const remembered = this.lastGenreByShelf.get(wrapped) ?? wrapped * 3;
    this.selectGenre(remembered, walk, focus);
  }

  getRememberedGenreForShelf(shelfIndex: number): number {
    const n = this.shelves.length;
    const wrapped = ((shelfIndex % n) + n) % n;
    return this.lastGenreByShelf.get(wrapped) ?? wrapped * 3;
  }

  selectGenreByName(name: string): void {
    const found = this.genres.find((g) => g.name.toLowerCase() === name.toLowerCase());
    if (found) {
      this.selectGenre(found.index, true, true);
    }
  }

  openPreview(book: CatalogBook): void {
    this.previewBook.set(book);
  }

  closePreview(): void {
    this.previewBook.set(null);
  }

  getBookById(id: number): CatalogBook | undefined {
    return this.books.find((book) => book.id === id);
  }

  getFormatLabel(format: BookFormat): string {
    return FORMAT_LABELS[format];
  }

  getSuggestions(rawQuery: string): SearchSuggestions {
    const query = normalizeText(rawQuery.trim());
    if (!query) {
      return { genres: [], authors: [], books: [], total: 0 };
    }

    const tokens = query.split(/[^a-z0-9]+/).filter(Boolean);
    const matchingGenres = this.genres
      .filter((g) => normalizeText(g.name).startsWith(query))
      .map((g) => g.name)
      .slice(0, 3);

    const matchingAuthors = this.authors
      .filter((author) => {
        const norm = normalizeText(author);
        return norm.startsWith(query) || norm.split(/\s+/).some((part) => part.startsWith(query));
      })
      .slice(0, 3);

    const matchingBooks = this.books.filter((book) => {
      const haystack = normalizeText(
        `${book.title} ${book.author} ${book.genreName} ${book.shelfName}`
      );
      return tokens.every((token) => haystack.includes(token));
    });

    return {
      genres: matchingGenres,
      authors: matchingAuthors,
      books: matchingBooks.slice(0, 4),
      total: matchingBooks.length,
    };
  }
}