//! Functions that give the same on every computer and as WebAssembly.
//!
//! Rust takes the `exp` of the system, and those differ in the last bit now and then, which could decide a tie between two moves. So `exp`
//! here is that of fdlibm, translated:
//!
//! > Copyright (C) 2004 by Sun Microsystems, Inc. All rights reserved.
//! > Permission to use, copy, modify, and distribute this software is freely granted, provided that this notice is preserved.

fn high(x: f64) -> i32 {
    (x.to_bits() >> 32) as i32
}

const TWO_M1000: f64 = 9.33263618503218878990e-302;

#[allow(clippy::excessive_precision, clippy::approx_constant)]
pub fn exp(x: f64) -> f64 {
    const LN2_HIGH: f64 = 6.93147180369123816490e-01;
    const LN2_LOW: f64 = 1.90821492927058770002e-10;
    const INVERSE_LN2: f64 = 1.44269504088896338700e+00;
    const P1: f64 = 1.66666666666666019037e-01;
    const P2: f64 = -2.77777777770155933842e-03;
    const P3: f64 = 6.61375632143793436117e-05;
    const P4: f64 = -1.65339022054652515390e-06;
    const P5: f64 = 4.13813679705723846039e-08;
    const E: f64 = 2.718281828459045;
    if x.is_nan() || x > 7.09782712893383973096e+02 {
        return x + f64::INFINITY;
    }
    if x < -7.45133219101941108420e+02 {
        return 0.0;
    }
    let size = high(x) & 0x7fffffff;
    let (mut hi, mut lo, mut k, mut x) = (0.0, 0.0, 0, x);
    if size > 0x3fd62e42 {
        // |x| > 0.5 ln2
        if size < 0x3ff0a2b2 {
            // |x| < 1.5 ln2
            if x == 1.0 {
                return E;
            }
            let sign = if x < 0.0 { -1 } else { 1 };
            hi = x - sign as f64 * LN2_HIGH;
            lo = sign as f64 * LN2_LOW;
            k = sign;
        } else {
            k = (INVERSE_LN2 * x + if x < 0.0 { -0.5 } else { 0.5 }) as i32;
            hi = x - k as f64 * LN2_HIGH;
            lo = k as f64 * LN2_LOW;
        }
        x = hi - lo;
    } else if size < 0x3e300000 {
        return 1.0 + x;
    }
    let t = x * x;
    let c = x - t * (P1 + t * (P2 + t * (P3 + t * (P4 + t * P5))));
    if k == 0 {
        return 1.0 - ((x * c) / (c - 2.0) - x);
    }
    let y = 1.0 - ((lo - (x * c) / (2.0 - c)) - hi);
    let power = |k: i32| f64::from_bits(((0x3ff + k) as u64) << 52);
    if k == 1024 {
        y * 2.0 * f64::from_bits(0x7fe0000000000000)
    } else if k >= -1021 {
        y * power(k)
    } else {
        y * power(k + 1000) * TWO_M1000
    }
}

/// JavaScript's `Math.round`.
pub fn round(x: f64) -> f64 {
    (x + 0.5).floor()
}
