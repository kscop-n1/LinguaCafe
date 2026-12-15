# Reader response captures

`input.json` supplies ordered database rows and processed tokens with fixed IDs.
`responses.json` stores exact Laravel JSON response strings captured from baseline
`dce0343081ff917970d8e41c1cb2c796fa6f98c7`, with the repository's runtime config.
Tests never regenerate expectations. The rows are deliberately not deduplicated:
first-match selection and the original unique-word collection order are observable.

The cases include five supported languages, punctuation, missing words, empty
input, duplicate rows, and legacy numeric strings. The numeric case includes PHP
integer-overflow comparisons, which cannot be replaced by numeric coercion alone.
See `docs/assessment/2026-12-15-ws6-reader-preparation.md` for the capture protocol,
mutation checks, actual database/service response comparison and benchmark evidence.
