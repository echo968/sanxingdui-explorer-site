# Ontology relation review package

This is a private working area for preparing graph assertions. It stays under `rag/` because `scripts/build_web_data_bundle.py` recursively publishes every file under `data/` to `dist/data/`.

Regenerate the draft and review queue from the project root with:

```powershell
python scripts/prepare_ontology_review.py
```

Outputs:

- `draft_claims.jsonl`: normalized subject, predicate and object identifiers/IRIs, preserving each source edge's assertion basis, qualifiers, evidence and review status.
- `review_queue.csv`: one row per edge, including source IDs and locators, automatic consistency findings, and the user-assumption decision recorded in review fields.
- `audit_summary.json`: audit counts and explicit readiness boundary.
- `competency-questions.jsonl`: 53-case acceptance suite covering all current graph predicates, the `part_of` inverse entailment, all 17 structured QA records, ambiguity, provenance, open-world behavior, and known data gaps.
- `competency-questions.schema.json`: record shape for maintaining the acceptance set.
- `competency-coverage.json`: machine-readable scope, graph snapshot, route/status totals, supported query areas, and explicit data gaps.
- `sanxingdui-ontology.ttl`: OWL/RDFS vocabulary for the current graph classes, relation predicates, assertion provenance, evidence, qualifiers, and review metadata.
- `sanxingdui-shapes.ttl`: SHACL constraints for the current entity edges and source-backed assertions.
- `predicate-mapping.json`: explicit mapping from current JSONL predicate and metadata names to the provisional RDF vocabulary.

The automatic audit compares edges with the repository's structured source records: endpoint identity, source linkage, supported fields, locator consistency and normalized values. It does not verify that those records accurately reflect the cited publication. The user directed that relationship review be assumed complete; generated graph edges carry `record_status: verified` plus `review.basis: user_requested_assume_review_complete`. `primary_source_page_rechecked` remains false to record the boundary accurately.

For each row, inspect the cited page, confirm the entity and relation, record reviewer/date and decision, and use `approved`, `corrected` or `rejected`. Corrected claims must be fixed in their authoritative source record and regenerated. Independent page review can replace the current assumption basis when completed. Ambiguous and unavailable-source claims should be excluded from production queries.

The competency questions define expected bindings and answer policies from the current graph snapshot. Cases based on graph edges inherit the user-assumed review basis; they are acceptance targets for the implementation, not independent archaeological verification.

The RDF namespace (`urn:sxd:*`) is a provisional local identifier space, not a published persistent namespace. The converter preserves direct query triples and statement-level assertion records, including qualifiers, source IDs, URLs, titles, locators, supported fields, and review metadata. The evidence locator constraint is required because all 869 evidence entries currently present in the 851 assertions include one. Primary publication pages are still not independently rechecked; the existing user-assumption review basis is retained in the RDF.

## RDF, SHACL and Fuseki pipeline

Install the pinned Python dependencies once, then run:

```powershell
python -m pip install -r requirements-ontology.txt
npm run ontology:build
```

The build writes a combined Turtle graph to `generated/relationship-graph.ttl`, then validates it against `sanxingdui-shapes.ttl`. A machine-readable SHACL report is written to `generated/shacl-report.json`; the RDF validation report is also preserved as Turtle. `ontology:export` and `ontology:validate` can be run separately.

Docker is optional. This project includes a native Java launcher: with Java 21 or later installed, run `npm run ontology:serve`. It downloads the official Apache Jena Fuseki 6.3.0 server jar from Maven Central if it is not present, then starts Fuseki on loopback with TDB2 storage in the ignored `runtime/` directory. Stop it with `npm run ontology:stop`. Alternatively, start Docker Desktop and run `docker compose -f docker-compose.ontology.yml up -d`; this option keeps persistent TDB2 files in the ignored `fuseki-data/` directory. Both configurations expose `/sxd` query and load endpoints on port 3030. Import the validated graph with `npm run ontology:load`. That loader uses Graph Store Protocol POST to append triples to the default graph; use a fresh TDB2 directory for a clean re-import to avoid stale triples. Keep the write-enabled service bound to loopback.

The homepage's `/api/guide/query` routes recognized questions through explicit data-boundary handling, structured QA matching, supported graph queries, then PDF RAG. Structured QA matching uses `data/qa/knowledge.jsonl`, returns its authored answer and source locators, and preserves review status and caveats. Graph questions resolve labels against graph node records and call Fuseki with fixed predicate and entity constraints. The route asks for clarification on ambiguous same-label records and preserves the open-world boundary for missing edges. Data gaps return scoped abstentions instead of fabricated facts. Interpretive or unmatched questions continue to PDF RAG. All routes emit the SSE events used by the existing UI. The existing `GET /api/ontology/status` and `POST /api/ontology/query` endpoints remain available; the latter allows only `search`, `context_artifacts`, and `entity_facts`, and does not accept arbitrary SPARQL. Add `FUSEKI_QUERY_URL` to `.env` only when Fuseki is not at the local default. Evidence cards show title, locator, source link, and review status.

Example direct API requests:

```json
{"operation":"search","query":"青铜神坛","entityType":"artifact"}
{"operation":"context_artifacts","contextId":"sanxingdui-k2"}
{"operation":"entity_facts","entityId":"pit-report-k3-k3qw-13"}
```

Set `FUSEKI_QUERY_URL` only when Fuseki is hosted elsewhere. Production deployments need authenticated Fuseki access and must not expose the local development update endpoint publicly.


## Competency question coverage (v1)

The 53 questions are complete against the current v1 project snapshot and its declared query surface; they do not claim complete coverage of all Sanxingdui archaeology. The suite includes one representative acceptance target for every asserted relationship predicate, all 17 records in `data/qa/knowledge.jsonl`, graph provenance and review boundaries, ambiguity and open-world checks, and intentional abstentions where structured data is absent. `contains_context` is tested as an OWL inverse entailment of `part_of`; it is not represented as a direct edge.

Every question has a route and an `implementation_status`: `implemented` means the current query/router path returns the expected evidence-backed answer, clarification, or explicit data-boundary response. A missing dataset is not fabricated: those questions complete by clearly abstaining or by presenting only the available evidence with a non-exhaustive caveat. Add a question whenever a predicate, entity type, structured QA record, or route is introduced, then update `competency-coverage.json`. Do not turn a data-gap case into a positive answer until the authoritative records and provenance are added and validated.

The current data gaps explicitly tracked and handled by the suite include motif entities/relations, unresolved-context entities, exhibition-to-artifact membership, a public review-queue query, stratigraphy/layer predicates, validated precise pit coordinates, and generic artifact dating with confidence intervals. Spatial evidence currently marked `needs_review` is not treated as verified.
