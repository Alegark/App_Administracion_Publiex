#![forbid(unsafe_code)]

pub trait EmailProvider {
    type Error;

    fn provider_name(&self) -> &'static str;
}

