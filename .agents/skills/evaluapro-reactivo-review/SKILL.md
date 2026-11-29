---
name: evaluapro-reactivo-review
description: Create, audit, import, or revise automatically gradable EvaluaPro question-bank items with source traceability, one canonical topic each, verified answer keys, and plausible distractors. Use before exam blueprint preview or publication.
---

# EvaluaPro reactivo authoring and review

Create questions only for taught outcomes in the accepted blueprint. Use EvaluaPro's canonical bank/API or its documented import contract; do not inject directly into SQLite or the legacy bank. Read `docs/specs/SPEC-061_banco_reactivos_ia_versionado.spec.md`, approved `docs/specs/SPEC-152_verificacion-semantica-claves-reactivos.spec.md` and, for XLSX, `docs/contracts/reactivos-xlsx.v1.md` before producing a payload.

## Authoring constraints

- Use the scoring format requested and supported by the target template. For current OMR, use exactly five ordered options A–E and exactly one correct answer.
- Give every item one canonical `temaId`, one observable outcome, and source provenance. If a batch covers multiple themes, set `temaId` per item; do not copy the whole theme list to every item.
- Ask one unambiguous question. Include necessary data and units; define assumptions. Avoid accidental clues, double negatives, “all/none of the above,” overlapping answers, and irrelevant reading load.
- Make all distractors plausible for a learner with a specific misconception or reasoning error. Keep options parallel in grammar, specificity, units, and approximate length. Never make the key conspicuously longer or more qualified.
- Difficulty metadata is a hypothesis until calibrated from valid, persisted student responses. Do not present a generated label as measured difficulty or psychometric evidence.

## Verify every item independently

This gate applies to **every item and every exam format**, including manually authored, AI-generated, imported, partial, global, practice, diagnostic, and other exams. Structural validation (one option marked correct) is never evidence that the key is factually correct.

For each item, identify its source activity/outcome and independently solve the stem **before looking at the proposed key**. Record the derived answer, then compare it with the keyed option. For calculations, show the equation, substitute the given values, carry units, and test rounding/boundary assumptions. For conceptual, interpretive, or case questions, consult reliable primary/authoritative sources appropriate to the subject and cite the exact source or section supporting the answer. ChatGPT Web or another search tool may locate sources, but the cited primary source—not the generated summary—is the evidence. Do not use the bank's key, an answer generator, or a prior grade as the independent source of truth.

Inspect every option: explain why each distractor is wrong under the stated facts and which misconception it represents; verify that no distractor is reasonably defensible. Reject or rewrite any item with multiple defensible keys, missing assumptions, unsupported or time-sensitive facts, ambiguous theme, or an obvious giveaway. If evidence conflicts or no source resolves the question, quarantine it and do not publish it.

The verification record must identify the exact item version/content hash, independently derived answer, keyed answer, concise reasoning, source citations (or calculation/derivation), disposition, reviewer, and review date. Any change to the stem, options, assumptions, or key invalidates the record and requires a fresh review.

Review the complete exam set too: topic balance, repeated stems/keys, answer-position pattern, cognitive-level coverage, redundancy, and source gaps. Balance answer positions only after correctness is fixed; never alter a correct key to force a distribution.

## EvaluaPro lifecycle

1. Generate/import a draft batch with stable `externalKey`, canonical IDs, provenance, and `temaId` per item.
2. Run read-only preview. Inspect every row, topic, conflict, version, answer, and content hash; revise and preview again after any change. Confirm that the verification record binds to the exact content hash.
3. Confirm the exact reviewed `planHash` and payload. Handle version conflicts explicitly; never overwrite a published version.
4. Move drafts to review only after every item has a complete, hash-matched independent verification record. A reviewer must attest that the derived answer matches the key and no other option is defensible. Publish explicitly only after this gate passes. Confirm the published version and topic before including it in any exam blueprint.
5. Preserve source-to-item and item-version-to-blueprint traceability. Keep student PII out of provenance and logs.

## Rejection conditions

Do not publish or include in an exam blueprint any item with an unchecked answer key, absent/stale/hash-mismatched verification record, unsupported content, unsafe markup/remote assets, missing/mismatched canonical IDs, multiple correct answers, low-quality distractors, unscorable response types, or ambiguous topic mapping. Report each failed item and the minimum correction needed. If the application cannot enforce the verification gate, stop before publication and report that capability gap; skill instructions alone do not prove the application blocked an invalid publish.
