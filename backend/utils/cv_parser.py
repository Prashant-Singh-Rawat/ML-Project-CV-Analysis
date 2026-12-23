import base64
import io
import mimetypes
import os
import re
import threading
import zipfile
from xml.etree import ElementTree as ET

import httpx
import pdfplumber
import spacy

from ml_pipeline.synthetic_data import SKILLS_DB

try:
    from transformers import pipeline
except ImportError:
    pipeline = None

# Lazy singletons protected by locks so concurrent requests never stall or race
_spacy_lock = threading.Lock()
_nlp = None

_roberta_lock = threading.Lock()
_roberta_ner_pipeline = None


def get_spacy_nlp():
    """
    Lazy-load spaCy English model without blocking server import/startup.
    Never triggers subprocess downloads at import time; falls back to blank('en').
    """
    global _nlp
    if _nlp is not None:
        return _nlp
    with _spacy_lock:
        if _nlp is not None:
            return _nlp
        try:
            _nlp = spacy.load("en_core_web_sm")
        except OSError:
            _nlp = spacy.blank("en")
        except Exception:
            _nlp = spacy.blank("en")
        return _nlp


def get_roberta_pipeline():
    global _roberta_ner_pipeline
    if _roberta_ner_pipeline is not None:
        return _roberta_ner_pipeline
    with _roberta_lock:
        if _roberta_ner_pipeline is not None:
            return _roberta_ner_pipeline
        if (
            pipeline is None
            or os.getenv("TESTING", "").lower() in ("true", "1")
            or os.getenv("SKIP_HF_DOWNLOAD", "").lower() in ("true", "1")
        ):
            _roberta_ner_pipeline = False
            return _roberta_ner_pipeline
        try:
            _roberta_ner_pipeline = pipeline(
                "ner",
                model="Jean-Baptiste/roberta-large-ner-english",
                aggregation_strategy="simple",
            )
        except Exception as e:
            print(f"Error loading RoBERTa pipeline: {e}")
            _roberta_ner_pipeline = False
        return _roberta_ner_pipeline


def extract_skills(text: str) -> list[str]:
    """
    Extracts skills from text based on a predefined skills taxonomy and optional RoBERTa NER.
    Handles variations like 'NodeJS' vs 'Node.js' and ensures word boundaries.
    """
    text_processed = text.replace(".", " ").replace("/", " ").replace("-", " ")
    text_lower = text_processed.lower()
    found_skills = set()

    for skill in SKILLS_DB:
        skill_clean = skill.lower().replace(".", " ").replace("-", " ")
        pattern = r"\b" + re.escape(skill_clean) + r"\b"
        if re.search(pattern, text_lower):
            found_skills.add(skill)
        elif skill.lower() in text_lower and len(skill) > 2:
            found_skills.add(skill)

    ner_pipe = get_roberta_pipeline()
    if ner_pipe:
        try:
            truncated_text = text[:2000]
            ner_results = ner_pipe(truncated_text)
            for entity in ner_results:
                if entity.get("entity_group") in ["MISC", "ORG", "SKILL"]:
                    extracted_word = entity.get("word", "").strip()
                    if len(extracted_word) > 2 and extracted_word.lower() not in [
                        s.lower() for s in found_skills
                    ]:
                        found_skills.add(extracted_word)
        except Exception as e:
            print(f"RoBERTa NER extraction failed: {e}")

    return list(found_skills)


def extract_entities(text: str, doc=None) -> dict[str, list[str]]:
    """Uses spaCy to extract organizations, persons, and locations."""
    if doc is None:
        nlp_model = get_spacy_nlp()
        doc = nlp_model(text)
    entities = {"ORG": [], "PERSON": [], "GPE": []}

    for ent in getattr(doc, "ents", ()):
        if ent.label_ in entities and ent.text not in entities[ent.label_]:
            entities[ent.label_].append(ent.text)

    return entities


def extract_text_from_image(
    file_bytes: bytes, filename: str = "", content_type: str = ""
) -> str:
    """
    Extract resume text from an image upload using Vision LLM API (Gemini 2.5 Flash,
    Groq Llama Vision, or OpenRouter Vision) with local OCR fallback if installed.
    """
    mime = (
        content_type or mimetypes.guess_type(filename or "resume.png")[0] or "image/png"
    )
    b64_img = base64.b64encode(file_bytes).decode("ascii")
    ocr_prompt = (
        "Transcribe ALL text from this resume image accurately and completely, "
        "preserving section headings, skills, education, work experience, and metrics. "
        "Return plain text only without commentary."
    )

    # 1. Gemini Vision (free tier via GEMINI_API_KEY / GOOGLE_API_KEY)
    gemini_key = os.getenv("GEMINI_API_KEY") or os.getenv("GOOGLE_API_KEY")
    if gemini_key:
        try:
            url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key={gemini_key}"
            payload = {
                "contents": [
                    {
                        "parts": [
                            {"text": ocr_prompt},
                            {"inline_data": {"mime_type": mime, "data": b64_img}},
                        ]
                    }
                ],
                "generationConfig": {"temperature": 0.1},
            }
            resp = httpx.post(url, json=payload, timeout=30.0)
            if resp.status_code == 200:
                candidates = resp.json().get("candidates") or []
                if candidates:
                    parts = candidates[0].get("content", {}).get("parts", [])
                    if parts and parts[0].get("text"):
                        return parts[0]["text"].strip()
        except Exception as exc:
            print(f"Gemini Vision OCR failed: {exc}")

    # 2. Groq / OpenRouter Vision fallback
    groq_key = os.getenv("GROQ_API_KEY")
    if groq_key:
        for model in (
            "meta-llama/llama-4-scout-17b-16e-instruct",
            "llama-3.2-11b-vision-preview",
        ):
            try:
                resp = httpx.post(
                    "https://api.groq.com/openai/v1/chat/completions",
                    headers={
                        "Authorization": f"Bearer {groq_key}",
                        "Content-Type": "application/json",
                    },
                    json={
                        "model": model,
                        "temperature": 0.1,
                        "messages": [
                            {
                                "role": "user",
                                "content": [
                                    {"type": "text", "text": ocr_prompt},
                                    {
                                        "type": "image_url",
                                        "image_url": {
                                            "url": f"data:{mime};base64,{b64_img}"
                                        },
                                    },
                                ],
                            }
                        ],
                    },
                    timeout=30.0,
                )
                if resp.status_code == 200:
                    choices = resp.json().get("choices") or []
                    if choices:
                        text = choices[0].get("message", {}).get("content", "").strip()
                        if text:
                            return text
            except Exception as exc:
                print(f"Groq Vision OCR failed ({model}): {exc}")

    # 3. Local OCR fallback (rapidocr_onnxruntime or pytesseract if available)
    try:
        from rapidocr_onnxruntime import RapidOCR

        engine = RapidOCR()
        result, _ = engine(file_bytes)
        if result:
            return "\n".join(
                line[1] for line in result if len(line) >= 2 and line[1]
            ).strip()
    except ImportError:
        pass
    except Exception as exc:
        print(f"RapidOCR fallback failed: {exc}")

    try:
        from PIL import Image
        import pytesseract

        img = Image.open(io.BytesIO(file_bytes))
        return pytesseract.image_to_string(img).strip()
    except ImportError:
        pass
    except Exception as exc:
        print(f"Pytesseract OCR failed: {exc}")

    return ""


def extract_text_from_docx(file_bytes: bytes) -> str:
    """
    Extract text (paragraphs and table cells) from a .docx resume using python-docx,
    falling back to stdlib XML parsing if needed.
    """
    try:
        import docx

        doc = docx.Document(io.BytesIO(file_bytes))
        lines = []
        for p in doc.paragraphs:
            txt = (p.text or "").strip()
            if txt:
                lines.append(txt)
        for table in doc.tables:
            for row in table.rows:
                row_vals = [
                    cell.text.strip()
                    for cell in row.cells
                    if cell.text and cell.text.strip()
                ]
                if row_vals:
                    lines.append(" | ".join(dict.fromkeys(row_vals)))
        extracted = "\n".join(lines).strip()
        if extracted:
            return extracted + "\n"
    except Exception as exc:
        print(f"python-docx fallback to XML parser: {exc}")

    # Stdlib XML fallback
    try:
        with zipfile.ZipFile(io.BytesIO(file_bytes)) as zf:
            xml_bytes = zf.read("word/document.xml")
        root = ET.fromstring(xml_bytes)
        ns = {"w": "http://schemas.openxmlformats.org/wordprocessingml/2006/main"}
        paragraphs = []
        for p in root.findall(".//w:p", ns):
            texts = [t.text for t in p.findall(".//w:t", ns) if t.text]
            if texts:
                paragraphs.append("".join(texts))
        return "\n".join(paragraphs).strip() + ("\n" if paragraphs else "")
    except Exception:
        return ""


def extract_text_from_pdf(file_bytes: bytes) -> str:
    """
    Extracts text from a PDF file using PyMuPDF for high-fidelity layout extraction,
    falling back to pdfplumber and then Vision/OCR for image-only scanned PDFs.
    """
    pymupdf_mod = None
    try:
        import pymupdf as pymupdf_mod  # Preferred non-deprecated import
    except ImportError:
        try:
            import fitz as pymupdf_mod
        except ImportError:
            pymupdf_mod = None

    if pymupdf_mod is not None:
        try:
            parts = []
            with pymupdf_mod.open(stream=file_bytes, filetype="pdf") as doc:
                for page in doc:
                    page_text = page.get_text("text")
                    if page_text:
                        parts.append(page_text)
            extracted = "\n".join(parts).strip()
            if len(extracted) >= 40:
                return extracted + "\n"
        except Exception as e:
            print(f"PyMuPDF extraction fallback to pdfplumber: {e}")

    text = ""
    try:
        with pdfplumber.open(io.BytesIO(file_bytes)) as pdf:
            for page in pdf.pages:
                page_text = page.extract_text()
                if page_text:
                    text += page_text + "\n"
        if len(text.strip()) >= 40:
            return text
    except Exception as e:
        print(f"pdfplumber extraction failed: {e}")

    # Scanned image PDF fallback (render first 2 pages to PNG and run image extraction)
    if pymupdf_mod is not None:
        try:
            ocr_parts = []
            with pymupdf_mod.open(stream=file_bytes, filetype="pdf") as doc:
                for idx, page in enumerate(doc):
                    if idx >= 2:
                        break
                    pix = page.get_pixmap(dpi=160)
                    ocr_txt = extract_text_from_image(
                        pix.tobytes("png"),
                        filename=f"page_{idx}.png",
                        content_type="image/png",
                    )
                    if ocr_txt:
                        ocr_parts.append(ocr_txt)
            if ocr_parts:
                return "\n".join(ocr_parts).strip() + "\n"
        except Exception as e:
            print(f"Scanned PDF OCR fallback failed: {e}")

    return text


SUPPORTED_CV_EXTENSIONS = (".pdf", ".docx", ".png", ".jpg", ".jpeg", ".webp")


def extract_text_from_file(
    file_bytes: bytes, filename: str, content_type: str = ""
) -> tuple[str, str]:
    """
    Unified CV extractor for PDF, DOCX, and Resume Images (PNG/JPG/JPEG/WEBP).
    Returns (extracted_text, parser_name).
    """
    fname = (filename or "").strip().lower()
    ctype = (content_type or "").lower()

    if fname.endswith(".pdf") or ctype == "application/pdf":
        return extract_text_from_pdf(file_bytes), "pymupdf"

    if fname.endswith(".docx") or "wordprocessingml" in ctype:
        return extract_text_from_docx(file_bytes), "python-docx"

    if fname.endswith((".png", ".jpg", ".jpeg", ".webp")) or ctype.startswith("image/"):
        return extract_text_from_image(file_bytes, fname, ctype), "vision-ocr"

    raise ValueError(
        "Unsupported file format. Please upload a PDF, DOCX, or PNG/JPG/WEBP resume image."
    )


def parse_cv_text(text: str) -> dict[str, any]:
    """Takes raw CV text and returns parsed skills, entities, and word count."""
    skills = extract_skills(text)
    nlp_model = get_spacy_nlp()
    doc = nlp_model(text)
    entities = extract_entities(text, doc=doc)

    word_count = len(
        [
            token
            for token in doc
            if not getattr(token, "is_punct", False)
            and not getattr(token, "is_space", False)
        ]
    )
    if word_count == 0 and text.strip():
        word_count = len(re.findall(r"\b\w+\b", text))

    return {
        "skills": skills,
        "organizations": entities["ORG"],
        "persons": entities["PERSON"],
        "locations": entities["GPE"],
        "word_count": word_count,
        "raw_text": text,
    }


if __name__ == "__main__":
    sample_cv = "I am an experienced Software Engineer with 5 years at Google. I excel in Python, Machine Learning, and SQL."
    print(parse_cv_text(sample_cv))
