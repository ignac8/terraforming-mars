//! What the global events of Turmoil do.

use crate::def::*;
use crate::state::*;

impl Game {
    /// The event takes place. None is written yet.
    pub(crate) fn resolve_event(&mut self, _event: Event) -> Done {
        Ok(())
    }

    /// Asks the player again what the current event asks.
    pub(crate) fn wait_for_event(&mut self, _p: P, _kind: &str) -> Done {
        Err(Refused::Broken("no event asks anything"))
    }
}
