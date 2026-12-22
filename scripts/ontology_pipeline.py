"""Convert the relationship JSONL graph to RDF and validate it with SHACL."""
from __future__ import annotations

import argparse
import json
import sys
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import quote

from rdflib import Graph, Literal, Namespace, RDF, RDFS, URIRef, XSD
from rdflib.namespace import OWL


ROOT = Path(__file__).resolve().parents[1]
REVIEW = ROOT / "rag" / "ontology-review"
NODES = ROOT / "data" / "graph" / "nodes.jsonl"
EDGES = ROOT / "data" / "graph" / "edges.jsonl"
ONTOLOGY = REVIEW / "sanxingdui-ontology.ttl"
SHAPES = REVIEW / "sanxingdui-shapes.ttl"
OUTPUT = REVIEW / "generated" / "relationship-graph.ttl"
REPORT = REVIEW / "generated" / "shacl-report.ttl"
REPORT_JSON = REVIEW / "generated" / "shacl-report.json"
MAPPING_PATH = REVIEW / "predicate-mapping.json"

CLASS = Namespace("urn:sxd:class:")
PROP = Namespace("urn:sxd:property:")
ENTITY = Namespace("urn:sxd:entity:")
EX = Namespace("urn:sxd:assertion:")
EVIDENCE = Namespace("urn:sxd:evidence:")
QUALIFIER = Namespace("urn:sxd:qualifier:")

TYPE_TO_CLASS = {
    "artifact": "Artifact",
    "site": "Site",
    "context": "ArchaeologicalContext",
    "event": "ArchaeologicalEvent",
    "report": "Report",
    "motif": "Motif",
    "material_or_technique": "MaterialOrTechnique",
    "technique": "Technique",
    "exhibition": "Exhibition",
    "unresolved_context": "UnresolvedContext",
    "described_artifact": "DescribedArtifact",
    "described_fragment_group": "DescribedFragmentGroup",
    "reconstructed_complex": "ReconstructedComplex",
}


def read_jsonl(path: Path) -> list[dict]:
    if not path.is_file():
        raise FileNotFoundError(f"Required input file not found: {path}")
    rows = []
    for line_number, line in enumerate(path.read_text(encoding="utf-8-sig").splitlines(), 1):
        if not line.strip():
            continue
        try:
            value = json.loads(line)
        except json.JSONDecodeError as error:
            raise ValueError(f"{path}:{line_number}: invalid JSON: {error.msg}") from error
        if not isinstance(value, dict):
            raise ValueError(f"{path}:{line_number}: each JSONL row must be an object")
        rows.append(value)
    return rows


def entity_iri(entity_type: str, identifier: str) -> URIRef:
    if entity_type not in TYPE_TO_CLASS:
        raise ValueError(f"Unknown graph entity type: {entity_type!r}")
    return URIRef(str(ENTITY) + quote(identifier, safe="-._~"))


def add_optional_literal(graph: Graph, subject: URIRef, predicate: URIRef, value: object) -> None:
    if value is not None and value != "":
        graph.add((subject, predicate, Literal(str(value))))


def build_graph(nodes: list[dict], edges: list[dict], mapping: dict) -> Graph:
    graph = Graph()
    graph.bind("sxdClass", CLASS)
    graph.bind("sxdProp", PROP)
    graph.bind("sxd", ENTITY)
    graph.bind("rdf", RDF)
    graph.bind("rdfs", RDFS)
    graph.bind("owl", OWL)
    graph.bind("xsd", XSD)
    graph.parse(ONTOLOGY, format="turtle")

    node_by_key: dict[tuple[str, str], dict] = {}
    for node in nodes:
        identifier = str(node.get("id", ""))
        entity_type = str(node.get("entity_type", ""))
        label = node.get("label")
        if not identifier or not label:
            raise ValueError(f"Graph node must have a non-empty id and label: {node!r}")
        key = (entity_type, identifier)
        if key in node_by_key:
            raise ValueError(f"Duplicate graph node: {key!r}")
        iri = entity_iri(entity_type, identifier)
        node_by_key[key] = node
        graph.add((iri, RDF.type, CLASS[TYPE_TO_CLASS[entity_type]]))
        graph.add((iri, RDFS.label, Literal(str(label), lang="zh")))
        add_optional_literal(graph, iri, PROP.RecordPath, node.get("record_path"))
        add_optional_literal(graph, iri, PROP.ResolutionStatus, node.get("resolution_status"))
        add_optional_literal(graph, iri, PROP.ContextId, node.get("context_id"))

    predicate_map = mapping.get("predicates", {})
    for edge in edges:
        edge_id = str(edge.get("id", ""))
        subject = edge.get("subject") or {}
        obj = edge.get("object") or {}
        if not edge_id or not subject.get("id") or not obj.get("id"):
            raise ValueError(f"Graph edge is missing id or endpoint: {edge!r}")
        subject_key = (subject.get("type"), subject.get("id"))
        object_key = (obj.get("type"), obj.get("id"))
        if subject_key not in node_by_key or object_key not in node_by_key:
            raise ValueError(f"Edge {edge_id} points to a node absent from nodes.jsonl")
        slug = edge.get("predicate")
        predicate_spec = predicate_map.get(slug)
        if not predicate_spec:
            raise ValueError(f"Edge {edge_id} uses unmapped predicate {slug!r}")

        subject_iri = entity_iri(*subject_key)
        object_iri = entity_iri(*object_key)
        predicate_iri = URIRef(predicate_spec["iri"])
        # Keep the direct semantic edge for SPARQL, and a linked assertion
        # resource for evidence, qualifiers, and review provenance.
        graph.add((subject_iri, predicate_iri, object_iri))

        assertion = URIRef(str(EX) + quote(edge_id, safe="-._~"))
        graph.add((assertion, RDF.type, CLASS.Assertion))
        graph.add((assertion, PROP.AssertionSubject, subject_iri))
        graph.add((assertion, PROP.AssertionPredicate, Literal(str(predicate_iri), datatype=XSD.anyURI)))
        graph.add((assertion, PROP.AssertionObject, object_iri))
        add_optional_literal(graph, assertion, PROP.AssertionBasis, edge.get("assertion_basis"))
        add_optional_literal(graph, assertion, PROP.RecordStatus, edge.get("record_status"))

        review = edge.get("review") or {}
        review_basis = review.get("basis") or "not_reviewed"
        graph.add((assertion, PROP.ReviewBasis, Literal(str(review_basis))))
        add_optional_literal(graph, assertion, PROP.ReviewDecision, review.get("decision"))
        if review.get("reviewed_at"):
            graph.add((assertion, PROP.ReviewedAt, Literal(str(review["reviewed_at"]), datatype=XSD.date)))
        graph.add((assertion, PROP.PrimarySourcePageRechecked, Literal(bool(review.get("primary_source_page_rechecked", False)), datatype=XSD.boolean)))

        evidence_rows = edge.get("evidence") or []
        if not evidence_rows:
            raise ValueError(f"Edge {edge_id} has no evidence; refusing RDF conversion")
        for index, evidence in enumerate(evidence_rows):
            evidence_iri = URIRef(str(EVIDENCE) + quote(edge_id, safe="-._~") + f"/{index + 1}")
            graph.add((evidence_iri, RDF.type, CLASS.Evidence))
            graph.add((assertion, PROP.HasEvidence, evidence_iri))
            add_optional_literal(graph, evidence_iri, PROP.SourceId, evidence.get("source_id"))
            if evidence.get("url"):
                graph.add((evidence_iri, PROP.SourceUrl, Literal(str(evidence["url"]), datatype=XSD.anyURI)))
            add_optional_literal(graph, evidence_iri, PROP.SourceTitle, evidence.get("title"))
            add_optional_literal(graph, evidence_iri, PROP.SourceLocator, evidence.get("locator"))
            for field in evidence.get("supports", []):
                graph.add((evidence_iri, PROP.SupportsField, Literal(str(field))))

        qualifiers = edge.get("qualifiers") or {}
        for index, (name, value) in enumerate(sorted(qualifiers.items())):
            qualifier_iri = URIRef(str(QUALIFIER) + quote(edge_id, safe="-._~") + f"/{index + 1}")
            graph.add((qualifier_iri, RDF.type, CLASS.Qualifier))
            graph.add((assertion, PROP.HasQualifier, qualifier_iri))
            graph.add((qualifier_iri, PROP.QualifierName, Literal(str(name))))
            encoded_value = value if isinstance(value, str) else json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
            graph.add((qualifier_iri, PROP.QualifierValue, Literal(encoded_value)))

    return graph


def export_graph() -> tuple[Graph, list[dict], list[dict]]:
    nodes = read_jsonl(NODES)
    edges = read_jsonl(EDGES)
    mapping = json.loads(MAPPING_PATH.read_text(encoding="utf-8"))
    graph = build_graph(nodes, edges, mapping)
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    graph.serialize(destination=OUTPUT, format="turtle", encoding="utf-8")
    print(f"RDF exported: {len(nodes)} nodes, {len(edges)} assertions, {len(graph)} triples -> {OUTPUT.relative_to(ROOT)}")
    return graph, nodes, edges


def validate_graph(graph: Graph) -> bool:
    try:
        from pyshacl import validate
    except ImportError as error:
        raise RuntimeError("SHACL validator missing. Install with: python -m pip install -r requirements-ontology.txt") from error

    shapes = Graph().parse(SHAPES, format="turtle")
    ontology = Graph().parse(ONTOLOGY, format="turtle")
    conforms, report_graph, report_text = validate(
        data_graph=graph,
        shacl_graph=shapes,
        ont_graph=ontology,
        inference="rdfs",
        abort_on_first=False,
        meta_shacl=True,
        advanced=False,
    )
    REPORT.parent.mkdir(parents=True, exist_ok=True)
    report_graph.serialize(destination=REPORT, format="turtle", encoding="utf-8")
    results = []
    for result in report_graph.subjects(RDF.type, URIRef("http://www.w3.org/ns/shacl#ValidationResult")):
        results.append({
            "focus_node": str(next(report_graph.objects(result, URIRef("http://www.w3.org/ns/shacl#focusNode")), "")),
            "result_path": str(next(report_graph.objects(result, URIRef("http://www.w3.org/ns/shacl#resultPath")), "")),
            "message": str(next(report_graph.objects(result, URIRef("http://www.w3.org/ns/shacl#resultMessage")), "")),
            "severity": str(next(report_graph.objects(result, URIRef("http://www.w3.org/ns/shacl#resultSeverity")), "")),
        })
    REPORT_JSON.write_text(json.dumps({
        "conforms": bool(conforms),
        "validated_at": datetime.now(timezone.utc).isoformat(),
        "data_file": str(OUTPUT.relative_to(ROOT)),
        "shapes_file": str(SHAPES.relative_to(ROOT)),
        "result_count": len(results),
        "results": results,
        "summary": str(report_text),
    }, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(report_text)
    print(f"SHACL report: {REPORT_JSON.relative_to(ROOT)}")
    return bool(conforms)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("command", choices=("export", "validate", "build"), help="export RDF, validate generated RDF, or do both")
    args = parser.parse_args()
    try:
        if args.command in ("export", "build"):
            graph, _, _ = export_graph()
        else:
            if not OUTPUT.is_file():
                raise FileNotFoundError(f"RDF file not found; run `python scripts/ontology_pipeline.py export` first: {OUTPUT}")
            graph = Graph().parse(OUTPUT, format="turtle")
        if args.command in ("validate", "build"):
            return 0 if validate_graph(graph) else 1
        return 0
    except Exception as error:
        print(f"Ontology pipeline failed: {error}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
