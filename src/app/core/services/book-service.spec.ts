import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { API_BASE_URL } from '../config/api.config';
import { BookService } from './book-service';

describe('BookService', () => {
  let service: BookService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(BookService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('search sends only the filters that are set', () => {
    service.search({ q: 'dune', format: 'EBOOK', categoryId: undefined, page: 0 }).subscribe();

    const req = http.expectOne((r) => r.url === `${API_BASE_URL}/books`);
    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('q')).toBe('dune');
    expect(req.request.params.get('format')).toBe('EBOOK');
    expect(req.request.params.get('page')).toBe('0');
    expect(req.request.params.has('categoryId')).toBe(false);
    req.flush({ content: [], page: { size: 12, number: 0, totalElements: 0, totalPages: 0 } });
  });

  it('getById calls the book detail', () => {
    service.getById(7).subscribe();
    http.expectOne(`${API_BASE_URL}/books/7`).flush({});
  });

  it('coverUrl points to the backend image endpoint', () => {
    expect(service.coverUrl({ coverPath: 'covers/1984.jpg' })).toBe(
      `${API_BASE_URL}/images/covers/1984.jpg`,
    );
    expect(service.coverUrl({ coverPath: null })).toBeNull();
  });
});