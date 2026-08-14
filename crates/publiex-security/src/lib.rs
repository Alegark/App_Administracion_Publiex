#![forbid(unsafe_code)]

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum DeviceAuthorizationStatus {
    Pending,
    Authorized,
    Revoked,
}

