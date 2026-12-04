import os

# The library prints a start-up banner on first use; keep it out of the server log.
os.environ.setdefault("PYDANTIC_AI_NO_BANNER", "1")
