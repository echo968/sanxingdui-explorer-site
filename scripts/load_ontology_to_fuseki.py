"""Load the generated Turtle graph into the local Fuseki dataset."""
from __future__ import annotations

import os
import json
import sys
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen


ROOT = Path(__file__).resolve().parents[1]
RDF_FILE = ROOT / "rag" / "ontology-review" / "generated" / "relationship-graph.ttl"
DATA_URL = os.environ.get("FUSEKI_DATA_URL", "http://127.0.0.1:3030/sxd/data?default")
QUERY_URL = os.environ.get("FUSEKI_QUERY_URL", "http://127.0.0.1:3030/sxd/query")


def main() -> int:
    if not RDF_FILE.is_file():
        print("RDF file not found. Run `npm run ontology:build` first.", file=sys.stderr)
        return 2
    request = Request(
        DATA_URL,
        data=RDF_FILE.read_bytes(),
        headers={"Content-Type": "text/turtle; charset=utf-8", "Accept": "text/plain"},
        method="POST",
    )
    try:
        with urlopen(request, timeout=60) as response:
            print(f"Fuseki load complete: HTTP {response.status}; graph={RDF_FILE.relative_to(ROOT)}")
        query = Request(
            QUERY_URL,
            data=b"SELECT (COUNT(*) AS ?triples) WHERE { ?s ?p ?o }",
            headers={"Content-Type": "application/sparql-query; charset=utf-8", "Accept": "application/sparql-results+json"},
            method="POST",
        )
        with urlopen(query, timeout=30) as response:
            result = json.loads(response.read().decode("utf-8"))
        count = int(result["results"]["bindings"][0]["triples"]["value"])
        print(f"Fuseki SPARQL verification: {count} triples available at {QUERY_URL}")
        return 0 if count > 0 else 1
    except HTTPError as error:
        print(f"Fuseki load failed: HTTP {error.code}: {error.read().decode('utf-8', 'replace')[:1000]}", file=sys.stderr)
    except (URLError, TimeoutError) as error:
        print(f"Fuseki load failed: cannot reach {DATA_URL}: {error}", file=sys.stderr)
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
