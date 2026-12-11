import re


def prepare_speakable_text(markdown_text: str) -> str:
    """Convert Markdown agent output into clean, natural text for browser TTS playback."""
    text = re.sub(r"```[\s\S]*?```", " Code snippet omitted. ", markdown_text)
    text = re.sub(r"`([^`]+)`", r"\1", text)
    text = re.sub(r"!\[[^\]]*\]\([^)]+\)", "", text)
    text = re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", text)
    text = re.sub(r"^\s{0,3}#{1,6}\s+", "", text, flags=re.MULTILINE)
    text = re.sub(r"[*_~>#]", "", text)
    text = re.sub(r"\s+", " ", text).strip()
    return text
