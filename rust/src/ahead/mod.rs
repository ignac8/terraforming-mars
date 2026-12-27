//! Thinking ahead: tries the best few answers of the bot on copies of the game as it may be, and takes the one that comes out best.
//!
//! `seat` is what a player remembers, `sight` all that they can see, `ideas` finds the answers to try, and `think` plays them out.

pub mod ideas;
pub mod seat;
pub mod sight;
pub mod think;

pub use seat::Seat;
pub use sight::{Odd, Sight};
pub use think::{Plan, Thought, Together, Tried, Why, think, think_together};
