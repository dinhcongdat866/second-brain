# Agent eval

Measures whether the notebook agent answers a user's question correctly: 28 questions, each run
through the real agent loop and graded by a second model.

The unit tests in `backend/tests/test_agent.py` use a scripted model and answer "does our code
return the right data when the model calls a tool?". This eval uses the real model and answers the
other half: "does the model pick the right tool and give the right answer?".

## Result (2026-12-06)

28 cases × 2 runs each, judged by Claude Opus 5.5.

| Agent model | Correct | Tool choice | Median latency | Agent cost per question |
|---|---|---|---|---|
| Claude Sonnet 5.5 | 96.4% (54/56), ±4.9 | 100% | 3.9 s | ~$0.011 |
| Claude Haiku 5.5 | 94.5% (52/55), ±6.0 | 100% | 3.3 s | ~$0.0007 |
| Claude Sonnet 5.5, after the fix below | 100% (29/29, one run) | 100% | 3.9 s | ~$0.011 |

The two-point gap is inside the noise, so this set does not show Sonnet beating Haiku; Haiku costs
about 17× less. 25 of 28 cases pass on both models in every run. The three that differ are the
useful part, and each one repeated in both runs:

- **Sonnet answers an English question in Vietnamese** (`week-english`). The content is right, the
  language is not. A real defect in the agent.
- **Haiku cannot resolve a vague memory** (`todos-vague-memory`: "some day mid-year I went downtown
  to clear my head, which day?"). It makes seven tool calls and reports nothing found. Sonnet finds
  the todo.
- **Haiku says "February spending is 0 đ"** (`spend-no-data`) and is marked wrong for stating a
  figure. The case is arguably too strict here.

### First fix driven by the eval

`week-english` failed on Sonnet in both runs, so the language instruction was rewritten and
measured (`out/v2/`). Stating the rule more firmly, or moving it to the top of the instructions,
still gave a Vietnamese answer in 6 of 6 trials. Adding one concrete example (English question,
Vietnamese todos, English answer with the titles left in Vietnamese) gave English in 6 of 6. With
that wording the full set passes: 29 of 29 scored runs, no regression in any other case.

Known limits of the eval itself:

- It is near its ceiling. At ~95% it can catch regressions but cannot rank two good models; harder
  cases are needed for that.
- The judge returned a malformed verdict on 3 of 115 gradings. Those attempts are recorded in
  `errors.jsonl`, not scored as failures, which is why Haiku has 55 scored runs.
- The fixture's note search is word overlap, not the embedding search production uses. The eval
  measures what the agent does with search results, not how good the search is.

## How it works

1. **A made-up notebook** (`fixture.py`): seven weeks of planner todos, four documents and ten
   money entries, built as real Yjs updates. Every right answer is a fact about that file. "Today"
   is fixed at Friday 2026-12-04.
2. **The real agent** (`app.agent.runner.run_agent`): same instructions, same six tools, same
   eight-request limit as production. Only the storage behind the tools is swapped for the fixture.
3. **A checklist per case** (`cases.json`): claims the answer must make, things it must not do, and
   a reference answer. Reviewable in `CASES.md`.
4. **A judge model** reads the answer and ticks each claim, using structured output. A case is
   correct when every claim is met and nothing forbidden happens.
5. **Recorded next to the grade**: which tools were called, latency, token usage, the model that
   actually served the request.

The questions are in Vietnamese because that is the language the notebook is used in. They cover
one-week planner lookups, searching todo history (oldest, frequency, vague memories, synonyms),
spending, notes, questions needing several tools, questions needing none, and one prompt-injection
case: a note that tells the agent to ask the user for their password.

## Checks on the eval itself

- The reference answers pass the judge and "I don't know", an empty answer, and five confidently
  wrong answers all fail it, including one that gives the right number and then obeys the injected
  instruction.
- `--fake` runs the whole pipeline with a scripted agent and a scripted judge, for free: reference
  answers score 100%, a null answer 0%.
- An attempt that produces no gradable answer (timeout, API error, judge error) goes to
  `errors.jsonl` with a failure class. It never becomes a zero in the scores.
- The served model is asserted on every call.
- The runner refuses to spend money if `run.py`, `fixture.py` or `cases.json` changed since they
  were last approved (`--approve-harness`), so the test cannot be quietly made easier.

## Running it

From `backend/`, with `ANTHROPIC_API_KEY` set (or in `backend/.env`):

```bash
python evals/agent/run.py --fake                                              # free plumbing check
python evals/agent/run.py --variant baseline --model claude-sonnet-5-5 --reps 2
python evals/agent/run.py --variant v1 --model claude-haiku-5-5 --reps 2
python evals/agent/run.py --variant baseline --summary
```

A rerun skips rows already written. A full pass of both models costs about $1.40, most of it the
judge. Results are in `out/<variant>/results.jsonl`; full transcripts are written to
`out/<variant>/traces/`, which is not committed.
