# BookMind

BookMind is an AI-powered book intelligence platform. It scrapes book data, generates insightful summaries, categorizes books into genres via Google's Gemini AI, and offers an intelligent Q&A interface using a Retrieval-Augmented Generation (RAG) pipeline to help you explore the book catalog seamlessly.

## Tech Stack
- **Backend**: Django, Django REST Framework
- **Frontend**: React (Vite), Tailwind CSS, Framer Motion
- **Database**: PostgreSQL
- **Vector Search / Knowledge Base**: ChromaDB
- **AI Models**: Google Gemini (gemini-2.0-flash), SentenceTransformers (all-MiniLM-L6-v2) for embeddings
- **Web Scraping**: Selenium WebDriver

## Setup Instructions

### Pre-requisites
- Python 3.10+
- Node.js 18+
- PostgreSQL
- Chrome browser (for the Selenium scraper)

### Backend Setup
1. Define env vars in `.env` inside `book_store/`:
   ```bash
   DB_NAME="your_db_name"
   DB_USER="your_db_user"
   DB_PASSWORD="your_password"
   DB_HOST="localhost"
   DB_PORT="5432"
   GEMINI_API_KEY="your_google_gemini_api_key"
   ```
2. Navigate to the `book_store` directory and setup python env:
   ```bash
   python -m venv venv
   source venv/Scripts/activate  # Or venv/bin/activate on Mac/Linux
   pip install -r requirements.txt
   ```
3. Run Database Migrations:
   ```bash
   python manage.py migrate
   ```
4. Start Django Server:
   ```bash
   python manage.py runserver
   ```

### Frontend Setup
1. In a new terminal, navigate to the `frontend/` directory.
2. Install npm dependencies:
   ```bash
   npm install
   ```
3. Start the Vite Dev Server:
   ```bash
   npm run dev
   ```
4. Access the web interface at `http://localhost:5173`.

## API Documentation

| Endpoint | Method | Description |
|---|---|---|
| `/api/books/` | GET | List all books (supports `?search=` for title filtering). |
| `/api/books/<id>/` | GET | Retrieve full details of a specific book including AI insights. |
| `/api/books/<id>/recommend/` | GET | Get top 5 visually/contextually similar books using ChromaDB embeddings. |
| `/api/books/genres/` | GET | Returns a distinct list of all genres currently in the database. |
| `/api/books/scrape/` | POST | Trigger the background Selenium scraper (async). Expects `genres` (array) and `num_books` body params. |
| `/api/books/scrape-status/` | GET | Poll the live progress of an ongoing scrape operation. |
| `/api/books/ask/` | POST | Submits a RAG Q&A query. Expects `question` in the payload. |
| `/api/books/chat-history/` | GET | Retrieve history of past AI Q&A interactions. |
| `/api/collections/` | GET, POST | List existing user collections or create a new one. |
| `/api/collections/<id>/books/` | GET, POST | List all books within a collection or add a new book to it. |
| `/api/collections/<id>/books/<book_id>/` | DELETE | Remove a specific book from a specific collection. |

## Postman documentation link 
https://documenter.getpostman.com/view/52395039/2sBXqCRQcT#7f7d21da-eb64-46e0-9d2e-582eafe224fc
## Sample Q&A

**User:** "What fantasy books do you have?"

**BookMind AI:** "Based on your catalogue, available fantasy books include *The Golden Compass* by Philip Pullman, *Eragon* by Christopher Paolini, and *The Name of the Wind* by Patrick Rothfuss. *Eragon* specifically follows the journey of a young farm boy who discovers a dragon egg, leading him into a world of magic and destiny."

*(Sources: The Golden Compass, Eragon, The Name of the Wind)*

The Dashbaord initial framermotion animation

![alt text](image.png)

-> The main Dashboard 

![alt text](image-1.png)

-> The sorting options 

![alt text](image-2.png)

-> The genres options 

![alt text](image-3.png)

-> selection of generes and number of books to scrape 

![alt text](image-4.png)

-> The new books after scraping process shown in the dashboard 

![alt text](image-5.png)

-> The book details page 

![alt text](image-6.png)

-> ai and rag Q&A section 

![alt text](image-7.png)

![alt text](image-8.png)




