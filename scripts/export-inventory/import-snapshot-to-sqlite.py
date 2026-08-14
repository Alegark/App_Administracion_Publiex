from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import sqlite3
import unicodedata
import uuid
from datetime import UTC, datetime
from decimal import Decimal, ROUND_HALF_UP
from pathlib import Path
from urllib.parse import unquote, urlparse


ROOT = Path(__file__).resolve().parents[2]
MIGRATION = ROOT / "crates" / "publiex-db" / "migrations" / "0001_catalog.sql"


def uuid7() -> str:
    timestamp_ms = int(datetime.now(UTC).timestamp() * 1000)
    random_bytes = bytearray(os.urandom(10))
    value = bytearray(timestamp_ms.to_bytes(6, "big") + random_bytes)
    value[6] = (value[6] & 0x0F) | 0x70
    value[8] = (value[8] & 0x3F) | 0x80
    return str(uuid.UUID(bytes=bytes(value)))


def exact_scaled(value: object, scale: int) -> int:
    decimal_value = Decimal(str(value)) * Decimal(scale)
    integral = decimal_value.quantize(Decimal("1"), rounding=ROUND_HALF_UP)
    if decimal_value != integral:
        raise ValueError(f"El valor {value!r} no es exacto para la escala {scale}")
    return int(integral)


def normalize_keyword(value: str) -> str:
    decomposed = unicodedata.normalize("NFKD", value)
    ascii_value = "".join(character for character in decomposed if not unicodedata.combining(character))
    return re.sub(r"\s+", " ", ascii_value.lower()).strip()


def storage_key_from_url(url: str) -> str:
    marker = "/storage/v1/object/public/products/"
    path = urlparse(url).path
    if marker not in path:
        raise ValueError(f"URL de imagen no reconocida: {url}")
    return unquote(path.split(marker, 1)[1])


def read_json(directory: Path, name: str) -> object:
    return json.loads((directory / name).read_text(encoding="utf-8"))


def import_snapshot(snapshot: Path, target: Path) -> dict[str, int]:
    snapshot = snapshot.resolve()
    target = target.resolve()
    staging_root = (ROOT / "migration-staging").resolve()
    if staging_root not in target.parents:
        raise ValueError("La base de este corte debe permanecer dentro de migration-staging")

    categories = read_json(snapshot, "categories.json")
    products = read_json(snapshot, "products.json")
    banners = read_json(snapshot, "banners.json")
    exchange_rates = read_json(snapshot, "exchange-rate.json")
    storage_objects = read_json(snapshot, "storage-objects.json")
    manifest_path = snapshot / "manifest.json"
    manifest_bytes = manifest_path.read_bytes()
    manifest = json.loads(manifest_bytes)

    target.parent.mkdir(parents=True, exist_ok=True)
    temporary = target.with_suffix(target.suffix + ".tmp")
    temporary.unlink(missing_ok=True)

    category_ids = {row["id"]: uuid7() for row in categories}
    product_ids = {row["id"]: uuid7() for row in products}
    storage_metadata = {
        (row["bucket_id"], row["name"]): row.get("metadata") or {} for row in storage_objects
    }
    now = datetime.now(UTC).isoformat()

    connection = sqlite3.connect(temporary)
    try:
        connection.execute("PRAGMA foreign_keys = ON")
        connection.execute("PRAGMA journal_mode = DELETE")
        connection.executescript(MIGRATION.read_text(encoding="utf-8"))
        connection.execute("BEGIN IMMEDIATE")

        for category in categories:
            connection.execute(
                "INSERT INTO categories VALUES (?, ?, ?, ?, 1, ?, ?)",
                (
                    category_ids[category["id"]],
                    category["id"],
                    category["name"],
                    category["slug"],
                    category["created_at"],
                    category["created_at"],
                ),
            )

        for product in products:
            product_id = product_ids[product["id"]]
            connection.execute(
                """INSERT INTO products(
                    id, legacy_id, category_id, name, slug, description,
                    base_price_minor_usd, lead_time_basis, lead_time_note,
                    is_active, is_web_visible, web_available_quantity, created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, 'unspecified', ?, 1, 1, ?, ?, ?)""",
                (
                    product_id,
                    product["id"],
                    category_ids[product["category_id"]],
                    product["name"],
                    product["slug"],
                    product.get("description"),
                    exact_scaled(product["base_price"], 100),
                    product.get("delivery_time"),
                    product.get("stock_quantity"),
                    product["created_at"],
                    product["updated_at"],
                ),
            )

            for position, variant in enumerate(product.get("sizes") or [], start=1):
                thickness = variant.get("acrylicThicknessCm")
                connection.execute(
                    """INSERT INTO product_variants(
                        id, product_id, sort_order, name, price_minor_usd,
                        measurements_text, acrylic_thickness_mm, acrylic_color, is_active
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)""",
                    (
                        uuid7(),
                        product_id,
                        position,
                        variant["name"],
                        exact_scaled(variant["price"], 100),
                        variant.get("measurements"),
                        exact_scaled(thickness, 10) if thickness is not None else None,
                        variant.get("acrylicColor"),
                    ),
                )

            seen_keywords: set[str] = set()
            keyword_position = 0
            for keyword in product.get("keywords") or []:
                normalized = normalize_keyword(keyword)
                if normalized in seen_keywords:
                    continue
                seen_keywords.add(normalized)
                keyword_position += 1
                connection.execute(
                    "INSERT INTO product_keywords VALUES (?, ?, ?, ?)",
                    (product_id, keyword_position, keyword, normalized),
                )

            for position, url in enumerate(product.get("images") or [], start=1):
                storage_key = storage_key_from_url(url)
                metadata = storage_metadata.get(("products", storage_key), {})
                connection.execute(
                    """INSERT INTO product_images(
                        id, product_id, sort_order, legacy_source_url, remote_url,
                        storage_key, mime_type, byte_size, source_etag, sync_status
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')""",
                    (
                        uuid7(),
                        product_id,
                        position,
                        url,
                        url,
                        storage_key,
                        metadata.get("mimetype"),
                        metadata.get("size"),
                        metadata.get("eTag"),
                    ),
                )

            for position, discount in enumerate(product.get("discount_tiers") or [], start=1):
                connection.execute(
                    """INSERT INTO quantity_discounts(
                        id, product_id, sort_order, minimum_quantity,
                        amount_off_minor_usd, is_active
                    ) VALUES (?, ?, ?, ?, ?, 1)""",
                    (
                        uuid7(),
                        product_id,
                        position,
                        discount["threshold"],
                        exact_scaled(discount["amountOffUsd"], 100),
                    ),
                )

        for rate in exchange_rates:
            connection.execute(
                "INSERT INTO exchange_rates VALUES (?, ?, ?, ?, ?)",
                (uuid7(), rate["id"], rate["key"], exact_scaled(rate["usd_to_bs"], 10_000), rate["updated_at"]),
            )

        for banner in banners:
            connection.execute(
                "INSERT INTO banners VALUES (?, ?, ?, ?, NULL, ?, 1, ?)",
                (
                    uuid7(),
                    banner["id"],
                    product_ids.get(banner.get("product_id")),
                    banner["storage_path"],
                    banner["position"],
                    banner["created_at"],
                ),
            )

        connection.execute(
            "INSERT INTO import_runs VALUES (?, ?, ?, ?, ?, ?, 'completed')",
            (
                uuid7(),
                manifest["source"]["provider"],
                manifest["source"]["project_id"],
                manifest["captured_at_utc"],
                hashlib.sha256(manifest_bytes).hexdigest(),
                now,
            ),
        )
        connection.commit()

        integrity = connection.execute("PRAGMA integrity_check").fetchone()[0]
        foreign_keys = connection.execute("PRAGMA foreign_key_check").fetchall()
        if integrity != "ok" or foreign_keys:
            raise RuntimeError(f"SQLite inválida: integrity={integrity}, foreign_keys={foreign_keys}")

        counts = {
            table: connection.execute(f"SELECT count(*) FROM {table}").fetchone()[0]
            for table in (
                "categories",
                "products",
                "product_variants",
                "product_images",
                "product_keywords",
                "quantity_discounts",
                "banners",
                "exchange_rates",
            )
        }
    except Exception:
        connection.rollback()
        connection.close()
        temporary.unlink(missing_ok=True)
        raise
    else:
        connection.close()

    os.replace(temporary, target)
    return counts


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("snapshot", type=Path)
    parser.add_argument("target", type=Path)
    args = parser.parse_args()
    counts = import_snapshot(args.snapshot, args.target)
    print(json.dumps({"database": str(args.target.resolve()), "counts": counts}, indent=2))


if __name__ == "__main__":
    main()
