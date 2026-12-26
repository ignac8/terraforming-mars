//! The random numbers of the game: the same start gives the same deck.

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Rng {
    /// `SeededRandom`: one word.
    Mulberry(u32),
    /// `StrongRandom`: four words.
    Sfc([u32; 4]),
}

impl Rng {
    /// As `StrongRandom.newInstance`: the first 15 numbers are thrown away.
    pub fn from_words(words: [u32; 4]) -> Rng {
        let mut rng = Rng::Sfc(words);
        for _ in 0..15 {
            rng.word();
        }
        rng
    }

    /// As `new SeededRandom(seed)` with a seed from 0 to 1.
    pub fn from_seed(seed: f64) -> Rng {
        Rng::Mulberry((seed * 4294967296.0).floor() as u64 as u32)
    }

    pub fn word(&mut self) -> u32 {
        match self {
            Rng::Mulberry(state) => {
                *state = state.wrapping_add(0x6D2B79F5);
                let mut t = *state;
                t = (t ^ t >> 15).wrapping_mul(t | 1);
                t ^= t.wrapping_add((t ^ t >> 7).wrapping_mul(t | 61));
                t ^ t >> 14
            }
            Rng::Sfc([a, b, c, d]) => {
                let t = a.wrapping_add(*b).wrapping_add(*d);
                *d = d.wrapping_add(1);
                *a = *b ^ *b >> 9;
                *b = c.wrapping_add(*c << 3);
                *c = c.rotate_left(21).wrapping_add(t);
                t
            }
        }
    }

    /// From 0 to `range - 1`. The game multiplies a fraction of 32 bits with `range`, which is exact, and rounds down.
    pub fn below(&mut self, range: usize) -> usize {
        ((self.word() as u64 * range as u64) >> 32) as usize
    }

    pub fn shuffle<T>(&mut self, items: &mut [T]) {
        for last in (0..items.len()).rev() {
            let pick = self.below(last + 1);
            items.swap(last, pick);
        }
    }
}
