#![forbid(unsafe_code)]

mod money;

pub use money::{Currency, Money};

/// Marker for the current scaffold. Real use cases are added as vertical slices.
pub const DOMAIN_NAME: &str = "publiex-administrativo";

