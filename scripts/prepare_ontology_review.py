#!/usr/bin/env python3
"""Create a private, reproducible pre-review package for graph assertions.

This script checks graph records against their structured source records. It
does not verify the original publications and never approves an assertion.
Outputs live under rag/ so the static data bundler cannot publish the review
queue accidentally.
"""

from __future__ import annotations

import csv
import json
import re
from collections import Counter
from pathlib import Path
from typing import Any


ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data"
OUTPUT = ROOT / "rag" / "ontology-review"
NODE_PATH = DATA / "graph" / "nodes.jsonl"
EDGE_PATH = DATA / "graph" / "edges.jsonl"

CLASS_NS = "urn:sxd:class:"
PROPERTY_NS = "urn:sxd:property:"
ENTITY_NS = "urn:sxd:entity:"

PREDICATE_SOURCE_FIELDS = {
    "contains_context": {"context_ids"},
    "part_of": {"site_id"},
    "covers_context": {"context_ids"},
    "associated_with_site": {"discovery.context"},
    "found_in": {"discovery.excavation_unit"},
    "found_in_unresolved_context": {"discovery.excavation_unit"},
    "documented_in": {"report_ids"},
    "covers_context": {"contexts_covered"},
    "has_catalog_motif": {"catalog_motifs", "motifs"},
    "has_material_or_technique_label": {"materials_and_techniques"},
}

PIT_ALIASES: dict[str, str] = {}
for number in range(1, 9):
    chinese = "零一二三四五六七八九十"[number]
    pit_id = f"sanxingdui-k{number}"
    for alias in (f"{number}号祭祀坑", f"{number}号坑", f"K{number}", f"{chinese}号祭祀坑", f"{chinese}号坑"):
        PIT_ALIASES[alias] = pit_id


def read_jsonl(path: Path) -> list[dict[str, Any]]:
    rows = []
    with path.open("r", encoding="utf-8-sig") as stream:
        for line_number, line in enumerate(stream, start=1):
            if not line.strip():
                continue
            try:
                rows.append(json.loads(line))
            except json.JSONDecodeError as error:
                raise ValueError(f"Invalid JSONL at {path}:{line_number}: {error}") from error
    return rows


def write_jsonl(path: Path, rows: list[dict[str, Any]]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(
        "".join(json.dumps(row, ensure_ascii=False, separators=(",", ":")) + "\n" for row in rows),
        encoding="utf-8",
    )


def local_name(value: str) -> str:
    parts = re.split(r"[^A-Za-z0-9]+", value)
    return "".join(part[:1].upper() + part[1:] for part in parts if part)


def dotted_value(record: dict[str, Any], key: str) -> Any:
    value: Any = record
    for part in key.split("."):
        if not isinstance(value, dict):
            return None
        value = value.get(part)
    return value


def endpoint_key(endpoint: dict[str, Any]) -> tuple[str, str]:
    return str(endpoint.get("type", "")), str(endpoint.get("id", ""))


def source_record_check(edge: dict[str, Any], records: dict[tuple[str, str], dict[str, Any]]) -> tuple[list[str], list[str], dict[str, Any] | None]:
    errors: list[str] = []
    warnings: list[str] = []
    subject = edge.get("subject") or {}
    record = records.get(endpoint_key(subject))
    if record is None:
        errors.append("subject_source_record_not_found")
        return errors, warnings, None

    expected_fields = PREDICATE_SOURCE_FIELDS.get(str(edge.get("predicate")))
    if edge.get("predicate") == "covers_context":
        expected_fields = {"contexts_covered"} if (edge.get("subject") or {}).get("type") == "report" else {"context_ids"}
    if (edge.get("qualifiers") or {}).get("record_set") == "pit_report_finds":
        if edge.get("predicate") == "found_in":
            expected_fields = {"discovery"}
        elif edge.get("predicate") == "documented_in":
            expected_fields = None
    if expected_fields is None:
        warnings.append("predicate_has_no_registered_source_field_rule")

    record_sources = {str(item.get("source_id")): item for item in record.get("sources", []) if item.get("source_id")}
    for evidence in edge.get("evidence", []):
        source_id = str(evidence.get("source_id", ""))
        source = record_sources.get(source_id)
        if source is None:
            errors.append(f"evidence_source_not_in_subject_record:{source_id or '<empty>'}")
            continue
        if evidence.get("url") != source.get("url"):
            errors.append(f"evidence_url_mismatch:{source_id}")
        if evidence.get("title") != source.get("title"):
            warnings.append(f"evidence_title_mismatch:{source_id}")
        if evidence.get("locator") != source.get("locator"):
            errors.append(f"evidence_locator_mismatch:{source_id}")
        actual_supports = set(evidence.get("supports", []))
        source_supports = set(source.get("supports", []))
        if not actual_supports.issubset(source_supports):
            errors.append(f"evidence_supports_not_in_source_record:{source_id}")
        if expected_fields and not expected_fields.intersection(actual_supports):
            errors.append(f"evidence_does_not_support_predicate:{source_id}")

    if not edge.get("evidence"):
        errors.append("evidence_missing")
    return errors, warnings, record


def value_mapping_check(edge: dict[str, Any], record: dict[str, Any] | None, node_map: dict[tuple[str, str], dict[str, Any]], records: dict[tuple[str, str], dict[str, Any]]) -> list[str]:
    errors: list[str] = []
    if record is None:
        return ["source_record_unavailable"]
    predicate = edge.get("predicate")
    subject = edge.get("subject") or {}
    obj = edge.get("object") or {}
    qualifiers = edge.get("qualifiers") or {}
    object_id = obj.get("id")
    object_label = obj.get("label")

    if predicate == "contains_context":
        if object_id not in record.get("context_ids", []): errors.append("context_not_listed_by_site_record")
    elif predicate == "part_of":
        if object_id != record.get("site_id"): errors.append("site_id_differs_from_context_record")
    elif predicate == "covers_context":
        context_ids = record.get("contexts_covered", []) if subject.get("type") == "report" else record.get("context_ids", [])
        if object_id not in context_ids: errors.append("context_not_listed_by_subject_record")
    elif predicate == "documented_in":
        if subject.get("type") == "event":
            if object_id not in record.get("report_ids", []): errors.append("report_not_listed_by_event_record")
        elif subject.get("type") == "artifact":
            report = records.get(("report", str(object_id)))
            artifact_source_ids = {item.get("source_id") for item in record.get("sources", [])}
            report_source_ids = {item.get("source_id") for item in (report or {}).get("sources", [])}
            if not artifact_source_ids.intersection(report_source_ids): errors.append("artifact_report_source_ids_do_not_match")
    elif predicate == "associated_with_site":
        discovery = record.get("discovery") or {}
        if object_id != discovery.get("site_id"): errors.append("site_id_differs_from_artifact_record")
        if qualifiers.get("source_label") != discovery.get("context"): errors.append("source_label_differs_from_artifact_context")
    elif predicate in {"found_in", "found_in_unresolved_context"}:
        discovery = record.get("discovery") or {}
        raw = discovery.get("excavation_unit")
        if qualifiers.get("source_label") != raw: errors.append("source_label_differs_from_excavation_unit")
        if predicate == "found_in":
            if PIT_ALIASES.get(str(raw)) != object_id: errors.append("pit_alias_does_not_resolve_to_object")
        elif object_label != raw or obj.get("type") != "unresolved_context":
            errors.append("unresolved_context_does_not_preserve_source_label")
    elif predicate == "has_catalog_motif":
        values = record.get("catalog_motifs", []) + record.get("motifs", [])
        if object_label not in values: errors.append("motif_label_not_in_artifact_record")
    elif predicate == "has_material_or_technique_label":
        if object_label not in record.get("materials_and_techniques", []): errors.append("term_not_in_materials_or_techniques")

    if endpoint_key(subject) not in node_map: errors.append("subject_node_missing")
    if endpoint_key(obj) not in node_map: errors.append("object_node_missing")
    for endpoint_name, endpoint in (("subject", subject), ("object", obj)):
        node = node_map.get(endpoint_key(endpoint))
        if node and node.get("label") != endpoint.get("label"):
            errors.append(f"{endpoint_name}_label_differs_from_node")
    return errors


def main() -> None:
    nodes = read_jsonl(NODE_PATH)
    edges = read_jsonl(EDGE_PATH)
    node_map = {(str(node.get("entity_type", "")), str(node.get("id", ""))): node for node in nodes}
    if len(node_map) != len(nodes):
        raise ValueError("Duplicate node identity (entity_type, id) found")

    records: dict[tuple[str, str], dict[str, Any]] = {}
    for node in nodes:
        relative = node.get("record_path")
        if not relative:
            continue
        path = ROOT / Path(str(relative))
        if not path.exists():
            continue
        for record in read_jsonl(path):
            record_type = record.get("record_type")
            record_type = {"site": "site", "context": "context", "event": "event", "report": "report"}.get(record_type, "artifact")
            records[(record_type, str(record.get("id", "")))] = record

    draft_claims: list[dict[str, Any]] = []
    audit_rows: list[dict[str, Any]] = []
    seen_edge_ids: set[str] = set()
    for edge in edges:
        edge_id = str(edge.get("id", ""))
        duplicate_id = edge_id in seen_edge_ids
        seen_edge_ids.add(edge_id)
        source_errors, source_warnings, source_record = source_record_check(edge, records)
        value_errors = value_mapping_check(edge, source_record, node_map, records)
        if duplicate_id: value_errors.append("duplicate_edge_id")
        errors = source_errors + value_errors
        review_status = str(edge.get("record_status", "needs_review"))
        review_meta = edge.get("review") or {}
        assumed_review = review_status == "verified" and review_meta.get("basis") == "user_requested_assume_review_complete"
        if review_status != "needs_review" and not assumed_review:
            source_warnings.append(f"unrecognized_review_state:{review_status}")

        subject = edge.get("subject") or {}
        obj = edge.get("object") or {}
        predicate = str(edge.get("predicate", ""))
        evidence = edge.get("evidence", [])
        audit_state = "structural_error" if errors else ("verified_by_user_assumption_primary_source_not_rechecked" if assumed_review else "structured_source_match_pending_primary_source_review")
        claim = {
            "claim_id": edge_id,
            "subject": {**subject, "iri": ENTITY_NS + str(subject.get("id", "")), "class_iri": CLASS_NS + local_name(str(subject.get("type", "Unknown")))},
            "predicate": {"id": predicate, "iri": PROPERTY_NS + local_name(predicate)},
            "object": {**obj, "iri": ENTITY_NS + str(obj.get("id", "")), "class_iri": CLASS_NS + local_name(str(obj.get("type", "Unknown")))},
            "assertion_basis": edge.get("assertion_basis"),
            "qualifiers": edge.get("qualifiers", {}),
            "evidence": evidence,
            "record_status": review_status,
            "review": {"machine_audit": audit_state, "decision": review_meta.get("decision"), "basis": review_meta.get("basis"), "primary_source_page_rechecked": bool(review_meta.get("primary_source_page_rechecked")), "errors": errors, "warnings": source_warnings},
        }
        draft_claims.append(claim)
        audit_rows.append({
            "claim_id": edge_id,
            "subject_type": subject.get("type"), "subject_id": subject.get("id"), "subject_label": subject.get("label"),
            "predicate": predicate,
            "object_type": obj.get("type"), "object_id": obj.get("id"), "object_label": obj.get("label"),
            "assertion_basis": edge.get("assertion_basis"), "qualifiers_json": json.dumps(edge.get("qualifiers", {}), ensure_ascii=False),
            "source_ids": ";".join(str(item.get("source_id", "")) for item in evidence),
            "source_locators": " | ".join(str(item.get("locator", "")) for item in evidence),
            "machine_audit": audit_state,
            "errors": ";".join(errors), "warnings": ";".join(source_warnings),
            "review_basis": review_meta.get("basis", ""), "primary_source_page_rechecked": str(bool(review_meta.get("primary_source_page_rechecked", False))).lower(),
            "reviewer": "user_assumption" if assumed_review else "", "reviewed_at": review_meta.get("reviewed_at", ""),
            "decision": review_meta.get("decision", ""), "decision_note": "Page-level source recheck not performed by the agent." if assumed_review else "",
        })

    OUTPUT.mkdir(parents=True, exist_ok=True)
    write_jsonl(OUTPUT / "draft_claims.jsonl", draft_claims)
    with (OUTPUT / "review_queue.csv").open("w", encoding="utf-8-sig", newline="") as stream:
        writer = csv.DictWriter(stream, fieldnames=list(audit_rows[0]) if audit_rows else [])
        if audit_rows:
            writer.writeheader()
            writer.writerows(audit_rows)

    counts = Counter(row["machine_audit"] for row in audit_rows)
    summary = {
        "input_nodes": len(nodes), "input_edges": len(edges), "draft_claims": len(draft_claims),
        "machine_audit_counts": dict(counts),
        "claims_approved_by_user_assumption": sum(row["decision"] == "approved_by_user_assumption" for row in audit_rows),
        "primary_source_pages_rechecked": sum(row["primary_source_page_rechecked"] == "true" for row in audit_rows),
        "formal_graph_ready_under_requested_assumption": not any(row["errors"] for row in audit_rows),
        "independently_primary_source_verified": False,
        "note": "The user directed that relationship review be assumed complete. The graph records that decision explicitly. Machine checks compare graph edges with structured source records; they do not verify original publication pages.",
        "iri_namespaces": {"class": CLASS_NS, "property": PROPERTY_NS, "entity": ENTITY_NS},
        "input_files": [str(NODE_PATH.relative_to(ROOT)), str(EDGE_PATH.relative_to(ROOT))],
        "outputs": ["draft_claims.jsonl", "review_queue.csv"],
    }
    (OUTPUT / "audit_summary.json").write_text(json.dumps(summary, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(summary, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
