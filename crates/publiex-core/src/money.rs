#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum Currency {
    Usd,
    Ves,
    Usdt,
}

/// Exact monetary value. The scale for each currency remains a TODO/DECISION.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub struct Money {
    amount_in_minor_units: i64,
    currency: Currency,
}

impl Money {
    pub const fn from_minor_units(amount_in_minor_units: i64, currency: Currency) -> Self {
        Self {
            amount_in_minor_units,
            currency,
        }
    }

    pub const fn amount_in_minor_units(self) -> i64 {
        self.amount_in_minor_units
    }

    pub const fn currency(self) -> Currency {
        self.currency
    }
}

#[cfg(test)]
mod tests {
    use super::{Currency, Money};

    #[test]
    fn money_keeps_an_exact_integer_amount() {
        let value = Money::from_minor_units(12_345, Currency::Usd);

        assert_eq!(value.amount_in_minor_units(), 12_345);
        assert_eq!(value.currency(), Currency::Usd);
    }
}

