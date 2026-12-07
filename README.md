# Private LLM Finder

**[Open the site](https://iskandeur.github.io/private-llm-finder/)**

Compare AI models and providers by who can read your prompts, quality, refusals and price.

## How it stays current

A GitHub Action runs every six hours:

1. `scripts/collect.mjs` reads public catalogues and benchmark data. No key, no AI. A source that fails keeps its last good data, shown with its date.
2. `scripts/verify.mjs` reopens each quoted privacy policy once a day and checks the sentence is still there.
3. `scripts/build.mjs` writes the static site, which is then published.

Provider records live in `data/records/providers.json`. They were gathered by AI agents. A storage or training claim counts only if its sentence was found on the company's own page. Anything else shows as unknown.

## Tests

- `bench/run.mjs`: 40 legitimate requests, original against uncensored models.
- `bench/quality.mjs`: 200 MMLU-Pro questions, same pairs.

Both need a Phala API key and stop at a small budget.

## Something wrong?

Open an issue with a link to the page that shows it. Providers are welcome to correct their own record.

## Credits

Epoch AI (CC BY 4.0), UGI Leaderboard (Apache-2.0), Private Inference Observatory (CC BY 4.0), MMLU-Pro (MIT), LobeHub Icons (MIT), Schibsted Grotesk (OFL). Logos belong to their owners. No ads, no affiliate links, no paid placement.
