//! The bot without thinking ahead: a formula with numbers, all of them in `learned.rs`.
//!
//! `Bot::answer` weighs each option from the table as it is and changes nothing.

mod by_map;
pub mod choose;
mod colonies;
mod data;
pub mod goals;
mod government;
pub mod handover;
pub mod learned;
mod math;
mod notes;
pub mod pace;
pub mod plan;
mod preludes;
mod promo;
mod touch;
mod venus;
pub mod view;
pub mod worth;

pub use choose::{Bot, Idea, NoAnswer};
pub use learned::Mind;
