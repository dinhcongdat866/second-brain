"""Shared pieces of the backend's one-shot Claude calls."""

# Classification, money parsing and the weekly report: short, structured, high volume.
HELPER_MODEL = "claude-haiku-5-5"

# The answers are a line or two of JSON. This is room for the model to think
# first, which it does by default and which counts toward max_tokens.
THINKING_ROOM = 1024

# Lowest effort: the model thinks little, and skips thinking on simple inputs.
LOW_EFFORT = {"effort": "low"}


def reply_text(response) -> str:
    """The text of a reply. Its first content block may be a thinking block."""
    return "".join(block.text for block in response.content if block.type == "text").strip()
