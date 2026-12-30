//! The bot as WebAssembly: `site::answer` with texts in memory. The only code here that needs `unsafe`, because the other side is JavaScript.
//!
//! The other side writes a text to the place that `room` gives and calls `answer`. The answer or the error is then at `text`, with `length` bytes.
//! There are two programs in it, see `BIG`. After a panic the reason is there too, and this instance can't be used any more.

use std::cell::RefCell;

thread_local! {
    static TEXT: RefCell<Vec<u8>> = const { RefCell::new(Vec::new()) };
}

#[link(wasm_import_module = "site")]
unsafe extern "C" {
    /// The milliseconds that are left to think.
    safe fn time_left() -> f64;
    /// Milliseconds since some moment.
    safe fn clock() -> f64;
    /// Takes `count` sums of this thread at `sums` and adds those of the other threads to them.
    fn add_up(sums: *mut f64, count: usize);
}

fn put(text: String) {
    TEXT.with(|place| *place.borrow_mut() = text.into_bytes());
}

/// The first line of a text for the program with room for larger games. The answers of both are the same where a game fits into both.
const BIG: &str = "big\n";

/// Where to write a text of `len` bytes.
#[unsafe(no_mangle)]
pub extern "C" fn room(len: usize) -> *mut u8 {
    TEXT.with(|place| {
        let mut place = place.borrow_mut();
        place.clear();
        place.resize(len, 0);
        place.as_mut_ptr()
    })
}

/// Where the last answer or error is.
#[unsafe(no_mangle)]
pub extern "C" fn text() -> *const u8 {
    TEXT.with(|place| place.borrow().as_ptr())
}

#[unsafe(no_mangle)]
pub extern "C" fn length() -> usize {
    TEXT.with(|place| place.borrow().len())
}

/// Reads the text that was written and leaves another one there. 0: that is an error.
fn reply(f: impl FnOnce(&str) -> Result<String, String>) -> i32 {
    std::panic::set_hook(Box::new(|why| put(why.to_string())));
    let told = TEXT.with(|place| std::mem::take(&mut *place.borrow_mut()));
    let result = std::str::from_utf8(&told).map_err(|why| why.to_string()).and_then(f);
    let is_right = result.is_ok();
    put(result.unwrap_or_else(|why| why));
    is_right as i32
}

/// Answers a question, as the thread with this number among about `count` that think about it.
#[unsafe(no_mangle)]
pub extern "C" fn answer(seed: u32, number: u32, count: usize) -> i32 {
    // The other side only touches these sums
    let mut add_up = |sums: &mut [f64]| unsafe { add_up(sums.as_mut_ptr(), sums.len()) };
    let time_left = &mut || time_left();
    reply(|question| match question.strip_prefix(BIG) {
        Some(question) => {
            let mut together = tm_big::ahead::Together { number, count, add_up: &mut add_up, clock: Some(&|| clock()) };
            tm_big::site::answer(question, seed, time_left, &mut together)
        }
        None => {
            let mut together = tm::ahead::Together { number, count, add_up: &mut add_up, clock: Some(&|| clock()) };
            tm::site::answer(question, seed, time_left, &mut together)
        }
    })
}

/// Follows a recording of games, for the test that the rules here are still those of the game.
#[unsafe(no_mangle)]
pub extern "C" fn follow() -> i32 {
    reply(|recording| match recording.strip_prefix(BIG) {
        Some(recording) => tm_big::replay::follow(recording),
        None => tm::replay::follow(recording),
    })
}
