use std::{env, process::ExitCode};

use publiex_db::{LocalDatabase, is_ready};
use turso::Connection;

const EXPECTED_COUNTS: [(&str, i64); 8] = [
    ("categories", 7),
    ("products", 36),
    ("product_variants", 98),
    ("product_images", 77),
    ("product_keywords", 155),
    ("quantity_discounts", 8),
    ("banners", 1),
    ("exchange_rates", 1),
];

#[tokio::main]
async fn main() -> ExitCode {
    match verify().await {
        Ok(()) => ExitCode::SUCCESS,
        Err(error) => {
            eprintln!("catalog verification failed: {error}");
            ExitCode::FAILURE
        }
    }
}

async fn verify() -> Result<(), Box<dyn std::error::Error>> {
    let path = env::args()
        .nth(1)
        .ok_or("usage: verify_catalog <database-path>")?;
    let database = LocalDatabase::open(&path).await?;
    let connection = database.connect()?;

    if !is_ready(&connection).await? {
        return Err("database did not answer the readiness query".into());
    }

    for (table, expected) in EXPECTED_COUNTS {
        let actual = count(&connection, table).await?;
        if actual != expected {
            return Err(format!("{table}: expected {expected}, found {actual}").into());
        }
        println!("{table}: {actual}");
    }

    let free_variants = scalar(
        &connection,
        "SELECT COUNT(*) FROM product_variants WHERE price_minor_usd = 0",
    )
    .await?;
    if free_variants == 0 {
        return Err("expected at least one free variant".into());
    }
    println!("free_variants: {free_variants}");

    Ok(())
}

async fn count(connection: &Connection, table: &str) -> Result<i64, Box<dyn std::error::Error>> {
    scalar(connection, &format!("SELECT COUNT(*) FROM {table}")).await
}

async fn scalar(connection: &Connection, query: &str) -> Result<i64, Box<dyn std::error::Error>> {
    let mut rows = connection.query(query, ()).await?;
    let row = rows.next().await?.ok_or("query returned no rows")?;
    Ok(row.get(0)?)
}
