"""
LinguaFlow - File Extraction Service
Extracts text from .txt, .pdf, and .docx files for translation.
"""
import io
import logging

logger = logging.getLogger(__name__)

SUPPORTED_FILE_TYPES = {'txt', 'pdf', 'docx'}
MAX_FILE_SIZE_MB = 10


def extract_text_from_file(file_data: bytes, filename: str) -> dict:
    """
    Extract plain text from txt, pdf, or docx files.

    Returns:
        {'text': str, 'page_count': int (pdf only)} or {'error': str}
    """
    ext = _get_extension(filename).lower()

    if ext not in SUPPORTED_FILE_TYPES:
        return {'error': f'Unsupported file type ".{ext}". Upload .txt, .pdf, or .docx files.'}

    if ext == 'txt':
        return _extract_txt(file_data)
    elif ext == 'pdf':
        return _extract_pdf(file_data)
    elif ext == 'docx':
        return _extract_docx(file_data)

    return {'error': 'Unknown file type'}


def _extract_txt(data: bytes) -> dict:
    """Decode a text file, trying multiple encodings."""
    for encoding in ('utf-8', 'utf-16', 'latin-1', 'cp1252'):
        try:
            text = data.decode(encoding)
            if text.strip():
                return {'text': text, 'encoding': encoding}
        except (UnicodeDecodeError, ValueError):
            continue
    return {'error': 'Could not decode text file. Ensure it is UTF-8 encoded.'}


def _extract_pdf(data: bytes) -> dict:
    """Extract text from a PDF using pypdf (replacement for deprecated PyPDF2)."""
    try:
        from pypdf import PdfReader
    except ImportError:
        try:
            # Older alias still present in some environments
            from PyPDF2 import PdfReader  # type: ignore
        except ImportError:
            return {'error': 'PDF support is not installed. Run: pip install pypdf'}

    try:
        reader = PdfReader(io.BytesIO(data))
        pages = []
        for page in reader.pages:
            text = page.extract_text()
            if text and text.strip():
                pages.append(text.strip())
        if not pages:
            return {
                'error': (
                    'PDF contains no extractable text. '
                    'It may be a scanned document (image-only PDF). '
                    'Try a text-based PDF or copy-paste the text directly.'
                )
            }
        return {'text': '\n\n'.join(pages), 'page_count': len(reader.pages)}
    except Exception as e:
        logger.error(f"PDF extraction error: {e}")
        return {'error': f'Could not read PDF: {str(e)}'}


def _extract_docx(data: bytes) -> dict:
    """Extract text from a .docx file using python-docx."""
    try:
        import docx
        doc = docx.Document(io.BytesIO(data))
        paragraphs = [p.text for p in doc.paragraphs if p.text.strip()]
        # Also extract text from tables
        for table in doc.tables:
            for row in table.rows:
                for cell in row.cells:
                    if cell.text.strip():
                        paragraphs.append(cell.text.strip())
        if not paragraphs:
            return {'error': 'Document appears to be empty.'}
        return {'text': '\n\n'.join(paragraphs)}
    except ImportError:
        return {'error': 'DOCX support is not installed. Run: pip install python-docx'}
    except Exception as e:
        logger.error(f"DOCX extraction error: {e}")
        return {'error': f'Could not read DOCX: {str(e)}'}


def _get_extension(filename: str) -> str:
    if '.' in filename:
        return filename.rsplit('.', 1)[-1]
    return ''
