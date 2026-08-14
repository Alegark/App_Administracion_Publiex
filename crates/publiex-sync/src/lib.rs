#![forbid(unsafe_code)]

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum SyncStatus {
    Synced,
    Pending,
    Error,
    Offline,
}

