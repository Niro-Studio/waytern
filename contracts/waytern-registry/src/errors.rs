use soroban_sdk::contracterror;

/// Every way a call to the registry can be refused. Codes are stable: never renumber.
#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    AlreadyInitialized = 1,
    NotInitialized = 2,
    Unauthorized = 3,
    Paused = 4,
    InvalidAmount = 5,
    SameParty = 6,
    EmptyField = 7,
    DuplicateReceipt = 8,
    Overflow = 9,
    FieldTooLong = 10,
}
