#![forbid(unsafe_code)]

use std::path::Path;

pub const DATABASE_FAMILY: &str = "sqlite";
pub const CATALOG_MIGRATION_V1: &str = include_str!("../migrations/0001_catalog.sql");

pub struct LocalDatabase {
    database: turso::Database,
}

impl LocalDatabase {
    pub async fn open(path: impl AsRef<Path>) -> turso::Result<Self> {
        let path = path.as_ref().to_string_lossy();
        let database = turso::Builder::new_local(path.as_ref()).build().await?;
        Ok(Self { database })
    }

    pub fn connect(&self) -> turso::Result<turso::Connection> {
        self.database.connect()
    }
}

pub async fn is_ready(connection: &turso::Connection) -> turso::Result<bool> {
    let mut rows = connection.query("SELECT 1", ()).await?;
    Ok(rows.next().await?.is_some())
}
