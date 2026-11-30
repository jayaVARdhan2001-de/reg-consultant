import io

from docx import Document
from pypdf import PdfReader
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity


def extract_text(data: bytes, ext: str) -> str:
    ext = ext.lower()
    if ext == "pdf":
        reader = PdfReader(io.BytesIO(data))
        return "\n".join((p.extract_text() or "") for p in reader.pages)
    if ext == "docx":
        doc = Document(io.BytesIO(data))
        return "\n".join(p.text for p in doc.paragraphs)
    return data.decode("utf-8", errors="ignore")


def chunk_text(text: str, size: int = 1200, overlap: int = 200) -> list[str]:
    text = " ".join(text.split())
    chunks, start = [], 0
    while start < len(text):
        chunks.append(text[start:start + size])
        start += size - overlap
    return [c for c in chunks if c.strip()]


def rank(query: str, chunks: list[dict], k: int = 6) -> list[dict]:
    """Vectorise chunks + query (TF-IDF, bi-grams) and return top-k by cosine similarity."""
    if not chunks:
        return []
    vec = TfidfVectorizer(ngram_range=(1, 2), stop_words="english", sublinear_tf=True)
    matrix = vec.fit_transform([c["text"] for c in chunks] + [query])
    scores = cosine_similarity(matrix[-1], matrix[:-1]).flatten()
    order = scores.argsort()[::-1][:k]
    return [{**chunks[i], "score": round(float(scores[i]), 4)} for i in order if scores[i] > 0.01]
