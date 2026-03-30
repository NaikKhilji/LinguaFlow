"""
LinguaFlow - Translation Service
Wraps deep-translator + langdetect for robust multilingual translation.
"""
import logging
from deep_translator import GoogleTranslator
from langdetect import detect, DetectorFactory
from langdetect.lang_detect_exception import LangDetectException

# Make langdetect deterministic
DetectorFactory.seed = 0

logger = logging.getLogger(__name__)

# Full language map used by both frontend and backend
LANGUAGES = {
    'auto':  'Auto Detect',
    'af':    'Afrikaans',
    'sq':    'Albanian',
    'am':    'Amharic',
    'ar':    'Arabic',
    'hy':    'Armenian',
    'az':    'Azerbaijani',
    'eu':    'Basque',
    'be':    'Belarusian',
    'bn':    'Bengali',
    'bs':    'Bosnian',
    'bg':    'Bulgarian',
    'ca':    'Catalan',
    'ceb':   'Cebuano',
    'ny':    'Chichewa',
    'zh-cn': 'Chinese (Simplified)',
    'zh-tw': 'Chinese (Traditional)',
    'co':    'Corsican',
    'hr':    'Croatian',
    'cs':    'Czech',
    'da':    'Danish',
    'nl':    'Dutch',
    'en':    'English',
    'eo':    'Esperanto',
    'et':    'Estonian',
    'tl':    'Filipino',
    'fi':    'Finnish',
    'fr':    'French',
    'fy':    'Frisian',
    'gl':    'Galician',
    'ka':    'Georgian',
    'de':    'German',
    'el':    'Greek',
    'gu':    'Gujarati',
    'ht':    'Haitian Creole',
    'ha':    'Hausa',
    'haw':   'Hawaiian',
    'iw':    'Hebrew',
    'hi':    'Hindi',
    'hmn':   'Hmong',
    'hu':    'Hungarian',
    'is':    'Icelandic',
    'ig':    'Igbo',
    'id':    'Indonesian',
    'ga':    'Irish',
    'it':    'Italian',
    'ja':    'Japanese',
    'jw':    'Javanese',
    'kn':    'Kannada',
    'kk':    'Kazakh',
    'km':    'Khmer',
    'ko':    'Korean',
    'ku':    'Kurdish (Kurmanji)',
    'ky':    'Kyrgyz',
    'lo':    'Lao',
    'la':    'Latin',
    'lv':    'Latvian',
    'lt':    'Lithuanian',
    'lb':    'Luxembourgish',
    'mk':    'Macedonian',
    'mg':    'Malagasy',
    'ms':    'Malay',
    'ml':    'Malayalam',
    'mt':    'Maltese',
    'mi':    'Maori',
    'mr':    'Marathi',
    'mn':    'Mongolian',
    'my':    'Myanmar (Burmese)',
    'ne':    'Nepali',
    'no':    'Norwegian',
    'or':    'Odia',
    'ps':    'Pashto',
    'fa':    'Persian',
    'pl':    'Polish',
    'pt':    'Portuguese',
    'pa':    'Punjabi',
    'ro':    'Romanian',
    'ru':    'Russian',
    'sm':    'Samoan',
    'gd':    'Scots Gaelic',
    'sr':    'Serbian',
    'st':    'Sesotho',
    'sn':    'Shona',
    'sd':    'Sindhi',
    'si':    'Sinhala',
    'sk':    'Slovak',
    'sl':    'Slovenian',
    'so':    'Somali',
    'es':    'Spanish',
    'su':    'Sundanese',
    'sw':    'Swahili',
    'sv':    'Swedish',
    'tg':    'Tajik',
    'ta':    'Tamil',
    'te':    'Telugu',
    'th':    'Thai',
    'tr':    'Turkish',
    'uk':    'Ukrainian',
    'ur':    'Urdu',
    'ug':    'Uyghur',
    'uz':    'Uzbek',
    'vi':    'Vietnamese',
    'cy':    'Welsh',
    'xh':    'Xhosa',
    'yi':    'Yiddish',
    'yo':    'Yoruba',
    'zu':    'Zulu',
}


def detect_language(text: str) -> dict:
    """
    Detect the language of the given text.
    Returns {'code': 'en', 'name': 'English'} or error dict.
    """
    if not text or len(text.strip()) < 3:
        return {'error': 'Text too short to detect language'}
    try:
        code = detect(text.strip())
        name = LANGUAGES.get(code, code.upper())
        return {'code': code, 'name': name}
    except LangDetectException as e:
        logger.warning(f"Language detection failed: {e}")
        return {'error': 'Could not detect language', 'code': 'en', 'name': 'English'}


def translate_text(text: str, source_lang: str, target_lang: str) -> dict:
    """
    Translate text using Google Translator (free tier via deep-translator).

    Returns:
        {
          'translated_text': str,
          'source_language': str,
          'source_language_name': str,
          'target_language': str,
          'target_language_name': str,
          'char_count': int
        }
    or {'error': str}
    """
    if not text or not text.strip():
        return {'error': 'Input text is empty'}

    text = text.strip()
    if len(text) > 5000:
        return {'error': 'Text exceeds the 5,000 character limit'}

    # Auto-detect source language if requested
    resolved_source = source_lang
    if source_lang in ('auto', '', None):
        detected = detect_language(text)
        if 'error' in detected and 'code' not in detected:
            resolved_source = 'auto'
        else:
            resolved_source = detected.get('code', 'auto')

    try:
        translator = GoogleTranslator(source=resolved_source, target=target_lang)
        translated = translator.translate(text)

        if not translated:
            return {'error': 'Translation returned empty result'}

        # Resolve final source after translation (GoogleTranslator normalises 'auto')
        final_source = resolved_source if resolved_source != 'auto' else 'auto'

        return {
            'translated_text': translated,
            'source_language': final_source,
            'source_language_name': LANGUAGES.get(final_source, final_source.upper()),
            'target_language': target_lang,
            'target_language_name': LANGUAGES.get(target_lang, target_lang.upper()),
            'char_count': len(text)
        }

    except Exception as e:
        logger.error(f"Translation error: {e}")
        return {'error': f'Translation failed: {str(e)}'}


def translate_large_text(text: str, source_lang: str, target_lang: str,
                         chunk_size: int = 4500) -> dict:
    """
    Translate large blocks of text by splitting into chunks.
    Used for file translation where text may exceed API limits.
    """
    if not text.strip():
        return {'error': 'File contains no text'}

    chunks = _split_text(text, chunk_size)
    translated_chunks = []
    meta = None  # FIX: initialise before loop so it's always defined

    for i, chunk in enumerate(chunks):
        result = translate_text(chunk, source_lang, target_lang)
        if 'error' in result:
            return {'error': f'Translation failed at chunk {i+1}: {result["error"]}'}
        translated_chunks.append(result['translated_text'])
        if i == 0:
            meta = result  # capture language metadata from first chunk

    if not translated_chunks:
        return {'error': 'No translatable text found in the document.'}

    full_translation = '\n'.join(translated_chunks)

    # meta is guaranteed non-None here because translated_chunks is non-empty
    return {
        'translated_text':      full_translation,
        'source_language':      meta.get('source_language', source_lang),
        'source_language_name': meta.get('source_language_name', ''),
        'target_language':      target_lang,
        'target_language_name': LANGUAGES.get(target_lang, target_lang.upper()),
        'char_count':           len(text)
    }


def _split_text(text: str, max_size: int) -> list:
    """Split text into chunks at paragraph or sentence boundaries."""
    if len(text) <= max_size:
        return [text]

    chunks = []
    paragraphs = text.split('\n\n')
    current = ''

    for para in paragraphs:
        if len(current) + len(para) + 2 <= max_size:
            current = current + '\n\n' + para if current else para
        else:
            if current:
                chunks.append(current.strip())
            # If a single paragraph is too long, split by sentences
            if len(para) > max_size:
                sentences = para.replace('. ', '.|').replace('! ', '!|').replace('? ', '?|').split('|')
                current = ''
                for sentence in sentences:
                    if len(current) + len(sentence) + 1 <= max_size:
                        current = current + ' ' + sentence if current else sentence
                    else:
                        if current:
                            chunks.append(current.strip())
                        current = sentence
            else:
                current = para

    if current:
        chunks.append(current.strip())

    return chunks
