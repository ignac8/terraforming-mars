//! Thinking ahead: tries the best few answers of the bot on copies of the game as it may be, and takes the one that comes out best.
//!
//! `seat` is what a player remembers, `taken` a part of it, `sight` all that they can see, `ideas`, `sells` and `pairs` find the answers
//! to try, `think` plays them out, and `why` tells people what came of it.

pub mod ideas;
pub mod pairs;
pub mod seat;
pub mod sells;
pub mod sight;
pub mod taken;
pub mod think;
pub mod why;

pub use seat::Seat;
pub use sight::{Odd, Sight};
pub use taken::Taken;
pub use think::{Ended, Plan, Thought, Together, Tried, Why, think, think_together};
