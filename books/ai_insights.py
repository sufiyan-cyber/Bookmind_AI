"""
AI Insights module — generates book metadata using Google Gemini API.

Provides four AI capabilities:
  1. generate_author()    → plausible author name from title + description
  2. generate_summary()   → 3-sentence book summary
  3. classify_genre()     → single-word genre (SKIPPED if genre set by scraper)
  4. analyze_sentiment()  → positive / negative / neutral

All functions implement DB-level caching: if the Book object already has the
corresponding field populated, the Gemini API is NOT called again.
"""

import logging
import google.generativeai as genai
from django.conf import settings

logger = logging.getLogger(__name__)

# ---------------------------------------------------------------------------
# Configure the Gemini client once at module level
# ---------------------------------------------------------------------------

genai.configure(api_key=settings.GEMINI_API_KEY)

MODEL_NAME = "gemini-2.0-flash"


def _call_gemini(prompt: str) -> str:
    """
    Send a prompt to Gemini and return the stripped text response.

    Raises:
        Exception: Propagates any Gemini API errors.
    """
    try:
        model = genai.GenerativeModel(MODEL_NAME)
        response = model.generate_content(prompt)
        return response.text.strip()
    except Exception as exc:
        logger.error(f"Gemini API call failed: {exc}")
        raise


# ---------------------------------------------------------------------------
# Individual insight generators
# ---------------------------------------------------------------------------

# Author values that mean "no real data — Gemini should generate one"
_BAD_AUTHORS = {'unknown', 'unknown author', 'n/a', ''}


def generate_author(book) -> str:
    """
    Use Gemini to generate a plausible author name for a book.

    books.toscrape.com is a demo site with no real author data, so we ask
    Gemini to infer a realistic author name from the title and description.
    The result is cached in the DB so Gemini is only called once per book.

    Args:
        book: A Book model instance.

    Returns:
        A plausible author name string (First Last format).
    """
    # Cache check — skip API call if a real, non-placeholder name already exists
    current = (book.author or '').strip()
    if current and current.lower() not in _BAD_AUTHORS:
        logger.info(f"Author cache hit for '{book.title}'")
        return book.author

    if not book.description:
        logger.warning(f"No description for '{book.title}' — cannot generate author")
        return book.author or 'Unknown Author'

    description_snippet = book.description[:600]

    prompt = (
        "Based on this book title and description, suggest a realistic and plausible "
        "author name. Return only the full name, nothing else.\n\n"
        f"Title: {book.title}\n"
        f"Description: {description_snippet}"
    )

    try:
        raw = _call_gemini(prompt)
        # Take only the first line and clean up
        author = raw.split('\n')[0].strip().strip('"\' ').strip()
        # Reject if implausibly short, long, or single-word
        if not author or len(author) > 80 or len(author.split()) < 2:
            author = 'Unknown Author'
    except Exception:
        author = 'Unknown Author'

    book.author = author
    book.save(update_fields=['author'])
    logger.info(f"Generated author '{author}' for '{book.title}'")

    return author


def generate_summary(book) -> str:
    """
    Generate a concise 3-sentence summary of a book's description.

    Implements DB caching — if book.summary already exists, returns it
    without making an API call.

    Args:
        book: A Book model instance with a 'description' field.

    Returns:
        A 3-sentence summary string.
    """
    if book.summary:
        logger.info(f"Summary cache hit for '{book.title}'")
        return book.summary

    if not book.description:
        return "No description available for summarization."

    prompt = (
        "You are a professional book reviewer. "
        "Summarize the following book description in exactly 3 concise sentences. "
        "Do not include any preamble or labels, just the summary.\n\n"
        f"Description: {book.description}"
    )

    summary = _call_gemini(prompt)

    book.summary = summary
    book.save(update_fields=['summary'])
    logger.info(f"Generated summary for '{book.title}'")

    return summary


def classify_genre(book) -> str:
    """
    Classify a book into a single-word genre using Gemini.

    Implements DB caching — if book.genre already exists (e.g. set by the
    scraper from the breadcrumb), returns it without making an API call.

    Args:
        book: A Book model instance with a 'description' field.

    Returns:
        A single-word genre string (e.g. "Romance", "Thriller", "Fantasy").
    """
    # Cache hit: genre was set by scraper from breadcrumb — skip AI entirely
    if book.genre:
        logger.info(f"Genre cache hit for '{book.title}' ('{book.genre}')")
        return book.genre

    if not book.description:
        return "Unknown"

    prompt = (
        "Classify the following book description into exactly ONE genre word. "
        "Respond with only a single word — the genre. "
        "Examples: Romance, Thriller, Fantasy, Mystery, Science, Horror, "
        "Biography, History, Philosophy, Adventure, Drama.\n\n"
        f"Description: {book.description}"
    )

    genre = _call_gemini(prompt)
    genre = genre.split()[0].strip('.,!;:') if genre else "Unknown"

    book.genre = genre
    book.save(update_fields=['genre'])
    logger.info(f"AI classified genre '{genre}' for '{book.title}'")

    return genre


def analyze_sentiment(book) -> str:
    """
    Analyze the sentiment of a book's description using Gemini.

    Implements DB caching — if book.sentiment already exists, returns it
    without making an API call.

    Args:
        book: A Book model instance with a 'description' field.

    Returns:
        One of: "positive", "negative", or "neutral".
    """
    if book.sentiment:
        logger.info(f"Sentiment cache hit for '{book.title}'")
        return book.sentiment

    if not book.description:
        return "neutral"

    prompt = (
        "Analyze the sentiment of the following book description. "
        "Respond with exactly ONE word: positive, negative, or neutral. "
        "Nothing else.\n\n"
        f"Description: {book.description}"
    )

    sentiment = _call_gemini(prompt).lower().strip()

    valid = {'positive', 'negative', 'neutral'}
    if sentiment not in valid:
        logger.warning(
            f"Unexpected sentiment '{sentiment}' for '{book.title}', "
            f"defaulting to 'neutral'"
        )
        sentiment = 'neutral'

    book.sentiment = sentiment
    book.save(update_fields=['sentiment'])
    logger.info(f"Sentiment '{sentiment}' for '{book.title}'")

    return sentiment


# ---------------------------------------------------------------------------
# Composite entry point used by the scraper
# ---------------------------------------------------------------------------

def generate_all_insights(book) -> dict:
    """
    Generate all four AI insights for a book in one call.

    Called by the scraper after creating a Book record.  Each sub-function
    handles its own DB caching, so if any field is already populated it's
    skipped.  In particular, genre is set from the breadcrumb before this
    call, so classify_genre() is always a cache hit.

    Args:
        book: A Book model instance.

    Returns:
        Dict with keys: 'author', 'summary', 'genre', 'sentiment'.
    """
    logger.info(f"Generating AI insights for '{book.title}'...")

    author    = generate_author(book)
    summary   = generate_summary(book)
    genre     = classify_genre(book)
    sentiment = analyze_sentiment(book)

    return {
        'author':    author,
        'summary':   summary,
        'genre':     genre,
        'sentiment': sentiment,
    }
