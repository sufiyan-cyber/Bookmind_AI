"""
Selenium web scraper for books.toscrape.com.

Supports two scraping modes:
  1. Category mode  — scrape specific genre categories filtered by name
                      (Travel, Mystery, Romance, etc.)
  2. Main mode      — scrape the main catalogue pages (fallback / unfiltered)

Genre is now extracted DIRECTLY from the page breadcrumb, so no AI genre
classification is needed.  Author is left as 'Unknown' here; ai_insights
will call generate_author() which uses Gemini to make a plausible name.

Uses webdriver-manager to auto-manage ChromeDriver installation.
"""

import os
import sys
import time
import logging
import django

# ---------------------------------------------------------------------------
# Django setup — allows this module to be run standalone or imported
# ---------------------------------------------------------------------------

PROJECT_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if PROJECT_ROOT not in sys.path:
    sys.path.insert(0, PROJECT_ROOT)

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'core.settings')
django.setup()

from selenium import webdriver
from selenium.webdriver.chrome.service import Service
from selenium.webdriver.chrome.options import Options
from selenium.webdriver.common.by import By
from selenium.webdriver.support.ui import WebDriverWait
from selenium.webdriver.support import expected_conditions as EC
from selenium.common.exceptions import (
    TimeoutException, NoSuchElementException, WebDriverException,
)
from webdriver_manager.chrome import ChromeDriverManager

from books.models import Book
from books.ai_insights import generate_all_insights

logger = logging.getLogger(__name__)

BASE_URL = "https://books.toscrape.com"

RATING_MAP = {
    'one': 1, 'two': 2, 'three': 3, 'four': 4, 'five': 5,
}

# These are top-level site section names, not meaningful genres — ignore them
GENERIC_GENRES = {'books', 'default', 'all', 'catalogue', ''}

# ---------------------------------------------------------------------------
# Full category list — display name → URL slug used by books.toscrape.com
# ---------------------------------------------------------------------------

CATEGORIES = {
    'Travel':              'travel_2',
    'Mystery':             'mystery_3',
    'Historical Fiction':  'historical-fiction_4',
    'Sequential Art':      'sequential-art_5',
    'Classics':            'classics_6',
    'Philosophy':          'philosophy_7',
    'Romance':             'romance_8',
    "Women's Fiction":     'womens-fiction_9',
    'Fiction':             'fiction_10',
    "Children's":          'childrens_11',
    'Religion':            'religion_12',
    'Nonfiction':          'nonfiction_13',
    'Music':               'music_14',
    'Science Fiction':     'science-fiction_15',
    'Sports and Games':    'sports-and-games_16',
    'Fantasy':             'fantasy_19',
    'New Adult':           'new-adult_20',
    'Young Adult':         'young-adult_21',
    'Science':             'science_22',
    'Poetry':              'poetry_23',
    'Sports':              'sports_24',
    'Historical':          'historical_25',
    'Horror':              'horror_26',
    'Humor':               'humor_28',
    'Business':            'business_29',
    'Self Help':           'self-help_30',
    'Biography':           'biography-and-autobiography_31',
    'Food and Drink':      'food-and-drink_32',
    'Thriller':            'thriller_34',
    'Short Stories':       'short-stories_35',
    'Suspense':            'suspense_36',
    'Contemporary':        'contemporary_38',
    'Spirituality':        'spirituality_39',
    'Adult Fiction':       'adult-fiction_41',
    'Parenting':           'parenting_42',
    'Autobiography':       'autobiography_43',
    'Psychology':          'psychology_44',
    'Art':                 'art_45',
    'Paranormal':          'paranormal_46',
    'Health':              'health_47',
    'Crime':               'crime_51',
    'Erotica':             'erotica_52',
}


# ---------------------------------------------------------------------------
# WebDriver factory
# ---------------------------------------------------------------------------

def create_driver():
    """
    Create and configure a headless Chrome WebDriver instance.

    Returns a configured Chrome WebDriver instance.
    """
    opts = Options()
    opts.add_argument('--headless')
    opts.add_argument('--no-sandbox')
    opts.add_argument('--disable-dev-shm-usage')
    opts.add_argument('--disable-gpu')
    opts.add_argument('--window-size=1920,1080')
    opts.add_argument(
        '--user-agent=Mozilla/5.0 (Windows NT 10.0; Win64; x64) '
        'AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
    )
    service = Service(ChromeDriverManager().install())
    driver = webdriver.Chrome(service=service, options=opts)
    driver.implicitly_wait(10)
    return driver


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def parse_rating(rating_class: str) -> int:
    """Convert a word-based star-rating CSS class string to an integer 1-5."""
    try:
        word = rating_class.split()[-1].lower()
        return RATING_MAP.get(word, 0)
    except (IndexError, AttributeError):
        return 0


def _category_url(slug: str, page: int) -> str:
    """
    Build the URL for a category page.

    Page 1 → index.html, subsequent pages → page-N.html
    """
    base = f"{BASE_URL}/catalogue/category/books/{slug}"
    if page == 1:
        return f"{base}/index.html"
    return f"{base}/page-{page}.html"


# ---------------------------------------------------------------------------
# Book detail scraper (single book page)
# ---------------------------------------------------------------------------

def scrape_book_detail(driver, book_url: str) -> dict:
    """
    Navigate to a book's detail page and extract description + genre.

    Genre is extracted from the breadcrumb (li[1] = category link).
    Author is always returned as 'Unknown' because books.toscrape.com is a
    demo site with no real author data — Gemini will generate one later.

    Args:
        driver:   Selenium WebDriver instance.
        book_url: Absolute URL to the book detail page.

    Returns:
        Dict with keys: 'description', 'genre'.
    """
    detail = {'description': '', 'genre': None}

    try:
        driver.get(book_url)
        WebDriverWait(driver, 10).until(
            EC.presence_of_element_located((By.CSS_SELECTOR, 'article.product_page'))
        )

        # --- Description ---
        try:
            desc_el = driver.find_element(By.CSS_SELECTOR, '#product_description ~ p')
            detail['description'] = desc_el.text.strip()
        except NoSuchElementException:
            logger.warning(f"No description at {book_url}")

        # --- Genre from breadcrumb ---
        # Breadcrumb structure: Home > Category > Book Title
        # li[0] = Home, li[1] = Category (what we want), li[2] = this book
        try:
            breadcrumb_items = driver.find_elements(By.CSS_SELECTOR, 'ul.breadcrumb li')
            if len(breadcrumb_items) >= 3:
                cat_link = breadcrumb_items[1].find_element(By.TAG_NAME, 'a')
                genre_text = cat_link.text.strip()
                # Reject site top-level labels like "Books" or "Default"
                if genre_text and genre_text.lower() not in GENERIC_GENRES:
                    detail['genre'] = genre_text
        except NoSuchElementException:
            pass

    except TimeoutException:
        logger.error(f"Timeout loading book detail: {book_url}")
    except Exception as exc:
        logger.error(f"Error scraping detail {book_url}: {exc}")

    return detail


# ---------------------------------------------------------------------------
# Listing-level data (a single catalogue page — returns raw card data)
# ---------------------------------------------------------------------------

def _collect_listing_data(driver, page_url: str) -> list:
    """
    Load a catalogue/category page and return listing-level card data
    (title, relative book URL, rating, cover image) WITHOUT visiting
    individual detail pages yet.

    Returns an empty list if the page cannot be loaded or has no books.
    """
    try:
        driver.get(page_url)
        WebDriverWait(driver, 10).until(
            EC.presence_of_element_located((By.CSS_SELECTOR, 'article.product_pod'))
        )
    except TimeoutException:
        logger.warning(f"Timeout / no books on {page_url}")
        return []
    except Exception as exc:
        logger.warning(f"Error loading {page_url}: {exc}")
        return []

    cards = driver.find_elements(By.CSS_SELECTOR, 'article.product_pod')
    data = []
    for card in cards:
        try:
            title_el = card.find_element(By.CSS_SELECTOR, 'h3 a')
            title = title_el.get_attribute('title')
            book_url = title_el.get_attribute('href')

            rating_el = card.find_element(By.CSS_SELECTOR, 'p.star-rating')
            rating = parse_rating(rating_el.get_attribute('class'))

            img_el = card.find_element(By.CSS_SELECTOR, '.image_container img')
            cover = img_el.get_attribute('src') or ''
            if cover and not cover.startswith('http'):
                cover = BASE_URL + '/' + cover.lstrip('/')

            data.append({
                'title': title,
                'book_url': book_url,
                'rating': rating,
                'cover_image_url': cover,
            })
        except Exception as exc:
            logger.warning(f"Error parsing card: {exc}")
    return data


# ---------------------------------------------------------------------------
# Category scraper (one genre, multiple pages)
# ---------------------------------------------------------------------------

def scrape_category(
    driver,
    category_name: str,
    slug: str,
    num_books: int,
    stats: dict,
    progress_callback=None,
) -> int:
    """
    Scrape books from a specific category until *num_books* new books are saved.

    Args:
        driver:            Selenium WebDriver.
        category_name:     Human-readable genre name (e.g. "Mystery").
        slug:              URL slug (e.g. "mystery_3").
        num_books:         Maximum new books to add from this category.
        stats:             Shared stats dict (mutated in place).
        progress_callback: Optional callable(page, total_pages, new, skipped).

    Returns:
        Number of new books added from this category.
    """
    new_from_cat = 0
    page = 1
    total_target = num_books  # used by the progress bar

    while new_from_cat < num_books:
        url = _category_url(slug, page)
        logger.info(f"[{category_name}] Page {page}: {url}")

        listing_data = _collect_listing_data(driver, url)
        if not listing_data:
            logger.info(f"[{category_name}] No books on page {page} — done.")
            break

        for data in listing_data:
            if new_from_cat >= num_books:
                break

            title = data['title']

            # Skip if already in DB
            if Book.objects.filter(title=title).exists():
                logger.info(f"  ↳ Duplicate: {title}")
                stats['total_skipped'] += 1
                if progress_callback:
                    progress_callback(
                        page=stats['total_new'],
                        total_pages=total_target,
                        new=stats['total_new'],
                        skipped=stats['total_skipped'],
                    )
                continue

            # Visit detail page for description + confirm genre
            detail = scrape_book_detail(driver, data['book_url'])
            genre = detail.get('genre') or category_name  # prefer breadcrumb, fall back to category

            try:
                book = Book.objects.create(
                    title=title,
                    author='Unknown',        # Gemini will fill this in ai_insights
                    rating=data['rating'],
                    description=detail['description'],
                    book_url=data['book_url'],
                    cover_image_url=data['cover_image_url'],
                    genre=genre,             # Set BEFORE AI call — skips AI genre
                )

                try:
                    generate_all_insights(book)
                    logger.info(f"  ✓ {title} [{book.genre}] by {book.author}")
                except Exception as ai_err:
                    logger.warning(f"  AI error for '{title}': {ai_err}")

                stats['total_new'] += 1
                new_from_cat += 1

            except Exception as exc:
                msg = f"Save failed '{title}': {exc}"
                logger.error(msg)
                stats['errors'].append(msg)

            if progress_callback:
                progress_callback(
                    page=stats['total_new'],
                    total_pages=total_target,
                    new=stats['total_new'],
                    skipped=stats['total_skipped'],
                )

            time.sleep(0.3)  # polite delay

        # Check for next page button
        try:
            driver.find_element(By.CSS_SELECTOR, 'li.next a')
            page += 1
        except NoSuchElementException:
            logger.info(f"[{category_name}] No next page — done.")
            break

    return new_from_cat


# ---------------------------------------------------------------------------
# Main catalogue page scraper (fallback — no genre filter)
# ---------------------------------------------------------------------------

def scrape_page(driver, page_url: str) -> list:
    """
    Scrape all books from a single main-catalogue page.

    For each book, visits the detail page to get description + genre.

    Returns a list of book data dicts.
    """
    books_data = []

    listing_data = _collect_listing_data(driver, page_url)
    logger.info(f"Found {len(listing_data)} books on {page_url}")

    for data in listing_data:
        # Skip duplicate detail-page visits
        if Book.objects.filter(title=data['title']).exists():
            data['description'] = ''
            data['genre'] = None
            data['_is_duplicate'] = True
            books_data.append(data)
            logger.info(f"  ↳ Duplicate: {data['title']}")
            continue

        detail = scrape_book_detail(driver, data['book_url'])
        data['description'] = detail['description']
        data['genre'] = detail.get('genre')
        data['_is_duplicate'] = False
        books_data.append(data)
        time.sleep(0.3)

    return books_data


# ---------------------------------------------------------------------------
# Main entry point
# ---------------------------------------------------------------------------

def run_scraper(
    genres=None,
    num_books: int = 20,
    num_pages: int = None,
    progress_callback=None,
) -> dict:
    """
    Main scraper entry point — scrapes books and saves them to the DB.

    Args:
        genres:            List of category names to scrape (e.g. ['Mystery', 'Fantasy']).
                           If None or empty, falls back to scraping the main catalogue.
        num_books:         How many new books to add per category (category mode)
                           or total (main mode).  Slider values: 20 / 50 / 100.
        num_pages:         Override: number of main catalogue pages (main mode only,
                           default derived from num_books).
        progress_callback: Optional callable(page, total_pages, new, skipped).

    Returns:
        Dict: total_scraped, total_new, total_skipped, errors.
    """
    stats = {
        'total_scraped': 0,
        'total_new': 0,
        'total_skipped': 0,
        'errors': [],
    }

    driver = None

    try:
        logger.info(f"Scraper starting — genres={genres}, num_books={num_books}")
        driver = create_driver()

        if genres:
            # ── Category mode ─────────────────────────────────────────────
            for cat_name in genres:
                slug = CATEGORIES.get(cat_name)
                if not slug:
                    logger.warning(f"Unknown category '{cat_name}' — skipping")
                    continue
                logger.info(f"=== Category: {cat_name} (slug={slug}) ===")
                added = scrape_category(
                    driver, cat_name, slug, num_books, stats, progress_callback
                )
                stats['total_scraped'] += added
                logger.info(f"  → {added} new from '{cat_name}'")

        else:
            # ── Main catalogue mode ───────────────────────────────────────
            pages = num_pages or max(1, num_books // 20)
            logger.info(f"Main catalogue — {pages} pages")

            for page_num in range(1, pages + 1):
                page_url = f"{BASE_URL}/catalogue/page-{page_num}.html"
                logger.info(f"Page {page_num}/{pages}: {page_url}")

                books_on_page = scrape_page(driver, page_url)
                stats['total_scraped'] += len(books_on_page)

                for book_data in books_on_page:
                    if stats['total_new'] >= num_books:
                        break
                    try:
                        if book_data.get('_is_duplicate') or Book.objects.filter(title=book_data['title']).exists():
                            stats['total_skipped'] += 1
                        else:
                            book = Book.objects.create(
                                title=book_data['title'],
                                author='Unknown',
                                rating=book_data.get('rating', 0),
                                description=book_data.get('description', ''),
                                book_url=book_data.get('book_url', ''),
                                cover_image_url=book_data.get('cover_image_url', ''),
                                genre=book_data.get('genre'),
                            )
                            try:
                                generate_all_insights(book)
                                logger.info(f"  ✓ {book.title} [{book.genre}]")
                            except Exception as ai_err:
                                logger.warning(f"  AI error: {ai_err}")
                            stats['total_new'] += 1
                    except Exception as exc:
                        msg = f"Save failed '{book_data.get('title', '?')}': {exc}"
                        logger.error(msg)
                        stats['errors'].append(msg)

                    if progress_callback:
                        progress_callback(
                            page=page_num,
                            total_pages=pages,
                            new=stats['total_new'],
                            skipped=stats['total_skipped'],
                        )

                logger.info(
                    f"Page {page_num} done — "
                    f"new: {stats['total_new']}, skipped: {stats['total_skipped']}"
                )

    except WebDriverException as exc:
        msg = f"WebDriver error: {exc}"
        logger.error(msg)
        stats['errors'].append(msg)
    except Exception as exc:
        msg = f"Scraper error: {exc}"
        logger.error(msg)
        stats['errors'].append(msg)
    finally:
        if driver:
            driver.quit()
            logger.info("WebDriver closed.")

    logger.info(
        f"Done — New: {stats['total_new']}, "
        f"Skipped: {stats['total_skipped']}, Errors: {len(stats['errors'])}"
    )
    return stats


# ---------------------------------------------------------------------------
# Standalone runner
# ---------------------------------------------------------------------------

if __name__ == '__main__':
    logging.basicConfig(
        level=logging.INFO,
        format='%(asctime)s [%(levelname)s] %(message)s',
    )
    result = run_scraper(genres=['Mystery', 'Fantasy'], num_books=10)
    print(f"\n{'='*60}")
    print(f"Total new:     {result['total_new']}")
    print(f"Total skipped: {result['total_skipped']}")
    print(f"Errors:        {len(result['errors'])}")
    if result['errors']:
        for e in result['errors']:
            print(f"  - {e}")
    print(f"{'='*60}")
