//! The bot as WebAssembly: `site::answer` with texts in memory. The only code here that needs `unsafe`, because the other side is JavaScript.
//!
//! The other side writes a text to the place that `room` gives and calls `answer`. The answer or the error is then at `text`, with `length` bytes.
//! After a panic the reason is there too, and this instance can't be used any more.

use std::cell::RefCell;

thread_local! {
    static TEXT: RefCell<Vec<u8>> = const { RefCell::new(Vec::new()) };
}

#[link(wasm_import_module = "site")]
unsafe extern "C" {
    /// Not 0 when it is time to stop thinking.
    safe fn is_time_up() -> i32;
}

fn put(text: String) {
    TEXT.with(|place| *place.borrow_mut() = text.into_bytes());
}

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

/// Answers a question.
#[unsafe(no_mangle)]
pub extern "C" fn answer(seed: u32) -> i32 {
    reply(|question| tm::site::answer(question, seed, &mut || is_time_up() != 0))
}

/// Follows a recording of games, for the test that the rules here are still those of the game.
#[unsafe(no_mangle)]
pub extern "C" fn follow() -> i32 {
    reply(tm::replay::follow)
}
