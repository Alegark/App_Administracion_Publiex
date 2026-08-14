#![forbid(unsafe_code)]

use serde::Serialize;

pub const API_V1_PREFIX: &str = "/api/v1";

#[derive(Clone, Debug, Eq, PartialEq, Serialize)]
pub struct HealthResponse {
    pub service: &'static str,
    pub status: &'static str,
    pub version: &'static str,
}

impl HealthResponse {
    pub const fn scaffold() -> Self {
        Self {
            service: "publiex-admin-local",
            status: "scaffold",
            version: env!("CARGO_PKG_VERSION"),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::{API_V1_PREFIX, HealthResponse};

    #[test]
    fn local_api_is_versioned() {
        assert_eq!(API_V1_PREFIX, "/api/v1");
        assert_eq!(HealthResponse::scaffold().status, "scaffold");
    }
}

