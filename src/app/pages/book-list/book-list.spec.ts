import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { API_BASE_URL } from '../../core/config/api.config';
import { BookList } from './book-list';

describe('BookList', () => {
  let fixture: ComponentFixture<BookList>;
  let http: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [BookList],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();

    fixture = TestBed.createComponent(BookList);
    http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
  });

  function flushLookups() {
    http.expectOne(`${API_BASE_URL}/categories`).flush([]);
    http.expectOne(`${API_BASE_URL}/genres`).flush([]);
    http.expectOne(`${API_BASE_URL}/languages`).flush([]);
  }

  it('shows the books returned by the catalog', async () => {
    flushLookups();
    http.expectOne((r) => r.url === `${API_BASE_URL}/books`).flush({
      content: [
        {
          id: 1,
          title: 'Il nome della rosa',
          format: 'PHYSICAL',
          purchasePrice: 15.9,
          rentalPrice: 3.5,
          available: true,
          coverPath: null,
          authors: [{ id: 1, firstName: 'Umberto', lastName: 'Eco' }],
          genres: [],
        },
      ],
      page: { size: 12, number: 0, totalElements: 1, totalPages: 1 },
    });
    fixture.detectChanges();
    await fixture.whenStable();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Il nome della rosa');
    expect(text).toContain('Umberto Eco');
    expect(text).toContain('1 libro');
  });

  it('shows an error when the backend is down', async () => {
    flushLookups();
    http
      .expectOne((r) => r.url === `${API_BASE_URL}/books`)
      .flush(null, { status: 0, statusText: 'Unknown Error' });
    fixture.detectChanges();
    await fixture.whenStable();

    expect((fixture.nativeElement as HTMLElement).textContent).toContain('backend');
  });
});
