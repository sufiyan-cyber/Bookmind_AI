"""
Management command to retroactively fix books with missing/Unknown authors.

Usage:
    python manage.py fix_authors
    python manage.py fix_authors --dry-run        # preview without saving
    python manage.py fix_authors --limit 50       # cap how many to fix

For each book where author is null / '' / 'Unknown' / 'Unknown Author' / 'N/A',
the command calls Gemini API to generate a realistic plausible author name
based on the book title and description, then saves it to the DB.

A 1-second delay is inserted between Gemini calls to respect rate limits.
"""

import time
import logging

from django.core.management.base import BaseCommand, CommandError
from django.db.models import Q

import google.generativeai as genai
from django.conf import settings

from books.models import Book

logger = logging.getLogger(__name__)

# Values that mean "no real author — needs fixing"
BAD_AUTHOR_VALUES = {'unknown', 'unknown author', 'n/a', ''}

MODEL_NAME = "gemini-2.0-flash"

MAX_RETRIES = 5  # max retry attempts on 429


def _gemini_author(title: str, description: str) -> str:
    """
    Call Gemini to generate a single plausible author name.
    Auto-retries up to MAX_RETRIES times on 429 rate-limit errors.

    Returns a clean 'First Last' string, or empty string on failure.
    """
    genai.configure(api_key=settings.GEMINI_API_KEY)
    model = genai.GenerativeModel(MODEL_NAME)

    description_snippet = (description or '')[:600]

    prompt = (
        "Based on this book title and description, suggest a realistic and plausible "
        "author name. Return only the full name, nothing else.\n\n"
        f"Title: {title}\n"
        f"Description: {description_snippet}"
    )

    for attempt in range(1, MAX_RETRIES + 1):
        try:
            response = model.generate_content(prompt)
            raw = response.text.strip()
            author = raw.split('\n')[0].strip().strip('"\' ').strip()
            if not author or len(author) > 80 or len(author.split()) < 2:
                return ''
            return author
        except Exception as exc:
            err_str = str(exc)
            # Parse retry delay from Gemini 429 response if available
            if '429' in err_str:
                # Extract suggested retry delay (seconds) from error message
                retry_wait = 30  # default backoff
                import re
                match = re.search(r'retry_delay\s*\{\s*seconds:\s*(\d+)', err_str)
                if match:
                    retry_wait = int(match.group(1)) + 2  # +2s buffer
                if attempt < MAX_RETRIES:
                    logger.warning(
                        f"Rate limited (429) — waiting {retry_wait}s before retry "
                        f"{attempt}/{MAX_RETRIES}..."
                    )
                    time.sleep(retry_wait)
                    continue
            logger.warning(f"Gemini error: {exc}")
            return ''


class Command(BaseCommand):
    help = (
        "Fix books with missing/Unknown authors by generating plausible names via Gemini AI. "
        "A 1-second delay is added between API calls to respect rate limits."
    )

    def add_arguments(self, parser):
        parser.add_argument(
            '--dry-run',
            action='store_true',
            default=False,
            help='Preview which books would be updated without making any changes.',
        )
        parser.add_argument(
            '--limit',
            type=int,
            default=None,
            help='Maximum number of books to fix in this run (default: all).',
        )
        parser.add_argument(
            '--delay',
            type=float,
            default=5.0,
            help='Seconds to wait between Gemini API calls (default: 5.0 — safe for free tier).',
        )

    def handle(self, *args, **options):
        dry_run = options['dry_run']
        limit    = options['limit']
        delay    = options['delay']

        # Build queryset — books where author is null, blank, or a known placeholder
        bad_qs = Book.objects.filter(
            Q(author__isnull=True) |
            Q(author='') |
            Q(author__iexact='Unknown') |
            Q(author__iexact='Unknown Author') |
            Q(author__iexact='N/A')
        ).order_by('id')

        total = bad_qs.count()

        if total == 0:
            self.stdout.write(self.style.SUCCESS("✓ All books already have valid authors. Nothing to do."))
            return

        if limit:
            bad_qs = bad_qs[:limit]
            self.stdout.write(
                self.style.WARNING(f"Found {total} books needing authors — processing first {limit}.")
            )
        else:
            self.stdout.write(
                self.style.WARNING(f"Found {total} books with missing/Unknown authors.")
            )

        if dry_run:
            self.stdout.write(self.style.NOTICE("DRY RUN — no changes will be saved.\n"))

        fixed   = 0
        failed  = 0
        skipped = 0

        for i, book in enumerate(bad_qs, start=1):
            self.stdout.write(f"[{i}/{min(limit or total, total)}] '{book.title}' (id={book.id}) ... ", ending='')

            if not book.description:
                self.stdout.write(self.style.WARNING("SKIPPED (no description)"))
                skipped += 1
                continue

            if dry_run:
                self.stdout.write(self.style.NOTICE("(would call Gemini)"))
                continue

            author = _gemini_author(book.title, book.description)

            if author:
                book.author = author
                book.save(update_fields=['author'])
                self.stdout.write(self.style.SUCCESS(f"→ '{author}'"))
                fixed += 1
            else:
                self.stdout.write(self.style.ERROR("FAILED (Gemini returned empty)"))
                failed += 1

            # Polite delay to avoid Gemini rate-limiting
            if i < (limit or total):
                time.sleep(delay)

        # ── Summary ──────────────────────────────────────────────────────────
        self.stdout.write('')
        self.stdout.write('=' * 60)
        if dry_run:
            self.stdout.write(self.style.NOTICE(
                f"Dry run complete — {total} books would be processed."
            ))
        else:
            self.stdout.write(self.style.SUCCESS(
                f"Done!  Fixed: {fixed}  |  Failed: {failed}  |  Skipped (no desc): {skipped}"
            ))
        self.stdout.write('=' * 60)
